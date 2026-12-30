"""Command line. Exit codes: 0 pass, 1 quality dropped, 2 the command could not do its job."""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Annotated

import typer

from chatjudge.agreement import FEW_CHATS, agreement, load_labels
from chatjudge.client import Client, LiveClient, ReplayClient
from chatjudge.compare import Comparison, compare_runs
from chatjudge.judge import rubric_hash, run_judge
from chatjudge.models import (
    JudgeError,
    Result,
    Rubric,
    Run,
    load_chats,
    load_rubric,
    load_run,
    write_json,
)
from chatjudge.planted import RECORDINGS_PATH, RUBRIC_PATH, load_pairs, planted_chats
from chatjudge.trust import Rate, trust_report

app = typer.Typer(no_args_is_help=True, add_completion=False, help=__doc__)

RubricOption = Annotated[Path, typer.Option(help="Versioned rubric (YAML).")]


@app.command()
def run(
    chats: Annotated[
        Path | None, typer.Argument(help="Chats as JSONL. Leave out to use the bundled chats.")
    ] = None,
    out: Annotated[Path, typer.Option(help="Where to write the run.")] = Path("run.json"),
    rubric: RubricOption = RUBRIC_PATH,
    samples: Annotated[int, typer.Option(min=1, help="Times to score each chat.")] = 1,
    model: Annotated[str | None, typer.Option(help="Overrides LLM_MODEL.")] = None,
    demo: Annotated[
        bool, typer.Option("--demo", help="Replay recorded answers. No key, no network.")
    ] = False,
    limit: Annotated[int | None, typer.Option(min=1, help="Only the first N chats.")] = None,
    workers: Annotated[int, typer.Option(min=1, help="Requests at the same time.")] = 2,
    cache: Annotated[Path, typer.Option(help="Response cache.")] = Path(".judge-cache"),
) -> None:
    """Score chats against the rubric and write a run file."""
    rules = load_rubric(rubric)
    todo = (load_chats(chats) if chats else planted_chats())[:limit]
    client: Client
    if demo:
        client = ReplayClient(RECORDINGS_PATH, model or "small")
    else:
        client = LiveClient.from_env(cache, model)

    def show(result: Result) -> None:
        overall = "   -" if result.overall is None else f"{result.overall:.2f}"
        failing = ", ".join(
            f"{s.id} (no facts)" if s.status == "unchecked" else s.id
            for s in result.scores
            if s.status != "pass"
        )
        typer.echo(f"{result.verdict:6} {overall}  {result.chat_id}  {result.error or failing}")

    outcome = run_judge(
        client, todo, rules, chats.name if chats else "bundled", samples, "normal", workers, show
    )
    write_json(out, outcome.model_dump())
    counts = {
        verdict: sum(r.verdict == verdict for r in outcome.results)
        for verdict in ("pass", "fail", "review", "error")
    }
    if demo:
        typer.echo(f"\nDEMO: recorded answers of {outcome.model} from {outcome.created}.")
    typer.echo("  ".join(f"{name} {count}" for name, count in counts.items()) + f"  -> {out}")
    if counts["error"]:
        raise typer.Exit(2)


def _compare(
    baseline: Path, candidate: Path, rubric: Path, alpha: float, drop: float
) -> Comparison:
    rules: Rubric = load_rubric(rubric)
    before: Run = load_run(baseline)
    after: Run = load_run(candidate)
    return compare_runs(before, after, rules, rubric_hash(rules), alpha, drop)


def comparison_table(result: Comparison) -> str:
    lines = [
        "| score | baseline | candidate | change (95% CI) | adjusted p | |",
        "|---|---|---|---|---|---|",
    ]
    for row in result.scores:
        mark = "DROP" if row.dropped else ""
        lines.append(
            f"| {row.id} | {row.baseline:.2f} | {row.candidate:.2f} | {row.change:+.2f} "
            f"({row.low:+.2f} to {row.high:+.2f}) | {row.p:.3g} | {mark} |"
        )
    lines.append("")
    for chat, criteria in result.new_critical.items():
        lines.append(f"- newly fails {', '.join(criteria)}: `{chat}`")
    lines += [f"- low score without a real quote: `{item}`" for item in result.unverified]
    return "\n".join(lines)


Baseline = Annotated[Path, typer.Argument(help="Run of the current version.")]
Candidate = Annotated[Path, typer.Argument(help="Run of the new version.")]
Alpha = Annotated[float, typer.Option(min=0.0001, max=0.5, help="False-alarm rate per gate.")]
MinDrop = Annotated[float, typer.Option(min=0.0, help="Smallest drop in levels that counts.")]


@app.command()
def compare(
    baseline: Baseline,
    candidate: Candidate,
    rubric: RubricOption = RUBRIC_PATH,
    alpha: Alpha = 0.05,
    min_drop: MinDrop = 0.1,
    out: Annotated[Path | None, typer.Option(help="Also write the comparison as JSON.")] = None,
) -> None:
    """Show what changed between two versions. Never fails on quality."""
    result = _compare(baseline, candidate, rubric, alpha, min_drop)
    typer.echo(comparison_table(result))
    if out:
        write_json(out, result.model_dump())


@app.command()
def gate(
    baseline: Baseline,
    candidate: Candidate,
    rubric: RubricOption = RUBRIC_PATH,
    alpha: Alpha = 0.05,
    min_drop: MinDrop = 0.1,
    strict: Annotated[
        bool, typer.Option("--strict", help="Also fail when a person should look first.")
    ] = False,
    summary: Annotated[
        Path | None, typer.Option(help="Append Markdown here, e.g. $GITHUB_STEP_SUMMARY.")
    ] = None,
) -> None:
    """Fail (exit 1) when the candidate is worse than the baseline beyond noise."""
    result = _compare(baseline, candidate, rubric, alpha, min_drop)
    text = (
        f"### Judge gate: {result.outcome.upper()}\n\n{'; '.join(result.reasons)}. "
        f"{result.chats} chats, judge {result.baseline_model}, rubric {result.rubric}.\n\n"
        f"{comparison_table(result)}\n"
    )
    typer.echo(text)
    if summary:
        with summary.open("a", encoding="utf-8") as file:
            file.write(text + "\n")
    if result.outcome == "fail" or (strict and result.outcome == "review"):
        raise typer.Exit(1)


@app.command()
def trust(
    run_file: Annotated[Path, typer.Argument(help="A run over the bundled chats.")],
    out: Annotated[Path | None, typer.Option(help="Also write the report as JSON.")] = None,
) -> None:
    """Report how well the judge finds the faults planted in the bundled chats."""
    report = trust_report(load_run(run_file), load_pairs()[1])

    def line(label: str, rate: Rate) -> str:
        share = f"{100 * rate.hits / rate.total:.0f}%" if rate.total else "-"
        return (
            f"{label:34} {rate.hits:>3}/{rate.total:<3} {share:>5}  "
            f"95% CI {100 * rate.low:.0f}-{100 * rate.high:.0f}%"
        )

    typer.echo(f"{report.model}, {report.date}, {report.rubric}, {report.chats} synthetic chats\n")
    typer.echo(line("planted faults detected", report.detected))
    for fault, rate in report.by_fault.items():
        typer.echo(line(f"  {fault}", rate))
    typer.echo(line("false alarms on clean chats", report.false_alarms))
    typer.echo(line("quote overlaps the planted text", report.located))
    typer.echo(line("quotes that exist in the chat", report.quotes))
    for miss in report.missed:
        typer.echo(f"missed       {miss.chat_id}  {miss.note}")
    for alarm in report.alarms:
        typer.echo(f"false alarm  {alarm.chat_id}  {alarm.note}")
    typer.echo("\nDetection of planted faults, not agreement with people.")
    if out:
        write_json(out, report.model_dump())


@app.command("agreement")
def agreement_command(
    run_file: Annotated[Path, typer.Argument(help="Run of the judge.")],
    labels: Annotated[Path, typer.Argument(help="CSV: chat_id,criterion,rater,level.")],
    rubric: RubricOption = RUBRIC_PATH,
    out: Annotated[Path | None, typer.Option(help="Also write the table as JSON.")] = None,
) -> None:
    """Compare the judge with human labels (quadratic weighted kappa, 95% bootstrap CI)."""
    rules = load_rubric(rubric)
    rows = agreement(load_run(run_file), load_labels(labels, rules), rules)
    typer.echo(f"{'raters':24} {'criterion':12} {'items':>5} {'exact':>6} {'kappa':>6}  95% CI")
    for row in rows:
        kappa = "  n/a" if row.kappa is None else f"{row.kappa:5.2f}"
        span = "" if row.low is None else f"{row.low:.2f} to {row.high:.2f}"
        typer.echo(
            f"{row.raters:24} {row.criterion:12} {row.items:>5} {row.exact:>6.0%} "
            f"{kappa:>6}  {span}"
        )
    if min(row.chats for row in rows) < FEW_CHATS:
        typer.echo(f"\nFewer than {FEW_CHATS} chats: read the intervals, not the point values.")
    typer.echo("Kappa is n/a when a rater used only one level.")
    if out:
        write_json(out, [row.model_dump() for row in rows])


def main() -> None:
    try:
        app()
    except JudgeError as error:
        typer.echo(f"judge: {error}", err=True)
        sys.exit(2)


if __name__ == "__main__":
    main()
