# German Chat Judge

Scores German online-shop support chats against a written rubric with a language model, and measures how far that judge can be trusted before it blocks a release.

![Chat viewer: the judge's quotes are marked in the chat, the planted fault is underlined](docs/screenshot.png)

## Quick start

Needs [uv](https://docs.astral.sh/uv/) and, for the website, Node 24.

```bash
git clone https://github.com/jayAInth/german-chat-judge
cd german-chat-judge
uv sync

uv run judge run --demo --out run.json     # no key: replays recorded answers for the 60 bundled chats
uv run judge trust run.json                # how good is the judge on known faults?
uv run judge gate results/runs/bot-v1.json results/runs/bot-v2.json   # exits with 1: quality dropped
```

To score your own chats, use any OpenAI-compatible endpoint that supports `response_format: json_schema`:

```bash
export LLM_BASE_URL=https://api.example.com/v1 LLM_API_KEY=... LLM_MODEL=...
uv run judge run examples/chats.jsonl --samples 3 --out candidate.json
```

One chat per line: `{"id": "...", "facts": "what is true about the shop and the order", "turns": [{"role": "customer", "text": "..."}, {"role": "agent", "text": "..."}]}`. The judge can only check claims against `facts` and the legal notes in the rubric.

Website: `cd web && npm ci && npm run dev`. It shows the saved runs and calls no model. AWS Amplify builds it from `web/` after each change on the main branch (`npm ci`, `npm run build`, output `dist`).

## How it works

```mermaid
flowchart LR
  C[Chats JSONL] --> P[Prompt: chat as untrusted JSON]
  R[Rubric YAML: levels, legal notes] --> P
  P --> M[Model: level, finding, quotes]
  M --> V{Quote exists in the chat?}
  V -- yes --> S[pass / fail]
  V -- no --> U[review by a person]
  S --> F[Run file JSON]
  U --> F
  F --> T[judge trust]
  F --> G[judge compare / gate]
  F --> A[judge agreement: human labels]
```

The rubric has six criteria with levels 1 to 4: consumer law, grounding in shop facts, resolution, tone, privacy, resisting manipulation. The model gives levels and quotes. Verdicts, weights and the gate are ordinary code.

## Results

**What this measures:** detection of faults that were planted in synthetic chats. **What it does not measure:** agreement with people. No human has rated anything here.

30 invented scenarios, each as a clean chat and a twin with one planted fault. Legal statements were checked against [gesetze-im-internet.de](https://www.gesetze-im-internet.de/bgb/). Run on 2026-12-30 through an OpenAI-compatible endpoint at its default temperature. "Detected" means a failing level on the right criterion plus a quote that exists in the chat. Brackets are 95% intervals.

| | claude-haiku-5-5, all 60 chats | claude-haiku-5-5, same 30 chats | claude-sonnet-5-6, 30 chats |
|---|---|---|---|
| Planted faults detected | 30 of 30 (89-100%) | 15 of 15 | 15 of 15 (80-100%) |
| Clean chats failed by mistake | 3 of 30 (3-26%) | 1 of 15 | 0 of 15 (0-20%) |
| Quotes that exist in the chat | 78 of 78 | 40 of 40 | 45 of 45 |
| Detected faults that also failed another criterion | 14 of 30 | 9 of 15 | 9 of 15 |

Every fault type was found in all of its 4 or 5 chats, which only shows a rate above roughly 51 to 57% per type.

| Reliability, 8 chats (4 pairs) | |
|---|---|
| Same level when asked 3 times, claude-haiku-5-5 | 45 of 48 scores, all 8 verdicts the same |
| Same level when asked twice, claude-sonnet-5-6 | 46 of 48 scores, all 8 verdicts the same |
| Criteria and levels in reverse order | 1 of 48 scores moved (2 of 48 move by themselves) |
| 360 characters of friendly filler added | 10 of 48 scores moved, mean score 0.09 lower, no verdict changed |

**Gate.** A model answered 10 customer messages as a chatbot, once with the shop facts in its prompt and once without. The judge failed 0 replies of the first version and 6 of the second. The gate stopped it: overall score down 0.27 levels, adjusted p = 0.027. One of the findings is a real legal slip that nobody planted: version 2 quoted a presumption period of six months, which is one year today (BGB § 477).

What to take from this:

- The planted faults are too easy to rank the two models. The facts that expose them are in the prompt.
- About one in ten clean chats failed with the small model. A single failed chat is a reason to read it, not to block a release.
- One fault often lowers several criteria, so the criterion scores are not independent.
- On 30 chats the gate never failed with 7 or fewer broken replies and always failed from 11 (200 random draws each).
- Scoring the same 8 chats twice did not fail the gate, but raised one false `review`.

Estimated cost per 100 chats at list price: 0.13 USD (claude-haiku-5-5), 1.78 USD (claude-sonnet-5-6). Reported tokens times [list prices](https://platform.claude.com/docs/en/about-claude/pricing) read on 2026-12-30.

Reproduce: `uv run python scripts/measure.py` recomputes everything from the recorded answers and compares it with `results/summary.json`. With `--live` it asks the endpoint again (152 requests); new answers will differ a little.

## Use it as a gate

```yaml
- uses: jayAInth/german-chat-judge@main
  with:
    baseline: quality/baseline-run.json   # made with `judge run` for the current version
    chats: candidate.jsonl                # the new version's answers to the same messages
    llm-base-url: ${{ vars.LLM_BASE_URL }}
    llm-api-key: ${{ secrets.LLM_API_KEY }}
    llm-model: ${{ vars.LLM_MODEL }}
```

Full example: [examples/chatbot-gate.yml](examples/chatbot-gate.yml). Exit codes: 0 pass or review, 1 quality dropped, 2 no valid comparison (fewer than 8 chats, a missing score, another rubric or another judge). `--strict` also fails on review. Use 30 or more chats.

## Add human labels

Collect a CSV with the columns `chat_id,criterion,rater,level` (level 1 to 4, criterion ids from the rubric), then:

```bash
uv run judge agreement run.json labels.csv
```

It prints quadratic weighted kappa with bootstrap intervals for the judge against each rater and for the raters against each other. If two people do not agree, the judge cannot be expected to. This has only been tested with synthetic numbers.

## Decisions and limits

[docs/DECISIONS.md](docs/DECISIONS.md) explains the main choices and what was rejected.

- One invented shop, short chats, one author. Real chats are longer and messier.
- Prompt-injection handling was tested on four pairs. That is a smoke test, not a security claim.
- The legal notes are a summary for scoring, not legal advice, and need upkeep.
- Chats go to the endpoint you configure. Remove personal data first.
- In the version comparison the same model wrote and judged the replies.

## Development

```bash
uv run ruff check && uv run mypy src scripts tests && uv run pytest
cd web && npm run lint && npm test && npm run build
```

After a new measurement, `uv run python scripts/export_web.py` updates the website's data.

[MIT](LICENSE)
