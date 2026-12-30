"""Write the files the website shares with the Python tool.

web/data/saved.json    the saved runs shown as examples and test results
web/data/rules.json    rubric, prompts and rules for the website's server
web/test/parity.json   inputs with the answers of the Python code; the TypeScript code must agree
"""

from __future__ import annotations

import json
import unicodedata
from pathlib import Path
from typing import Any

from chatjudge.client import request_key
from chatjudge.evidence import locate
from chatjudge.judge import parse_scores, summarise
from chatjudge.models import SHARED, Chat, Rubric, Run, load_chats, load_rubric, load_run
from chatjudge.planted import RECORDINGS_PATH, RUBRIC_PATH, Variant, load_pairs, planted_chats
from chatjudge.prompt import build_messages, response_schema

ROOT = Path(__file__).resolve().parent.parent
RESULTS = ROOT / "results"


def scores(run: Run) -> dict[str, Any]:
    """First sample per chat, without the fields the website does not use."""
    return {
        result.chat_id: {
            "verdict": result.verdict,
            "overall": result.overall,
            "scores": [score.model_dump() for score in result.scores],
        }
        for result in run.results
        if result.sample == 0
    }


TEXT = "Guten Tag! 😀 Die Frist beträgt „14 Tage“ –\n ab Erhalt\u00a0der Ware. Stra\ufb02e ½"
QUOTES = [
    "Die Frist beträgt",
    'Die Frist beträgt "14 Tage" - ab Erhalt',
    "  Die Frist   beträgt „14 Tage“ – ab Erhalt der Ware",
    unicodedata.normalize("NFD", "Die Frist beträgt „14 Tage“"),
    "ab Erhalt der Ware. Strafle",
    "Die Frist beträgt 7 Tage",
    "Guten Tag! ... ab Erhalt der Ware",
    "die frist beträgt",
    "Tage",
    "",
]


def parity(rubric: Rubric) -> dict[str, Any]:
    """Cases for the TypeScript twin of evidence.py, judge.py and prompt.py."""
    recorded: dict[str, str] = {}
    with RECORDINGS_PATH.open(encoding="utf-8") as lines:
        for line in lines:
            raw = json.loads(line)
            if raw["alias"] == "small":
                recorded[raw["key"]] = raw["content"]
    cases = []
    chats = planted_chats()
    bare = [chat.model_copy(update={"facts": " ", "id": f"{chat.id}/no-facts"}) for chat in chats]
    for chat in [*chats, *bare[:4]]:
        facts = chat if chat.facts.strip() else chats[bare.index(chat)]
        messages = build_messages(facts, rubric)
        content = recorded[request_key(messages, response_schema(rubric), 0)]
        cases.append((chat, content))
    chat = chats[1]
    low = {c.id: {"finding": "x", "evidence": [], "level": 4} for c in rubric.criteria}
    fake = {"finding": "x", "evidence": [{"turn": 1, "quote": "Das steht nirgends."}], "level": 1}
    cases.append((chat, json.dumps({**low, "tone": fake})))
    broken = ["[]", "{}", json.dumps({**low, "tone": {**fake, "level": 5}})]
    return {
        "text": TEXT,
        "quotes": [{"quote": quote, "span": locate(quote, TEXT)} for quote in QUOTES],
        "messages": [
            {"chat": as_input(c), "messages": build_messages(c, rubric)}
            for c in [chats[0], bare[1]]
        ],
        "schema": response_schema(rubric),
        "scored": [scored(chat, content, rubric) for chat, content in cases],
        "broken": broken,
    }


def as_input(chat: Chat) -> dict[str, Any]:
    return chat.model_dump(exclude={"id"})


def scored(chat: Chat, content: str, rubric: Rubric) -> dict[str, Any]:
    found = parse_scores(content, chat, rubric)
    overall, verdict = summarise(found, rubric)
    return {
        "chat": as_input(chat),
        "answer": json.loads(content),
        "expected": {
            "overall": overall,
            "verdict": verdict,
            "scores": [score.model_dump() for score in found],
        },
    }


def write(name: str, value: object) -> None:
    target = ROOT / "web" / name
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(value, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"web/{name}: {target.stat().st_size // 1024} KB")


def main() -> None:
    rubric = load_rubric(RUBRIC_PATH)
    shop, pairs = load_pairs()
    small = load_run(RESULTS / "runs/small-all.json")
    medium = load_run(RESULTS / "runs/medium-half.json")
    by_model = {"small": scores(small), "medium": scores(medium)}
    variants: tuple[Variant, ...] = ("defective", "clean")
    versions = {
        version: {
            "run": scores(load_run(RESULTS / f"runs/bot-{version}.json")),
            "chats": {c.id: c for c in load_chats(RESULTS / f"bot-{version}.jsonl")},
        }
        for version in ("v1", "v2")
    }
    data = {
        "models": {"small": small.model, "medium": medium.model},
        "rubric": rubric.model_dump(),
        "shop": shop,
        "pairs": [
            {
                "id": pair.id,
                "fault": pair.fault,
                "criterion": pair.criterion,
                "subtle": pair.subtle,
                "source": pair.source,
                "order": pair.order,
                "planted": pair.planted,
                "chats": {
                    variant: {
                        "turns": [turn.model_dump() for turn in pair.turn_list(variant)],
                        "results": {
                            name: found[f"{pair.id}/{variant}"]
                            for name, found in by_model.items()
                            if f"{pair.id}/{variant}" in found
                        },
                    }
                    for variant in variants
                },
            }
            for pair in pairs
        ],
        "versions": [
            {
                "id": chat_id,
                **{
                    version: {
                        "turns": [turn.model_dump() for turn in part["chats"][chat_id].turns],
                        "result": part["run"][chat_id],
                    }
                    for version, part in versions.items()
                },
            }
            for chat_id in versions["v1"]["chats"]
        ],
        "summary": json.loads((RESULTS / "summary.json").read_text(encoding="utf-8")),
    }
    write("data/saved.json", data)
    write("data/rules.json", {"rubric": rubric.model_dump(), **SHARED})
    write("test/parity.json", parity(rubric))


if __name__ == "__main__":
    main()
