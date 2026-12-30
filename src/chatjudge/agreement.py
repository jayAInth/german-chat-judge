"""Agreement between the judge and real human labels, and between the humans themselves."""

from __future__ import annotations

import csv
from collections import defaultdict
from itertools import combinations
from pathlib import Path

from chatjudge.models import JudgeError, Rubric, Run, Strict
from chatjudge.stats import kappa_interval, weighted_kappa

COLUMNS = ("chat_id", "criterion", "rater", "level")
FEW_CHATS = 50

Labels = dict[str, dict[tuple[str, str], int]]  # rater -> (chat, criterion) -> level


class Agreement(Strict):
    raters: str
    criterion: str
    items: int
    chats: int
    exact: float
    kappa: float | None
    low: float | None
    high: float | None


def load_labels(path: Path, rubric: Rubric) -> Labels:
    known = {criterion.id for criterion in rubric.criteria}
    labels: Labels = defaultdict(dict)
    try:
        text = path.read_text(encoding="utf-8-sig")
    except OSError as error:
        raise JudgeError(f"Cannot read labels from {path}: {error.strerror}") from error
    reader = csv.DictReader(text.splitlines())
    if not set(COLUMNS) <= set(reader.fieldnames or []):
        raise JudgeError(f"{path} needs the columns {', '.join(COLUMNS)}")
    for number, row in enumerate(reader, start=2):
        chat, criterion, rater, level = ((row[name] or "").strip() for name in COLUMNS)
        if criterion not in known:
            raise JudgeError(f"{path}:{number}: unknown criterion {criterion!r}")
        if level not in {"1", "2", "3", "4"}:
            raise JudgeError(f"{path}:{number}: level must be 1, 2, 3 or 4, not {level!r}")
        if not chat or not rater or rater == "judge":
            raise JudgeError(f"{path}:{number}: chat_id and rater are required ('judge' is taken)")
        if (chat, criterion) in labels[rater]:
            raise JudgeError(f"{path}:{number}: {rater} already scored {chat} / {criterion}")
        labels[rater][chat, criterion] = int(level)
    if not labels:
        raise JudgeError(f"{path} contains no labels")
    return dict(labels)


def judge_labels(run: Run) -> dict[tuple[str, str], int]:
    """One level per chat and criterion. With repeats: the lower median, the cautious choice."""
    levels: dict[tuple[str, str], list[int]] = defaultdict(list)
    for result in run.results:
        for score in result.scores:
            levels[result.chat_id, score.id].append(score.level)
    return {key: sorted(values)[(len(values) - 1) // 2] for key, values in levels.items()}


def agreement(run: Run, labels: Labels, rubric: Rubric) -> list[Agreement]:
    """Every pair of raters, for all criteria together and for each one."""
    raters = {**labels, "judge": judge_labels(run)}
    rows = []
    for left, right in combinations(sorted(raters, key=lambda name: (name != "judge", name)), 2):
        shared = sorted(raters[left].keys() & raters[right].keys())
        if not shared:
            if left == "judge":
                raise JudgeError(f"{right} and the run have no chat and criterion in common")
            continue
        for criterion in ["all", *(item.id for item in rubric.criteria)]:
            keys = [key for key in shared if criterion in ("all", key[1])]
            if not keys:
                continue
            a = [raters[left][key] for key in keys]
            b = [raters[right][key] for key in keys]
            groups = [key[0] for key in keys]
            interval = kappa_interval(a, b, groups)
            kappa = weighted_kappa(a, b)
            rows.append(
                Agreement(
                    raters=f"{left} / {right}",
                    criterion=criterion,
                    items=len(keys),
                    chats=len(set(groups)),
                    exact=round(sum(x == y for x, y in zip(a, b, strict=True)) / len(keys), 4),
                    kappa=None if kappa is None else round(kappa, 4),
                    low=round(interval[0], 4) if interval else None,
                    high=round(interval[1], 4) if interval else None,
                )
            )
    return rows
