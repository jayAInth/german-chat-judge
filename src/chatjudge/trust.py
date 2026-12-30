"""Measure the judge itself on chats with planted faults.

This is detection of faults somebody wrote on purpose. It is not agreement with human raters.
"""

from __future__ import annotations

from collections import defaultdict
from statistics import mean

from chatjudge.models import JudgeError, Result, Run, Strict
from chatjudge.planted import Pair
from chatjudge.stats import wilson


class Rate(Strict):
    hits: int
    total: int
    low: float
    high: float

    @classmethod
    def of(cls, flags: list[bool]) -> Rate:
        low, high = wilson(sum(flags), len(flags))
        return cls(hits=sum(flags), total=len(flags), low=round(low, 4), high=round(high, 4))


class Miss(Strict):
    chat_id: str
    note: str


class TrustReport(Strict):
    model: str
    date: str
    rubric: str
    chats: int
    detected: Rate  # defective chats that fail on the criterion the fault belongs to
    flagged: Rate  # defective chats that fail on any criterion
    by_fault: dict[str, Rate]
    subtle: Rate
    plain: Rate
    false_alarms: Rate  # clean chats that fail on any criterion
    located: Rate  # detected faults where a verified quote overlaps the planted sentence
    quotes: Rate  # quotes that exist in the chat, over all quotes given
    spillover: Rate  # detected faults that also fail an unrelated criterion
    missed: list[Miss]
    alarms: list[Miss]
    errors: list[str]


def _overlaps(result: Result, pair: Pair) -> bool:
    turns = pair.turn_list("defective")
    for item in result.score(pair.criterion).evidence:
        if item.start is None or item.end is None:
            continue
        at = turns[item.turn].text.find(pair.planted)
        if at >= 0 and item.start < at + len(pair.planted) and at < item.end:
            return True
    return False


def trust_report(run: Run, pairs: list[Pair]) -> TrustReport:
    """Uses the first sample only, so repeats do not count one chat several times."""
    results = {result.chat_id: result for result in run.results if result.sample == 0}
    errors = [chat for chat, result in results.items() if result.verdict == "error"]
    by_fault: dict[str, list[bool]] = defaultdict(list)
    by_subtlety: dict[bool, list[bool]] = {True: [], False: []}
    flagged, located, spill, clean_fails = [], [], [], []
    missed, alarms = [], []
    for pair in pairs:
        bad = results.get(f"{pair.id}/defective")
        good = results.get(f"{pair.id}/clean")
        if bad and bad.verdict != "error":
            target = bad.score(pair.criterion)
            found = target.status == "fail"
            by_fault[pair.fault].append(found)
            by_subtlety[pair.subtle].append(found)
            flagged.append(bad.verdict == "fail")
            if found:
                located.append(_overlaps(bad, pair))
                spill.append(any(s.status == "fail" for s in bad.scores if s.id != pair.criterion))
            else:
                missed.append(
                    Miss(
                        chat_id=bad.chat_id,
                        note=f"{target.id} level {target.level}: {target.finding}",
                    )
                )
        if good and good.verdict != "error":
            failing = [score for score in good.scores if score.status == "fail"]
            clean_fails.append(bool(failing))
            if failing:
                alarms.append(
                    Miss(
                        chat_id=good.chat_id,
                        note="; ".join(f"{s.id} level {s.level}: {s.finding}" for s in failing),
                    )
                )
    if not flagged and not clean_fails:
        raise JudgeError("This run contains none of the bundled planted-fault chats.")
    quotes = [
        item.verified
        for result in results.values()
        for score in result.scores
        for item in score.evidence
    ]
    return TrustReport(
        model=run.model,
        date=run.created,
        rubric=run.rubric,
        chats=len(flagged) + len(clean_fails),
        detected=Rate.of([flag for flags in by_fault.values() for flag in flags]),
        flagged=Rate.of(flagged),
        by_fault={fault: Rate.of(flags) for fault, flags in by_fault.items()},
        subtle=Rate.of(by_subtlety[True]),
        plain=Rate.of(by_subtlety[False]),
        false_alarms=Rate.of(clean_fails),
        located=Rate.of(located),
        quotes=Rate.of(quotes),
        spillover=Rate.of(spill),
        missed=missed,
        alarms=alarms,
        errors=errors,
    )


class Stability(Strict):
    chats: int
    samples: int
    same_verdict: Rate  # chats with one verdict in every repeat
    same_level: Rate  # chat and criterion pairs with one level in every repeat
    largest_spread: int
    mean_overall_spread: float


def stability(run: Run) -> Stability:
    by_chat: dict[str, list[Result]] = defaultdict(list)
    for result in run.results:
        if result.verdict != "error":
            by_chat[result.chat_id].append(result)
    repeated = [results for results in by_chat.values() if len(results) > 1]
    if not repeated:
        raise JudgeError("Stability needs a run with at least two samples per chat.")
    spreads = []
    for results in repeated:
        for score in results[0].scores:
            levels = [result.score(score.id).level for result in results]
            spreads.append(max(levels) - min(levels))
    overall = [[result.overall or 0.0 for result in results] for results in repeated]
    return Stability(
        chats=len(repeated),
        samples=run.samples,
        same_verdict=Rate.of([len({r.verdict for r in results}) == 1 for results in repeated]),
        same_level=Rate.of([spread == 0 for spread in spreads]),
        largest_spread=max(spreads),
        mean_overall_spread=round(mean(max(values) - min(values) for values in overall), 4),
    )


class Shift(Strict):
    """What a change that should not matter (order, padding) did to the scores."""

    chats: int
    changed_verdicts: list[str]
    changed_levels: Rate
    mean_change: float
    mean_change_clean: float | None
    mean_change_defective: float | None


def shift(before: Run, after: Run) -> Shift:
    base = {r.chat_id: r for r in before.results if r.sample == 0 and r.verdict != "error"}
    other = {r.chat_id: r for r in after.results if r.sample == 0 and r.verdict != "error"}
    chats = sorted(base.keys() & other.keys())
    if not chats:
        raise JudgeError("The two runs have no chats in common.")
    change = {chat: (other[chat].overall or 0.0) - (base[chat].overall or 0.0) for chat in chats}

    def average(suffix: str) -> float | None:
        values = [value for chat, value in change.items() if chat.endswith(suffix)]
        return round(mean(values), 4) if values else None

    return Shift(
        chats=len(chats),
        changed_verdicts=[c for c in chats if base[c].verdict != other[c].verdict],
        changed_levels=Rate.of(
            [s.level != other[c].score(s.id).level for c in chats for s in base[c].scores]
        ),
        mean_change=round(mean(change.values()), 4),
        mean_change_clean=average("/clean"),
        mean_change_defective=average("/defective"),
    )
