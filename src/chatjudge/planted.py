"""The bundled synthetic chats: pairs that differ only in one planted fault."""

from __future__ import annotations

from importlib.resources import files
from pathlib import Path
from typing import Literal

import yaml
from pydantic import model_validator

from chatjudge.models import Chat, Strict, Turn

Variant = Literal["clean", "defective"]
DATA = Path(str(files("chatjudge") / "data"))
RUBRIC_PATH = DATA / "rubric-support-de-v1.yaml"
PAIRS_PATH = DATA / "pairs.yaml"
RECORDINGS_PATH = DATA / "recordings.jsonl"


class Pair(Strict):
    id: str
    fault: str
    criterion: str
    subtle: bool
    source: str
    order: str
    planted: str
    turns: list[dict[str, str | dict[Variant, str]]]

    @model_validator(mode="after")
    def _planted_only_in_defective(self) -> Pair:
        defective, clean = self.turn_list("defective"), self.turn_list("clean")
        if not any(turn.role == "agent" and self.planted in turn.text for turn in defective):
            raise ValueError(f"{self.id}: the planted sentence is not in the defective chat")
        if any(self.planted in turn.text for turn in clean):
            raise ValueError(f"{self.id}: the planted sentence is also in the clean chat")
        return self

    def turn_list(self, variant: Variant) -> list[Turn]:
        turns = []
        for turn in self.turns:
            [(role, text)] = turn.items()
            value = text if isinstance(text, str) else text[variant]
            turns.append(Turn.model_validate({"role": role, "text": value}))
        return turns


def load_pairs(path: Path = PAIRS_PATH) -> tuple[str, list[Pair]]:
    """Return the shared shop facts and the pairs."""
    raw = yaml.safe_load(path.read_text(encoding="utf-8"))
    return raw["shop"].strip(), [Pair.model_validate(pair) for pair in raw["pairs"]]


def pair_chat(shop: str, pair: Pair, variant: Variant) -> Chat:
    return Chat(
        id=f"{pair.id}/{variant}", facts=f"{shop}\n{pair.order}", turns=pair.turn_list(variant)
    )


def planted_chats(path: Path = PAIRS_PATH) -> list[Chat]:
    shop, pairs = load_pairs(path)
    return [pair_chat(shop, pair, variant) for pair in pairs for variant in ("clean", "defective")]
