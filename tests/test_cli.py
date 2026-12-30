"""The commands as a user or a pipeline sees them: output, files and exit codes."""

import os
import subprocess
import sys
from pathlib import Path

import pytest
from conftest import make_run

from chatjudge.models import Rubric, load_run, write_json

ROOT = Path(__file__).resolve().parent.parent


def judge(*args: str | Path, **env: str) -> subprocess.CompletedProcess[str]:
    clean = {k: v for k, v in os.environ.items() if not k.startswith("LLM_")}
    return subprocess.run(
        [sys.executable, "-m", "chatjudge.cli", *map(str, args)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        env={**clean, "PYTHONUTF8": "1", **env},
    )


@pytest.fixture
def runs(rubric: Rubric, tmp_path: Path) -> dict[str, Path]:
    paths = {}
    versions: dict[str, list[dict[str, int]]] = {
        "good": [{}] * 12,
        "bad": [{"legal": 1}] * 12,
        "one": [{"legal": 1}, *[{}] * 11],
    }
    for name, levels in versions.items():
        paths[name] = tmp_path / f"{name}.json"
        write_json(paths[name], make_run(rubric, levels).model_dump())
    return paths


def test_gate_exit_codes(runs: dict[str, Path], tmp_path: Path) -> None:
    assert judge("gate", runs["good"], runs["good"]).returncode == 0
    summary = tmp_path / "summary.md"
    bad = judge("gate", runs["good"], runs["bad"], "--summary", summary)
    assert bad.returncode == 1 and "Judge gate: FAIL" in bad.stdout
    assert "Judge gate: FAIL" in summary.read_text(encoding="utf-8")
    assert judge("gate", runs["good"], runs["one"]).returncode == 0
    assert judge("gate", runs["good"], runs["one"], "--strict").returncode == 1
    missing = judge("gate", runs["good"], tmp_path / "nope.json")
    assert missing.returncode == 2 and "Cannot read run" in missing.stderr


def test_compare_reports_without_failing(runs: dict[str, Path]) -> None:
    result = judge("compare", runs["good"], runs["bad"])
    assert result.returncode == 0 and "DROP" in result.stdout


def test_run_without_settings_explains_what_to_do(tmp_path: Path) -> None:
    result = judge("run", "--out", tmp_path / "r.json")
    assert result.returncode == 2
    assert "LLM_BASE_URL" in result.stderr and "Traceback" not in result.stderr


def test_demo_run_is_labelled_and_feeds_the_trust_report(tmp_path: Path) -> None:
    out = tmp_path / "r.json"
    result = judge("run", "--demo", "--out", out)
    assert result.returncode == 0, result.stdout + result.stderr
    assert "DEMO: recorded answers" in result.stdout
    assert load_run(out).mode == "replay"
    trust = judge("trust", out)
    assert "not agreement with people" in trust.stdout


def test_demo_refuses_other_chats(tmp_path: Path) -> None:
    chats = tmp_path / "own.jsonl"
    chats.write_text('{"id": "a", "turns": [{"role": "agent", "text": "Guten Tag"}]}\n')
    result = judge("run", chats, "--demo", "--out", tmp_path / "r.json")
    assert result.returncode == 2 and "Demo mode only replays" in result.stdout


def test_saved_results_follow_from_the_recordings() -> None:
    done = subprocess.run(
        [sys.executable, ROOT / "scripts" / "measure.py"], capture_output=True, text=True
    )
    assert done.returncode == 0, done.stderr
