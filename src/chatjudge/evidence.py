"""Check that a quote the judge gave as evidence really is in the chat."""

from __future__ import annotations

import unicodedata

from chatjudge.models import SHARED, Evidence, Turn

MIN_QUOTE_CHARS: int = SHARED["min_quote_chars"]
_SAME = str.maketrans(
    {"„": '"', "“": '"', "”": '"', "«": '"', "»": '"', "’": "'", "‘": "'", "–": "-", "—": "-"}
)


def _normalise(text: str) -> tuple[str, list[int]]:
    """Fold quote marks, dashes and white space, and remember where each character came from."""
    out: list[str] = []
    origin: list[int] = []
    for index, char in enumerate(text):
        for folded in unicodedata.normalize("NFKC", char).translate(_SAME):
            if folded.isspace():
                if not out or out[-1] == " ":
                    continue
                folded = " "
            out.append(folded)
            origin.append(index)
    return "".join(out), origin


def locate(quote: str, text: str) -> tuple[int, int] | None:
    """Return the span of `quote` in `text`, or None. Wording must match; typography may differ."""
    # Compose first, so a decomposed umlaut (u + combining dots) equals the single character.
    needle = _normalise(unicodedata.normalize("NFC", quote))[0].strip().strip("\"'").strip()
    haystack, origin = _normalise(text)
    if not needle or (len(needle) < MIN_QUOTE_CHARS and needle != haystack.strip()):
        return None
    at = haystack.find(needle)
    if at < 0:
        return None
    return origin[at], origin[at + len(needle) - 1] + 1


def verify(turn: int, quote: str, turns: list[Turn]) -> Evidence:
    """Look in the turn the judge named, then in the others: a wrong number is not a fake quote."""
    order = [turn] if 0 <= turn < len(turns) else []
    order += [index for index in range(len(turns)) if index != turn]
    for index in order:
        span = locate(quote, turns[index].text)
        if span:
            return Evidence(turn=index, quote=quote, verified=True, start=span[0], end=span[1])
    return Evidence(turn=turn, quote=quote, verified=False)
