#!/usr/bin/env bash
# The body of action.yml. Reads its inputs from the environment, so it can also run locally.
set -euo pipefail

judge() { uv run --quiet --frozen --no-dev --project "$PROJECT" judge "$@"; }

if [[ -n "${CHATS:-}" ]]; then
  CANDIDATE="${RUNNER_TEMP:-/tmp}/candidate-run.json"
  judge run "$CHATS" --samples "${SAMPLES:-1}" --out "$CANDIDATE" \
    --cache "${RUNNER_TEMP:-/tmp}/judge-cache"
elif [[ -z "${CANDIDATE:-}" ]]; then
  echo "Set either chats or candidate." >&2
  exit 2
fi

args=("$BASELINE" "$CANDIDATE")
[[ "${STRICT:-false}" == "true" ]] && args+=(--strict)
[[ -n "${GITHUB_STEP_SUMMARY:-}" ]] && args+=(--summary "$GITHUB_STEP_SUMMARY")
judge gate "${args[@]}"
