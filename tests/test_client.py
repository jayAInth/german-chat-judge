import json
from pathlib import Path
from typing import Any

import httpx
import pytest

from chatjudge.client import LiveClient, ReplayClient
from chatjudge.models import JudgeError

SCHEMA: dict[str, Any] = {"type": "object", "required": ["a"]}
ASK = [{"role": "user", "content": "hi"}]


def completion(content: str | None = '{"a": 1}', finish: str = "stop") -> httpx.Response:
    return httpx.Response(
        200,
        json={
            "model": "m-1",
            "choices": [{"message": {"content": content}, "finish_reason": finish}],
            "usage": {"prompt_tokens": 5, "completion_tokens": 2},
        },
    )


def client(
    responses: list[httpx.Response | Exception], cache: Path | None = None
) -> tuple[LiveClient, list[httpx.Request]]:
    seen: list[httpx.Request] = []

    def handle(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        response = responses[min(len(seen), len(responses)) - 1]
        if isinstance(response, Exception):
            raise response
        return response

    live = LiveClient(
        "https://x.test/v1",
        "secret",
        "m",
        cache,
        transport=httpx.MockTransport(handle),
        sleep=lambda _: None,
    )
    return live, seen


def test_request_shape_and_reply() -> None:
    live, seen = client([completion()])
    reply = live.complete(ASK, SCHEMA)
    assert (reply.content, reply.model, reply.usage.prompt_tokens) == ('{"a": 1}', "m-1", 5)
    assert str(seen[0].url) == "https://x.test/v1/chat/completions"
    assert seen[0].headers["authorization"] == "Bearer secret"
    assert json.loads(seen[0].content)["response_format"]["json_schema"]["schema"] == SCHEMA


def test_retries_transient_problems_and_malformed_answers() -> None:
    live, seen = client(
        [httpx.Response(429), httpx.ConnectError("x"), completion('{"b": 1}'), completion()]
    )
    assert live.complete(ASK, SCHEMA).content == '{"a": 1}'
    assert len(seen) == 4


@pytest.mark.parametrize(
    ("responses", "calls", "message"),
    [
        ([httpx.Response(503)], 4, "Gave up after 4 attempts: endpoint answered HTTP 503"),
        ([httpx.Response(401)], 1, "LLM_API_KEY"),
        ([httpx.Response(400, text="no such model")], 1, "no such model"),
        ([httpx.Response(200, text="<html>")], 1, "did not return a chat completion"),
        ([completion(None)], 1, "no content"),
        ([completion(finish="length")], 1, "cut off"),
    ],
)
def test_failures_are_explained(
    responses: list[httpx.Response | Exception], calls: int, message: str
) -> None:
    live, seen = client(responses)
    with pytest.raises(JudgeError, match=message):
        live.complete(ASK, SCHEMA)
    assert len(seen) == calls


def test_cache_serves_only_the_same_request(tmp_path: Path) -> None:
    live, seen = client([completion()], tmp_path)
    live.complete(ASK, SCHEMA)
    live.complete(ASK, SCHEMA)
    assert len(seen) == 1
    live.complete(ASK, SCHEMA, sample=1)  # a repeat must be a new answer
    live.complete([{"role": "user", "content": "other"}], SCHEMA)
    assert len(seen) == 3


def test_missing_settings_name_the_variables(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in ("LLM_BASE_URL", "LLM_MODEL", "LLM_API_KEY"):
        monkeypatch.delenv(name, raising=False)
    with pytest.raises(JudgeError, match=r"LLM_BASE_URL and LLM_MODEL.*--demo"):
        LiveClient.from_env(None)


def test_replay_never_makes_up_an_answer(tmp_path: Path) -> None:
    path = tmp_path / "r.jsonl"
    path.write_text(
        '{"alias": "small", "key": "k", "content": "{}", "model": "m", "usage": {}, "date": "d"}\n'
    )
    with pytest.raises(JudgeError, match="No recording"):
        ReplayClient(path, "small").complete(ASK, SCHEMA)
    with pytest.raises(JudgeError, match="no recordings for model 'large'"):
        ReplayClient(path, "large")
