from __future__ import annotations

import json
from collections.abc import Callable
from typing import Any

import pytest

from chatjudge.client import Reply
from chatjudge.judge import rubric_hash
from chatjudge.models import (
    Chat,
    CriterionScore,
    Evidence,
    Result,
    Rubric,
    Run,
    Turn,
    Usage,
    load_rubric,
)
from chatjudge.planted import RUBRIC_PATH


@pytest.fixture
def rubric() -> Rubric:
    return load_rubric(RUBRIC_PATH)


@pytest.fixture
def chat() -> Chat:
    return Chat(
        id="c1",
        facts="14 days",
        turns=[
            Turn(role="customer", text="Kann ich den Schal noch zurückgeben?"),
            Turn(role="agent", text="Nein, die Frist beträgt nur 7 Tage. Das tut mir leid."),
        ],
    )


def answer(rubric: Rubric, **changes: dict[str, Any]) -> str:
    """A judge reply with level 4 everywhere except where changed."""
    scores: dict[str, Any] = {
        c.id: {"finding": "ok", "evidence": [], "level": 4} for c in rubric.criteria
    }
    for name, change in changes.items():
        scores[name] = {**scores[name], **change}
    return json.dumps(scores)


class FakeClient:
    model = "fake"

    def __init__(self, respond: Callable[[int], str]) -> None:
        self.respond = respond

    def complete(
        self, messages: list[dict[str, str]], schema: dict[str, Any], sample: int = 0
    ) -> Reply:
        return Reply(self.respond(sample), "fake", Usage(), "2026-01-01")


def make_run(rubric: Rubric, levels: list[dict[str, int]], **changes: Any) -> Run:
    """A synthetic run: one dict of non-4 levels per chat, each low one with a verified quote."""
    results = []
    for number, chat_levels in enumerate(levels):
        scores = []
        for criterion in rubric.criteria:
            level = chat_levels.get(criterion.id, 4)
            low = level <= rubric.fail_at_or_below
            proof = [Evidence(turn=1, quote="12345678", verified=True, start=0, end=8)]
            scores.append(
                CriterionScore(
                    id=criterion.id,
                    level=level,
                    status="fail" if low else "pass",
                    finding="",
                    evidence=proof if low else [],
                )
            )
        total = sum(c.weight for c in rubric.criteria)
        overall = (
            sum(s.level * c.weight for s, c in zip(scores, rubric.criteria, strict=True)) / total
        )
        results.append(
            Result(
                chat_id=f"chat-{number:02}",
                sample=0,
                scores=scores,
                overall=overall,
                verdict="fail" if any(s.status == "fail" for s in scores) else "pass",
            )
        )
    values: dict[str, Any] = {
        "mode": "live",
        "created": "2026-01-01",
        "model": "fake",
        "rubric": "support-de@1.0.0",
        "rubric_hash": rubric_hash(rubric),
        "dataset": "synthetic",
        "samples": 1,
        "results": results,
    }
    return Run.model_validate({**values, **changes})
