"""Score chats. The model gives levels and quotes; everything decided from them is plain code."""

from __future__ import annotations

import hashlib
import json
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Literal

from chatjudge.client import Client, LiveClient, Reply
from chatjudge.evidence import verify
from chatjudge.models import SHARED, Chat, CriterionScore, JudgeError, Result, Rubric, Run, Status
from chatjudge.prompt import Order, build_messages, response_schema


def parse_scores(content: str, chat: Chat, rubric: Rubric) -> list[CriterionScore]:
    """Turn a reply into checked scores. Raises ValueError if the reply breaks the contract."""
    data = json.loads(content)
    if not isinstance(data, dict):
        raise ValueError("reply is not a JSON object")
    scores = []
    for criterion in rubric.criteria:
        raw = data.get(criterion.id)
        if not isinstance(raw, dict):
            raise ValueError(f"reply has no scores for {criterion.id!r}")
        level = raw.get("level")
        if type(level) is not int or level not in criterion.levels:
            raise ValueError(f"{criterion.id!r} has the invalid level {level!r}")
        quotes: list[dict[str, Any]] = raw.get("evidence") or []
        evidence = [verify(int(q["turn"]), str(q["quote"]), chat.turns) for q in quotes]
        status: Status = "pass"
        if criterion.id in SHARED["needs_facts"] and not chat.facts.strip():
            status = "unchecked"
        elif level <= rubric.fail_at_or_below:
            status = "fail" if any(item.verified for item in evidence) else "unverified"
        scores.append(
            CriterionScore(
                id=criterion.id,
                level=level,
                status=status,
                finding=str(raw.get("finding", "")),
                evidence=evidence,
            )
        )
    return scores


def summarise(scores: list[CriterionScore], rubric: Rubric) -> tuple[float, str]:
    """Weighted mean level, and a verdict: any proven failure fails the chat.

    Unchecked criteria are left out of both.
    """
    scores = [score for score in scores if score.status != "unchecked"]
    if not scores:
        return 0.0, "review"  # nothing could be judged, so this must not read as a pass
    weights = {criterion.id: criterion.weight for criterion in rubric.criteria}
    total = sum(weights[score.id] for score in scores)
    overall = sum(score.level * weights[score.id] for score in scores) / total
    statuses = {score.status for score in scores}
    verdict = "fail" if "fail" in statuses else "review" if "unverified" in statuses else "pass"
    return round(overall, 4), verdict


def judge_chat(
    client: Client, chat: Chat, rubric: Rubric, sample: int, order: Order
) -> tuple[Result, Reply | None]:
    try:
        reply = client.complete(
            build_messages(chat, rubric, order), response_schema(rubric, order), sample
        )
    except JudgeError as error:
        return Result(chat_id=chat.id, sample=sample, verdict="error", error=str(error)), None
    try:
        scores = parse_scores(reply.content, chat, rubric)
    except (ValueError, KeyError, TypeError) as error:
        message = f"The judge's reply was not usable: {error}"
        return (
            Result(
                chat_id=chat.id, sample=sample, verdict="error", error=message, usage=reply.usage
            ),
            reply,
        )
    overall, verdict = summarise(scores, rubric)
    result = Result.model_validate(
        {
            "chat_id": chat.id,
            "sample": sample,
            "scores": scores,
            "overall": overall,
            "verdict": verdict,
            "usage": reply.usage,
        }
    )
    return result, reply


def rubric_hash(rubric: Rubric) -> str:
    return hashlib.sha256(rubric.model_dump_json().encode()).hexdigest()[:12]


def run_judge(
    client: Client,
    chats: list[Chat],
    rubric: Rubric,
    dataset: str,
    samples: int = 1,
    order: Order = "normal",
    workers: int = 2,
    on_result: Callable[[Result], None] = lambda _: None,
) -> Run:
    jobs = [(chat, sample) for chat in chats for sample in range(samples)]

    def work(job: tuple[Chat, int]) -> tuple[Result, Reply | None]:
        outcome = judge_chat(client, job[0], rubric, job[1], order)
        on_result(outcome[0])
        return outcome

    with ThreadPoolExecutor(max_workers=workers) as pool:
        outcomes = list(pool.map(work, jobs))
    replies = [reply for _, reply in outcomes if reply]
    mode: Literal["live", "replay"] = "live" if isinstance(client, LiveClient) else "replay"
    return Run(
        mode=mode,
        # The date of the newest model answer, not of the replay.
        created=max((reply.date for reply in replies), default=time.strftime("%Y-%m-%d")),
        model=replies[0].model if replies else client.model,
        rubric=f"{rubric.id}@{rubric.version}",
        rubric_hash=rubric_hash(rubric),
        prompt_order=order,
        dataset=dataset,
        samples=samples,
        results=[result for result, _ in outcomes],
    )
