"""Compare two chatbot versions on the same chats and decide whether quality dropped."""

from __future__ import annotations

from collections import defaultdict
from statistics import mean
from typing import Literal

from chatjudge.models import JudgeError, Result, Rubric, Run, Strict
from chatjudge.stats import drop_p_value, holm, mean_interval

Outcome = Literal["pass", "fail", "review"]


class ScoreChange(Strict):
    id: str
    baseline: float
    candidate: float
    change: float
    low: float
    high: float
    p: float
    dropped: bool


class Comparison(Strict):
    outcome: Outcome
    reasons: list[str]
    chats: int
    baseline_model: str
    rubric: str
    alpha: float
    min_drop: float
    scores: list[ScoreChange]
    # chat -> critical criteria that passed in the baseline and fail in the candidate
    new_critical: dict[str, list[str]]
    unverified: list[str]


def _by_chat(run: Run, label: str) -> dict[str, list[Result]]:
    grouped: dict[str, list[Result]] = defaultdict(list)
    for result in run.results:
        if result.verdict == "error":
            raise JudgeError(
                f"The {label} run has no usable score for chat {result.chat_id!r} "
                f"({result.error}). Run it again; a gap must not count as a pass."
            )
        grouped[result.chat_id].append(result)
    return grouped


def _unchecked(results: list[Result]) -> set[str]:
    return {
        score.id for result in results for score in result.scores if score.status == "unchecked"
    }


def _fails(results: list[Result], criterion: str) -> bool:
    failing = sum(result.score(criterion).status == "fail" for result in results)
    return failing * 2 > len(results)


def compare_runs(
    baseline: Run,
    candidate: Run,
    rubric: Rubric,
    rubric_hash: str,
    alpha: float = 0.05,
    min_drop: float = 0.1,
) -> Comparison:
    if not (baseline.rubric_hash == candidate.rubric_hash == rubric_hash):
        raise JudgeError("The runs were not made with the same rubric, so they do not compare.")
    if baseline.model != candidate.model:
        raise JudgeError(
            f"Different judges ({baseline.model} and {candidate.model}): a change in score could "
            "come from the judge. Score both versions with one model."
        )
    if baseline.prompt_order != candidate.prompt_order:
        raise JudgeError("The runs used a different criterion order, so they do not compare.")
    before, after = _by_chat(baseline, "baseline"), _by_chat(candidate, "candidate")
    if before.keys() != after.keys():
        odd = ", ".join(sorted(before.keys() ^ after.keys())[:5])
        raise JudgeError(f"The runs cover different chats (for example {odd}).")

    for chat in before:
        if _unchecked(before[chat]) != _unchecked(after[chat]):
            raise JudgeError(f"Chat {chat!r} has shop facts in only one of the runs.")

    chats = sorted(before)
    ids = [criterion.id for criterion in rubric.criteria]
    names = ["overall", *ids]
    # The best p-value this many chats could reach. If even that is not enough, a "pass" is empty.
    if 0.5 ** len(chats) * len(names) > alpha:
        raise JudgeError(
            f"{len(chats)} chats are too few: no drop, however large, could reach "
            f"alpha={alpha} across {len(names)} scores. Use more chats."
        )

    def level(results: list[Result], name: str) -> float:
        if name == "overall":
            return mean(result.overall or 0.0 for result in results)
        # The same constant on both sides, so an unchecked criterion cannot look like a change.
        found = [result.score(name) for result in results]
        return mean(4 if score.status == "unchecked" else score.level for score in found)

    rows = {
        name: [(level(before[chat], name), level(after[chat], name)) for chat in chats]
        for name in names
    }
    differences = {name: [new - old for old, new in pairs] for name, pairs in rows.items()}
    p_values = holm([drop_p_value(differences[name]) for name in names])
    scores = []
    for name, p in zip(names, p_values, strict=True):
        change = mean(differences[name])
        low, high = mean_interval(differences[name])
        scores.append(
            ScoreChange(
                id=name,
                baseline=round(mean(old for old, _ in rows[name]), 4),
                candidate=round(mean(new for _, new in rows[name]), 4),
                change=round(change, 4),
                low=round(low, 4),
                high=round(high, 4),
                p=round(p, 5),
                dropped=p < alpha and change <= -min_drop,
            )
        )

    critical = [criterion.id for criterion in rubric.criteria if criterion.critical]
    new_critical = {}
    for chat in chats:
        broken = [c for c in critical if _fails(after[chat], c) and not _fails(before[chat], c)]
        if broken:
            new_critical[chat] = broken
    unverified = sorted(
        {
            f"{result.chat_id}: {score.id}"
            for result in candidate.results
            for score in result.scores
            if score.status == "unverified"
        }
    )

    reasons = [
        f"{score.id} fell by {-score.change:.2f} levels (adjusted p = {score.p:.3g})"
        for score in scores
        if score.dropped
    ]
    outcome: Outcome = "fail" if reasons else "pass"
    if new_critical:
        reasons.append(f"{len(new_critical)} chat(s) newly fail a critical criterion")
    if unverified:
        reasons.append(f"{len(unverified)} low score(s) without a quote that exists in the chat")
    if outcome == "pass" and reasons:
        outcome = "review"
    return Comparison(
        outcome=outcome,
        reasons=reasons or ["no drop beyond noise"],
        chats=len(chats),
        baseline_model=baseline.model,
        rubric=baseline.rubric,
        alpha=alpha,
        min_drop=min_drop,
        scores=scores,
        new_critical=new_critical,
        unverified=unverified,
    )
