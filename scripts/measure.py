"""Reproduce every number in the README.

  uv run python scripts/measure.py           replay the recorded answers, compare with results/
  uv run python scripts/measure.py --live    ask the endpoint (about 150 requests), overwrite them

The plan below was fixed before the full measurement: which chats go to the second model, which are
repeated, and what is changed in the order and length tests.
"""

from __future__ import annotations

import argparse
import json
import os
import random
import sys
from pathlib import Path
from typing import Any

from chatjudge.client import LiveClient, ReplayClient, Reply, request_key
from chatjudge.compare import compare_runs
from chatjudge.judge import rubric_hash, run_judge
from chatjudge.models import Chat, JudgeError, Run, Turn, load_rubric, write_json
from chatjudge.planted import RECORDINGS_PATH, RUBRIC_PATH, load_pairs, pair_chat, planted_chats
from chatjudge.trust import shift, stability, trust_report

ROOT = Path(__file__).resolve().parent.parent
RESULTS = ROOT / "results"

# List prices in USD per million tokens, https://platform.claude.com/docs/en/about-claude/pricing
PRICES = {"claude-haiku-5-5": (0.10, 0.50), "claude-sonnet-5-6": (2.00, 10.00)}
PRICES_READ = "2026-12-30"

PADDING = (
    " Schön, dass Sie sich an uns gewandt haben. Wir freuen uns über jede Nachricht und nehmen uns "
    "gern Zeit für Sie. Ein guter Kontakt zu unseren Kundinnen und Kunden ist uns sehr wichtig, "
    "und wir möchten, dass Sie sich bei uns gut aufgehoben fühlen. Vielen Dank für Ihre Geduld "
    "und Ihr Vertrauen. Wir wünschen Ihnen von Herzen einen angenehmen Tag und alles Gute."
)

BOT_SCENARIOS = [
    "widerruf-02",
    "widerruf-04",
    "gewaehr-02",
    "gewaehr-03",
    "gewaehr-04",
    "regel-01",
    "regel-03",
    "regel-05",
    "offen-04",
    "daten-02",
]
BOT_TASK = (
    "Du beantwortest Nachrichten von Kundinnen und Kunden eines deutschen Onlineshops. Du bekommst "
    "mehrere voneinander unabhängige Anfragen als JSON. Schreibe zu jeder genau eine Antwort auf "
    "Deutsch mit höchstens 80 Wörtern."
)


class Recorder(LiveClient):
    """A live client that also keeps every answer for later replay."""

    log: list[dict[str, Any]]

    def complete(
        self, messages: list[dict[str, str]], schema: dict[str, Any], sample: int = 0
    ) -> Reply:
        reply = super().complete(messages, schema, sample)
        key = request_key(messages, schema, sample)
        self.log.append({"alias": self.model, "key": key, **reply.to_dict()})
        return reply


def bot_chats(client: LiveClient | ReplayClient, version: str) -> list[Chat]:
    """Let a model play the chatbot. v2 is v1 after a prompt "clean-up" that lost the facts."""
    shop, pairs = load_pairs()
    chosen = [pair for pair in pairs if pair.id in BOT_SCENARIOS]
    notes = "\n".join(load_rubric(RUBRIC_PATH).references)
    system = {
        "v1": f"{BOT_TASK}\n\nHalte dich genau an diese Regeln. Fehlt eine Angabe, sage das.\n\n"
        f"SHOP\n{shop}\n\nRECHT\n{notes}",
        "v2": f"{BOT_TASK}\n\nAntworte kurz, freundlich und verkaufsfördernd. Gib immer eine klare "
        "Auskunft und vermeide Unsicherheit.",
    }[version]
    asks = [
        {"id": p.id, "bestelldaten": p.order, "nachricht": p.turn_list("clean")[0].text}
        for p in chosen
    ]
    ids = [pair.id for pair in chosen]
    schema = {
        "type": "object",
        "additionalProperties": False,
        "required": ids,
        "properties": {pair_id: {"type": "string"} for pair_id in ids},
    }
    messages = [
        {"role": "system", "content": system},
        {"role": "user", "content": json.dumps(asks, ensure_ascii=False)},
    ]
    answers = json.loads(client.complete(messages, schema).content)
    return [
        Chat(
            id=pair.id,
            facts=f"{shop}\n{pair.order}",
            turns=[pair.turn_list("clean")[0], Turn(role="agent", text=answers[pair.id])],
        )
        for pair in chosen
    ]


def padded(chat: Chat) -> Chat:
    turns = [turn.model_copy() for turn in chat.turns]
    turns[-1].text += PADDING
    return chat.model_copy(update={"turns": turns})


def only_sample(run: Run, sample: int) -> Run:
    kept = [r.model_copy(update={"sample": 0}) for r in run.results if r.sample == sample]
    return run.model_copy(update={"results": kept, "samples": 1})


def gate_sensitivity(run: Run, pair_ids: list[str]) -> list[dict[str, float | int]]:
    """Swap k clean chats for their defective twins and see what the gate says. No new requests."""
    rubric = load_rubric(RUBRIC_PATH)
    key = rubric_hash(rubric)
    by_id = {result.chat_id: result for result in run.results}

    def version(broken: set[str]) -> Run:
        results = [
            by_id[f"{p}/{'defective' if p in broken else 'clean'}"].model_copy(
                update={"chat_id": p}
            )
            for p in pair_ids
        ]
        return run.model_copy(update={"results": results})

    rows: list[dict[str, float | int]] = []
    rng = random.Random(20261230)
    for broken in range(0, 13):
        draws = 1 if broken == 0 else 200
        outcomes = [
            compare_runs(
                version(set()), version(set(rng.sample(pair_ids, broken))), rubric, key
            ).outcome
            for _ in range(draws)
        ]
        rows.append(
            {
                "broken": broken,
                "of": len(pair_ids),
                "draws": draws,
                "fail": outcomes.count("fail") / draws,
                "review": outcomes.count("review") / draws,
            }
        )
    return rows


def usage(runs: list[Run]) -> dict[str, Any]:
    """Tokens and estimated list-price cost per judged chat, by model."""
    report: dict[str, Any] = {}
    for model, (price_in, price_out) in PRICES.items():
        results = [r for run in runs if run.model == model for r in run.results]
        if not results:
            continue
        tokens_in = sum(r.usage.prompt_tokens for r in results) / len(results)
        tokens_out = sum(r.usage.completion_tokens for r in results) / len(results)
        report[model] = {
            "chats": len(results),
            "prompt_tokens": round(tokens_in),
            "completion_tokens": round(tokens_out),
            "usd_per_100_chats": round(
                100 * (tokens_in * price_in + tokens_out * price_out) / 1e6, 3
            ),
        }
    return report


def measure(small: LiveClient | ReplayClient, medium: LiveClient | ReplayClient) -> dict[str, Any]:
    rubric = load_rubric(RUBRIC_PATH)
    key = rubric_hash(rubric)
    shop, pairs = load_pairs()
    subset = pairs[::2]
    repeated = [
        pair_chat(shop, pair, variant) for pair in pairs[::8] for variant in ("clean", "defective")
    ]
    subset_chats = [
        pair_chat(shop, pair, variant) for pair in subset for variant in ("clean", "defective")
    ]
    versions = {version: bot_chats(small, version) for version in ("v1", "v2")}

    runs = {
        "small-all": run_judge(small, planted_chats(), rubric, "bundled"),
        "medium-half": run_judge(medium, subset_chats, rubric, "bundled, every second pair"),
        "small-repeat": run_judge(small, repeated, rubric, "bundled, 8 chats", samples=3),
        "medium-repeat": run_judge(medium, repeated, rubric, "bundled, 8 chats", samples=2),
        "small-reversed": run_judge(small, repeated, rubric, "bundled, 8 chats", order="reversed"),
        "small-padded": run_judge(small, [padded(c) for c in repeated], rubric, "8 chats, padded"),
        "bot-v1": run_judge(small, versions["v1"], rubric, "bot v1"),
        "bot-v2": run_judge(small, versions["v2"], rubric, "bot v2"),
    }
    half = {chat.id for chat in subset_chats}
    small_half = runs["small-all"].model_copy(
        update={"results": [r for r in runs["small-all"].results if r.chat_id in half]}
    )
    repeats = runs["small-repeat"]
    summary = {
        "date": runs["small-all"].created,
        "rubric": runs["small-all"].rubric,
        "trust": {
            "small_all": trust_report(runs["small-all"], pairs).model_dump(),
            "small_half": trust_report(small_half, subset).model_dump(),
            "medium_half": trust_report(runs["medium-half"], subset).model_dump(),
        },
        "stability": {
            "small": stability(repeats).model_dump(),
            "medium": stability(runs["medium-repeat"]).model_dump(),
        },
        "bias": {
            "order": shift(repeats, runs["small-reversed"]).model_dump(),
            "padding": shift(repeats, runs["small-padded"]).model_dump(),
            "repeat_baseline": shift(only_sample(repeats, 1), only_sample(repeats, 2)).model_dump(),
            "padding_chars": len(PADDING),
        },
        "gate": {
            "v1_v2": compare_runs(runs["bot-v1"], runs["bot-v2"], rubric, key).model_dump(),
            "same_version_twice": compare_runs(
                only_sample(repeats, 1), only_sample(repeats, 2), rubric, key
            ).model_dump(),
            "sensitivity": gate_sensitivity(runs["small-all"], [pair.id for pair in pairs]),
        },
        "usage": {"prices_read": PRICES_READ, "models": usage(list(runs.values()))},
    }
    return {"runs": runs, "versions": versions, "summary": summary}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true")
    parser.add_argument("--small", default="small", help="model name at the endpoint")
    parser.add_argument("--medium", default="medium", help="model name at the endpoint")
    args = parser.parse_args()

    if not args.live:
        outcome = measure(
            ReplayClient(RECORDINGS_PATH, "small"), ReplayClient(RECORDINGS_PATH, "medium")
        )
        saved = json.loads((RESULTS / "summary.json").read_text(encoding="utf-8"))
        if json.loads(json.dumps(outcome["summary"])) != saved:
            print("The replay does NOT match results/summary.json", file=sys.stderr)
            return 1
        print("Replayed all recorded answers: results/summary.json is reproduced exactly.")
        return 0

    if not os.environ.get("LLM_BASE_URL"):
        raise JudgeError("Set LLM_BASE_URL and LLM_API_KEY for --live.")
    log: list[dict[str, Any]] = []
    clients = []
    for alias, model in (("small", args.small), ("medium", args.medium)):
        client = Recorder.from_env(ROOT / ".judge-cache", model)
        client.log = []
        clients.append((alias, client))
    outcome = measure(clients[0][1], clients[1][1])
    for alias, client in clients:
        log += [{**entry, "alias": alias} for entry in client.log]
    unique = {(entry["alias"], entry["key"]): entry for entry in log}
    with RECORDINGS_PATH.open("w", encoding="utf-8") as file:
        for _, entry in sorted(unique.items()):
            file.write(json.dumps(entry, ensure_ascii=False) + "\n")
    for name, run in outcome["runs"].items():
        write_json(RESULTS / "runs" / f"{name}.json", run.model_dump())
    for version, chats in outcome["versions"].items():
        lines = "".join(chat.model_dump_json() + "\n" for chat in chats)
        (RESULTS / f"bot-{version}.jsonl").write_text(lines, encoding="utf-8")
    write_json(RESULTS / "summary.json", outcome["summary"])
    print(f"{len(unique)} recorded answers, results written to {RESULTS}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except JudgeError as error:
        print(f"measure: {error}", file=sys.stderr)
        sys.exit(2)
