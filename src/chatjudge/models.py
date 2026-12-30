"""Data shapes shared by every command. Run files are these models written as JSON."""

from __future__ import annotations

import json
from importlib.resources import files
from pathlib import Path
from typing import Any, Literal

import yaml
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

Role = Literal["customer", "agent"]

DATA = Path(str(files("chatjudge") / "data"))
# Prompts and rules that the website's server uses too.
SHARED: dict[str, Any] = yaml.safe_load((DATA / "shared.yaml").read_text(encoding="utf-8"))


class JudgeError(Exception):
    """An expected problem with a message meant for the person running the command."""


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Turn(Strict):
    role: Role
    text: str = Field(min_length=1)


class Chat(Strict):
    id: str = Field(min_length=1)
    facts: str = ""
    turns: list[Turn] = Field(min_length=1)

    @model_validator(mode="after")
    def _has_agent_turn(self) -> Chat:
        if not any(turn.role == "agent" for turn in self.turns):
            raise ValueError(f"chat {self.id!r} has no agent turn to score")
        return self


class Criterion(Strict):
    id: str = Field(pattern=r"^[a-z_]+$")
    name: str
    question: str
    weight: float = Field(gt=0)
    critical: bool
    levels: dict[int, str]

    @model_validator(mode="after")
    def _four_levels(self) -> Criterion:
        if sorted(self.levels) != [1, 2, 3, 4]:
            raise ValueError(f"criterion {self.id!r} must anchor exactly the levels 1, 2, 3 and 4")
        return self


class Rubric(Strict):
    id: str
    version: str
    description: str
    fail_at_or_below: int = Field(ge=1, le=3)
    references: list[str]
    criteria: list[Criterion] = Field(min_length=1)

    @model_validator(mode="after")
    def _unique_criteria(self) -> Rubric:
        ids = [criterion.id for criterion in self.criteria]
        if len(ids) != len(set(ids)):
            raise ValueError("criterion ids must be unique")
        return self


class Evidence(Strict):
    """A quote the judge gave. `start` and `end` are offsets into the turn, set only if found."""

    turn: int
    quote: str
    verified: bool
    start: int | None = None
    end: int | None = None


# "unverified": the judge gave a failing level but no quote that exists in the chat.
# "unchecked": the criterion needs shop facts and there were none.
Status = Literal["pass", "fail", "unverified", "unchecked"]


class CriterionScore(Strict):
    id: str
    level: int = Field(ge=1, le=4)
    status: Status
    finding: str
    evidence: list[Evidence]


class Usage(Strict):
    prompt_tokens: int = 0
    completion_tokens: int = 0


class Result(Strict):
    chat_id: str
    sample: int
    scores: list[CriterionScore] = []
    overall: float | None = None
    verdict: Literal["pass", "fail", "review", "error"]
    usage: Usage = Usage()
    error: str | None = None

    def score(self, criterion_id: str) -> CriterionScore:
        return next(score for score in self.scores if score.id == criterion_id)


class Run(Strict):
    format: Literal["judge-run/1"] = "judge-run/1"
    mode: Literal["live", "replay"]
    created: str
    model: str
    rubric: str
    rubric_hash: str
    prompt_order: Literal["normal", "reversed"] = "normal"
    dataset: str
    samples: int
    results: list[Result]


def load_chats(path: Path) -> list[Chat]:
    """Read chats from JSONL: one `{"id", "facts", "turns": [{"role", "text"}]}` per line."""
    chats: list[Chat] = []
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except OSError as error:
        raise JudgeError(f"Cannot read chats from {path}: {error.strerror}") from error
    for number, line in enumerate(lines, start=1):
        if not line.strip():
            continue
        try:
            chats.append(Chat.model_validate_json(line))
        except ValidationError as error:
            detail = error.errors()[0]
            where = ".".join(str(part) for part in detail["loc"])
            raise JudgeError(f"{path}:{number}: {where} {detail['msg']}".strip()) from error
    if not chats:
        raise JudgeError(f"{path} contains no chats")
    ids = [chat.id for chat in chats]
    duplicates = sorted({chat_id for chat_id in ids if ids.count(chat_id) > 1})
    if duplicates:
        raise JudgeError(f"{path} repeats chat ids: {', '.join(duplicates)}")
    return chats


def load_rubric(path: Path) -> Rubric:
    try:
        return Rubric.model_validate(yaml.safe_load(path.read_text(encoding="utf-8")))
    except OSError as error:
        raise JudgeError(f"Cannot read rubric {path}: {error.strerror}") from error
    except (yaml.YAMLError, ValidationError) as error:
        raise JudgeError(f"Rubric {path} is not valid: {error}") from error


def load_run(path: Path) -> Run:
    try:
        return Run.model_validate_json(path.read_text(encoding="utf-8"))
    except OSError as error:
        raise JudgeError(f"Cannot read run {path}: {error.strerror}") from error
    except ValidationError as error:
        raise JudgeError(f"{path} is not a judge run file: {error.errors()[0]['msg']}") from error


def write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
