"""Collect the saved runs into web/src/data.json. The website shows only what is in this file."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from chatjudge.models import Run, load_chats, load_rubric, load_run
from chatjudge.planted import RUBRIC_PATH, Variant, load_pairs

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
    target = ROOT / "web/src/data.json"
    target.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{target.relative_to(ROOT)}: {target.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
