"""Talk to a chat completions endpoint, or replay responses that were recorded from one."""

from __future__ import annotations

import hashlib
import json
import os
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any, Protocol, Self

import httpx

from chatjudge.models import JudgeError, Usage

RETRY_STATUS = {408, 409, 429, 500, 502, 503, 504, 529}


def _follows(content: str, schema: dict[str, Any]) -> bool:
    """Cheap shape check, so a malformed answer is asked again instead of being cached."""
    try:
        data = json.loads(content)
    except ValueError:
        return False
    return isinstance(data, dict) and set(schema.get("required", [])) <= set(data)


class Reply:
    def __init__(self, content: str, model: str, usage: Usage, date: str) -> None:
        self.content = content
        self.model = model
        self.usage = usage
        self.date = date

    def to_dict(self) -> dict[str, Any]:
        return {
            "content": self.content,
            "model": self.model,
            "usage": self.usage.model_dump(),
            "date": self.date,
        }

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> Reply:
        return cls(raw["content"], raw["model"], Usage.model_validate(raw["usage"]), raw["date"])


def request_key(messages: list[dict[str, str]], schema: dict[str, Any], sample: int) -> str:
    """Identify a request by its content, so a changed prompt never gets an old answer."""
    payload = json.dumps([messages, schema, sample], ensure_ascii=False)
    return hashlib.sha256(payload.encode()).hexdigest()


class Client(Protocol):
    model: str

    def complete(
        self, messages: list[dict[str, str]], schema: dict[str, Any], sample: int = 0
    ) -> Reply: ...


class LiveClient:
    def __init__(
        self,
        base_url: str,
        api_key: str,
        model: str,
        cache_dir: Path | None = None,
        transport: httpx.BaseTransport | None = None,
        sleep: Callable[[float], None] = time.sleep,
        attempts: int = 4,
    ) -> None:
        self.model = model
        self._cache = cache_dir
        self._sleep = sleep
        self._attempts = attempts
        self._http = httpx.Client(
            base_url=base_url.rstrip("/") + "/",
            headers={"Authorization": f"Bearer {api_key}"} if api_key else {},
            timeout=180,
            transport=transport,
        )

    @classmethod
    def from_env(cls, cache_dir: Path | None, model: str | None = None) -> Self:
        base_url = os.environ.get("LLM_BASE_URL", "")
        model = model or os.environ.get("LLM_MODEL", "")
        missing = [
            name for name, value in (("LLM_BASE_URL", base_url), ("LLM_MODEL", model)) if not value
        ]
        if missing:
            raise JudgeError(
                f"Missing {' and '.join(missing)}. Set LLM_BASE_URL, LLM_MODEL and LLM_API_KEY for "
                "an OpenAI-compatible endpoint, or use --demo to replay recorded responses."
            )
        return cls(base_url, os.environ.get("LLM_API_KEY", ""), model, cache_dir)

    def complete(
        self, messages: list[dict[str, str]], schema: dict[str, Any], sample: int = 0
    ) -> Reply:
        key = request_key(messages, schema, sample)
        cached = self._cache / self.model.replace("/", "_") / f"{key}.json" if self._cache else None
        if cached and cached.exists():
            return Reply.from_dict(json.loads(cached.read_text(encoding="utf-8")))
        reply = self._request(messages, schema)
        if cached:
            cached.parent.mkdir(parents=True, exist_ok=True)
            partial = cached.with_suffix(".tmp")
            partial.write_text(json.dumps(reply.to_dict(), ensure_ascii=False), encoding="utf-8")
            partial.replace(cached)
        return reply

    def _request(self, messages: list[dict[str, str]], schema: dict[str, Any]) -> Reply:
        body = {
            "model": self.model,
            "messages": messages,
            "response_format": {
                "type": "json_schema",
                "json_schema": {"name": "scores", "strict": True, "schema": schema},
            },
        }
        problem = ""
        for attempt in range(self._attempts):
            if attempt:
                self._sleep(2.0**attempt)
            try:
                response = self._http.post("chat/completions", json=body)
            except httpx.TransportError as error:
                problem = f"cannot reach the endpoint ({type(error).__name__})"
                continue
            if response.status_code in RETRY_STATUS:
                problem = f"endpoint answered HTTP {response.status_code}"
                continue
            if response.status_code in (401, 403):
                raise JudgeError("The endpoint rejected the key. Check LLM_API_KEY.")
            if response.is_error:
                raise JudgeError(
                    f"The endpoint answered HTTP {response.status_code}: {response.text[:300]}"
                )
            reply = self._parse(response)
            if _follows(reply.content, schema):
                return reply
            problem = "the answer did not match the requested JSON schema"
        raise JudgeError(f"Gave up after {self._attempts} attempts: {problem}.")

    def _parse(self, response: httpx.Response) -> Reply:
        try:
            data = response.json()
            choice = data["choices"][0]
            content = choice["message"]["content"]
        except (ValueError, KeyError, IndexError, TypeError) as error:
            raise JudgeError("The endpoint did not return a chat completion.") from error
        if choice.get("finish_reason") == "length":
            raise JudgeError("The model's answer was cut off by its length limit.")
        if not content:
            raise JudgeError("The model returned no content (it may have refused).")
        usage = data.get("usage") or {}
        return Reply(
            content,
            data.get("model") or self.model,
            Usage(
                prompt_tokens=usage.get("prompt_tokens") or 0,
                completion_tokens=usage.get("completion_tokens") or 0,
            ),
            time.strftime("%Y-%m-%d"),
        )


class ReplayClient:
    """Serve recorded responses by request content. It cannot answer anything new."""

    def __init__(self, path: Path, model: str) -> None:
        self.model = model
        self._replies: dict[str, Reply] = {}
        with path.open(encoding="utf-8") as lines:
            for line in lines:
                raw = json.loads(line)
                if raw["alias"] == model:
                    self._replies[raw["key"]] = Reply.from_dict(raw)
        if not self._replies:
            raise JudgeError(f"There are no recordings for model {model!r}.")

    def complete(
        self, messages: list[dict[str, str]], schema: dict[str, Any], sample: int = 0
    ) -> Reply:
        reply = self._replies.get(request_key(messages, schema, sample))
        if reply is None:
            raise JudgeError(
                "No recording for this request. Demo mode only replays the bundled chats with the "
                "bundled rubric; set LLM_BASE_URL and LLM_MODEL to score anything else."
            )
        return reply
