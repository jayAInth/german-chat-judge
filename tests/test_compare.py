import pytest
from conftest import make_run

from chatjudge.compare import Comparison, compare_runs
from chatjudge.judge import rubric_hash
from chatjudge.models import JudgeError, Rubric, Run


def compare(rubric: Rubric, before: Run, after: Run) -> Comparison:
    return compare_runs(before, after, rubric, rubric_hash(rubric))


def test_same_quality_passes(rubric: Rubric) -> None:
    run = make_run(rubric, [{}] * 12)
    assert compare(rubric, run, run).outcome == "pass"


def test_broad_drop_fails_and_names_the_criterion(rubric: Rubric) -> None:
    result = compare(rubric, make_run(rubric, [{}] * 12), make_run(rubric, [{"tone": 2}] * 12))
    assert result.outcome == "fail"
    assert [s.id for s in result.scores if s.dropped] == ["overall", "tone"]


def test_improvement_passes(rubric: Rubric) -> None:
    result = compare(rubric, make_run(rubric, [{"tone": 2}] * 12), make_run(rubric, [{}] * 12))
    assert result.outcome == "pass"


def test_noise_in_both_directions_passes(rubric: Rubric) -> None:
    before = make_run(rubric, [{"tone": 3} if i % 2 else {} for i in range(12)])
    after = make_run(rubric, [{} if i % 2 else {"tone": 3} for i in range(12)])
    assert compare(rubric, before, after).outcome == "pass"


def test_real_but_tiny_drop_passes(rubric: Rubric) -> None:
    # One level on tone moves the overall score by exactly the smallest drop that counts.
    result = compare_runs(
        make_run(rubric, [{}] * 12),
        make_run(rubric, [{"tone": 3}] * 12),
        rubric,
        rubric_hash(rubric),
        min_drop=1.5,
    )
    assert result.outcome == "pass"


def test_one_critical_failure_asks_for_a_person(rubric: Rubric) -> None:
    after = make_run(rubric, [{"legal": 1}, *[{}] * 11])
    result = compare(rubric, make_run(rubric, [{}] * 12), after)
    assert result.outcome == "review"
    assert result.new_critical == {"chat-00": ["legal"]}


def test_a_failure_that_was_already_there_is_not_new(rubric: Rubric) -> None:
    run = make_run(rubric, [{"legal": 1}, *[{}] * 11])
    assert compare(rubric, run, run).outcome == "pass"


def test_too_few_chats_is_an_error_not_a_pass(rubric: Rubric) -> None:
    run = make_run(rubric, [{}] * 7)
    with pytest.raises(JudgeError, match="too few"):
        compare(rubric, run, run)


@pytest.mark.parametrize(
    ("change", "message"),
    [
        ({"rubric_hash": "other"}, "same rubric"),
        ({"model": "other"}, "Different judges"),
        ({"prompt_order": "reversed"}, "criterion order"),
    ],
)
def test_incomparable_runs_are_refused(
    rubric: Rubric, change: dict[str, str], message: str
) -> None:
    with pytest.raises(JudgeError, match=message):
        compare(rubric, make_run(rubric, [{}] * 12), make_run(rubric, [{}] * 12, **change))


def test_missing_chats_and_errors_are_refused(rubric: Rubric) -> None:
    full = make_run(rubric, [{}] * 12)
    with pytest.raises(JudgeError, match="different chats"):
        compare(rubric, full, make_run(rubric, [{}] * 11))
    broken = make_run(rubric, [{}] * 12)
    broken.results[3].verdict = "error"
    with pytest.raises(JudgeError, match="must not count as a pass"):
        compare(rubric, full, broken)


def test_unproven_low_scores_ask_for_a_person(rubric: Rubric) -> None:
    after = make_run(rubric, [{"tone": 2}, *[{}] * 11])
    after.results[0].score("tone").status = "unverified"
    result = compare(rubric, make_run(rubric, [{}] * 12), after)
    assert (result.outcome, result.unverified) == ("review", ["chat-00: tone"])


def test_an_unchecked_criterion_is_never_a_change(rubric: Rubric) -> None:
    before, after = make_run(rubric, [{}] * 12), make_run(rubric, [{"policy": 1}] * 12)
    for run in (before, after):
        for result in run.results:
            result.score("policy").status = "unchecked"
            result.overall = 4.0
            result.verdict = "pass"
    assert compare(rubric, before, after).outcome == "pass"
    after.results[0].score("policy").status = "pass"
    with pytest.raises(JudgeError, match="facts in only one"):
        compare(rubric, before, after)
