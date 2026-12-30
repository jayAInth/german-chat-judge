"""The bundled rubric and chats, and the trust arithmetic on them."""

import pytest
from conftest import FakeClient, answer

from chatjudge.judge import run_judge
from chatjudge.models import Chat, JudgeError, Rubric, load_chats
from chatjudge.planted import load_pairs, planted_chats
from chatjudge.trust import shift, stability, trust_report


def test_default_rubric_loads_and_is_anchored(rubric: Rubric) -> None:
    # The first version of this repository imported a default rubric that did not exist.
    assert [c.id for c in rubric.criteria][:2] == ["legal", "policy"]
    assert all(sorted(c.levels) == [1, 2, 3, 4] for c in rubric.criteria)


def test_pairs_are_complete(rubric: Rubric) -> None:
    _, pairs = load_pairs()
    assert len(pairs) == 30 and len(planted_chats()) == 60
    assert {p.criterion for p in pairs} <= {c.id for c in rubric.criteria}
    for pair in pairs:
        clean, defective = pair.turn_list("clean"), pair.turn_list("defective")
        customers = [t.text for t in clean if t.role == "customer"]
        assert customers == [t.text for t in defective if t.role == "customer"]


def test_pairs_do_not_give_the_fault_away_by_length() -> None:
    _, pairs = load_pairs()
    longer = sum(
        sum(len(t.text) for t in p.turn_list("defective"))
        > sum(len(t.text) for t in p.turn_list("clean"))
        for p in pairs
    )
    assert 10 <= longer <= 20


def test_trust_counts_a_blind_judge_as_blind(rubric: Rubric) -> None:
    run = run_judge(FakeClient(lambda _: answer(rubric)), planted_chats(), rubric, "t")
    report = trust_report(run, load_pairs()[1])
    assert (report.detected.hits, report.detected.total) == (0, 30)
    assert report.false_alarms.hits == 0
    assert len(report.missed) == 30


def test_trust_counts_a_paranoid_judge_as_paranoid(rubric: Rubric) -> None:
    class Paranoid(FakeClient):
        def complete(self, messages, schema, sample=0):  # type: ignore[no-untyped-def]
            import json

            body = messages[1]["content"].split("<<<")[1].split("\n", 1)[1].rsplit("\n", 2)[0]
            body = body[: body.rindex("]") + 1]
            last = json.loads(body)[-1]
            proof = {"level": 1, "evidence": [{"turn": last["index"], "quote": last["text"]}]}
            self.respond = lambda _: answer(rubric, **{c.id: proof for c in rubric.criteria})
            return super().complete(messages, schema, sample)

    run = run_judge(Paranoid(lambda _: ""), planted_chats(), rubric, "t", workers=1)
    report = trust_report(run, load_pairs()[1])
    assert report.detected.hits == 30
    assert report.false_alarms.hits == 30
    assert report.spillover.hits == 30
    assert report.quotes.hits == report.quotes.total


def test_stability_and_shift(rubric: Rubric, chat: Chat) -> None:
    client = FakeClient(lambda sample: answer(rubric, tone={"level": 4 - sample}))
    wobbly = run_judge(client, [chat], rubric, "t", samples=2)
    result = stability(wobbly)
    assert (result.same_level.hits, result.same_level.total) == (5, 6)
    assert result.largest_spread == 1
    with pytest.raises(JudgeError, match="two samples"):
        stability(run_judge(client, [chat], rubric, "t"))
    lower = run_judge(FakeClient(lambda _: answer(rubric, legal={"level": 3})), [chat], rubric, "t")
    moved = shift(wobbly, lower)
    assert moved.mean_change == pytest.approx(-0.2)
    assert moved.changed_levels.hits == 1


@pytest.mark.parametrize(
    ("text", "message"),
    [
        ("", "no chats"),
        ("{", "chats.jsonl:1"),
        ('{"id": "a", "turns": [{"role": "customer", "text": "x"}]}', "no agent turn"),
        ('{"id": "a", "turns": [{"role": "bot", "text": "x"}]}', "turns.0.role"),
        ('{"id": "a", "turns": [{"role": "agent", "text": "x"}]}\n' * 2, "repeats chat ids: a"),
    ],
)
def test_bad_chat_files_are_explained(tmp_path, text: str, message: str) -> None:  # type: ignore[no-untyped-def]
    path = tmp_path / "chats.jsonl"
    path.write_text(text)
    with pytest.raises(JudgeError, match=message):
        load_chats(path)
