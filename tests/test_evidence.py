import unicodedata

import pytest

from chatjudge.evidence import locate, verify
from chatjudge.models import Turn

TEXT = "Guten Tag! Die Frist beträgt „14 Tage“ –\n ab Erhalt der Ware."


def test_exact_quote_gives_its_span() -> None:
    span = locate("Die Frist beträgt", TEXT)
    assert span and TEXT[slice(*span)] == "Die Frist beträgt"


@pytest.mark.parametrize(
    "quote",
    [
        'Die Frist beträgt "14 Tage" - ab Erhalt',
        "  Die Frist   beträgt „14 Tage“ – ab Erhalt ",
        unicodedata.normalize("NFD", "Die Frist beträgt „14 Tage“ – ab Erhalt"),
    ],
)
def test_typography_may_differ(quote: str) -> None:
    span = locate(quote, TEXT)
    assert span and TEXT[slice(*span)] == "Die Frist beträgt „14 Tage“ –\n ab Erhalt"


@pytest.mark.parametrize(
    "quote",
    [
        "Die Frist beträgt 7 Tage",  # changed number
        "Guten Tag! ... ab Erhalt der Ware",  # stitched together
        "",
        "Tage",  # too short to prove anything
        "die frist beträgt",  # not copied
    ],
)
def test_wording_must_match(quote: str) -> None:
    assert locate(quote, TEXT) is None


def test_a_short_quote_counts_when_it_is_the_whole_turn() -> None:
    assert locate("Nein.", "Nein.") == (0, 5)


def test_wrong_turn_number_is_corrected_but_invented_text_is_not() -> None:
    turns = [
        Turn(role="customer", text="Wo ist mein Paket?"),
        Turn(role="agent", text="Das weiß ich nicht."),
    ]
    found = verify(0, "Das weiß ich nicht.", turns)
    assert (found.turn, found.verified) == (1, True)
    assert not verify(1, "Das Paket ist weg, Pech gehabt.", turns).verified
    assert not verify(99, "Das Paket ist weg, Pech gehabt.", turns).verified
