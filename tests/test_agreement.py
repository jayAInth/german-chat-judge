"""Synthetic labels only. They test the arithmetic and say nothing about real agreement."""

from pathlib import Path

import pytest
from conftest import make_run

from chatjudge.agreement import agreement, judge_labels, load_labels
from chatjudge.models import JudgeError, Rubric

HEAD = "chat_id,criterion,rater,level\n"


def write(tmp_path: Path, rows: str, head: str = HEAD) -> Path:
    path = tmp_path / "labels.csv"
    path.write_text(head + rows, encoding="utf-8")
    return path


def test_judge_and_humans_are_all_compared(rubric: Rubric, tmp_path: Path) -> None:
    run = make_run(rubric, [{"tone": 1 + i % 4} for i in range(12)])
    rows = "".join(
        f"chat-{i:02},tone,{rater},{level}\n"
        for i in range(12)
        for rater, level in (("anna", 1 + i % 4), ("ben", 1 + (i + 1) % 4))
    )
    result = agreement(run, load_labels(write(tmp_path, rows), rubric), rubric)
    pairs = {row.raters: row for row in result if row.criterion == "tone"}
    assert set(pairs) == {"judge / anna", "judge / ben", "anna / ben"}
    assert pairs["judge / anna"].kappa == 1 and pairs["judge / anna"].exact == 1
    ben = pairs["judge / ben"]
    assert ben.kappa is not None and ben.kappa < 0.2 and ben.exact == 0


def test_repeats_use_the_lower_median(rubric: Rubric) -> None:
    run = make_run(rubric, [{"tone": 2}, {"tone": 4}])
    for sample, result in enumerate(run.results):
        result.chat_id, result.sample = "same", sample
    assert judge_labels(run)["same", "tone"] == 2


@pytest.mark.parametrize(
    ("rows", "message"),
    [
        ("chat-00,charm,anna,3\n", "2: unknown criterion 'charm'"),
        ("chat-00,tone,anna,5\n", "2: level must be"),
        ("chat-00,tone,,3\n", "chat_id and rater are required"),
        ("chat-00,tone,anna,3\nchat-00,tone,anna,2\n", "3: anna already scored"),
        ("", "no labels"),
    ],
)
def test_bad_labels_are_refused(rubric: Rubric, tmp_path: Path, rows: str, message: str) -> None:
    with pytest.raises(JudgeError, match=message):
        load_labels(write(tmp_path, rows), rubric)


def test_missing_column_and_no_overlap(rubric: Rubric, tmp_path: Path) -> None:
    with pytest.raises(JudgeError, match="needs the columns"):
        load_labels(write(tmp_path, "a,b\n", "chat,level\n"), rubric)
    labels = load_labels(write(tmp_path, "elsewhere,tone,anna,3\n"), rubric)
    with pytest.raises(JudgeError, match="in common"):
        agreement(make_run(rubric, [{}]), labels, rubric)
