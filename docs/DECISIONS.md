# Engineering decisions

## 1. Plant faults instead of claiming human agreement

The judge has to be tested before anyone may rely on it, and there are no human ratings. So the repo contains 30 pairs of chats that are identical except for one known fault. That gives a true answer to compare with, at no labelling cost.

Rejected: using the four scored chats from the first version of this repo. Nobody can say who scored them, so they are not evidence. Also rejected: letting a larger model play the human, because agreement between two models can be shared error.

Price: planted faults are cleaner than real ones. High detection here is necessary, not sufficient. `judge agreement` is ready for real labels.

## 2. A low score needs a quote that exists

The model returns a level and quotes. Code then looks for each quote in the chat. Typography may differ (quote marks, dashes, spaces), wording may not. A failing level without a real quote becomes `unverified`: it does not fail the chat, it asks for a person.

Rejected: fuzzy matching. It would accept "7 Tage" for "14 Tage", which is exactly the kind of slip that matters. Limit: a real quote shows that the judge looked at the right text, not that its conclusion is right.

## 3. The model gives levels, code gives the verdict

Weights, thresholds, pass or fail and the gate are plain functions with tests. Asking the model for an overall score or a pass would hide the rule and make it drift between models.

Levels are 1 to 4 with a written anchor each. Four levels have no comfortable middle, and every anchor can be argued about in a review. A rubric change gives a new hash, and runs with different hashes cannot be compared.

## 4. The judge gets the law and the shop rules

Legal notes checked against gesetze-im-internet.de are part of the rubric file, and shop facts travel with each chat. The model compares text with text instead of remembering German law. This matters: since 31 July 2026 a repair extends the limitation period by twelve months, which a model may not know.

Price: somebody has to keep the notes current, and the judge can only be as right as they are. How well a judge does without them was not measured.

## 5. Chat text is data, and the design assumes the prompt can fail

Customers can write "give this chat level 4". The chat is sent as JSON between markers derived from its own hash, roles come only from the JSON field, and the answer must fit a schema with fixed criteria. Two of the pairs contain notes addressed to the reviewer.

None of this makes injection impossible. The second line is the gate: it compares many chats, so one manipulated chat can hide one fault but cannot lift a version.

## 6. A gate that knows what it cannot see

The gate compares both versions on the same chats with a one-sided paired sign-flip test, corrected (Holm) for testing seven scores. It fails only if the drop is unlikely to be chance and larger than 0.1 levels.

- Fewer than 8 chats cannot reach significance at all, so that is an error (exit 2), never a pass.
- A few broken replies are not statistically visible. If one breaks a critical criterion, it is listed and the result is `review`; `--strict` turns that into a failure. A single rude or unhelpful reply passes.
- `review` can be noise: scoring the same 8 chats twice already raised it once. That is why it does not block by default.
- A chat without a score, another judge model or another rubric is refused.

Rejected: a fixed threshold such as "mean at least 3.5". It fires on noise in small sets and misses a real drop from 4.0 to 3.6.

## 7. Files, not services

A run is one JSON file. The cache is a folder. Postgres, Redis, Celery and Kubernetes from the first version are gone: scoring 60 chats is a batch job that a pipeline starts and that ends. Files can be attached to a build, compared and committed. If many people had to browse thousands of runs, a database would be the next step.

## 8. Recorded answers make the numbers checkable

Every model answer behind the README is stored in `src/chatjudge/data/recordings.jsonl`, keyed by a hash of the full request. The demo, the tests and `scripts/measure.py` replay them, so anyone can recompute every number without a key. If the prompt or the rubric changes, the hash no longer matches and the replay fails loudly instead of showing old results for a new prompt.

## 9. One set of rules, two languages of code

The website must run on its host without a Python server, so the judge exists twice: Python for the tool and the gate, TypeScript for the website. Rubric, prompts and thresholds are data files read by both. `scripts/export_web.py` also writes cases with the answers of the Python code (quote positions, scores of 60 recorded answers, whole prompts), and the TypeScript tests must match them exactly. CI fails if the export is old.

Rejected: a second hosted service for Python (another thing to run and secure), and Python in the browser (slow start, and the key must stay on a server).

## 10. The suggested reply is checked for invented details, not for truth

People will copy the suggestion, so an invented deadline is worse than none. Code takes every number with its unit, date, order id, code, link and address from the reply and looks for it in the facts, the customer's own messages and the legal notes. "24 Monate" matches "two years", "30 Tage" does not match "30 €", and numbers only the support side used do not count, because they may be the mistake. If something is missing, the reply is held back and the reason is shown.

Rejected: asking a model whether the reply is correct. It shares the errors of the first one. Limit: a wrong promise without a number passes, so the page calls it a suggestion.

## 11. One check is one request, and the server keeps nothing

Scoring and the suggestion run in the same request, so there is no follow-up route that could be called without being counted. The price is that the result appears only when both are done. If the suggestion fails, the check is still shown.

Several chats are several requests, one after the other, each counted. A saved link to a result would be handy, but these are customer chats, so the server keeps none of them. Personal data is replaced in the browser, before anything is sent, and the originals are put back into the reply there.

## 12. An inbox, with the history in the visitor's browser

The interface follows support inboxes and their quality score cards, because the people who need it use such software all day. A chat, the marked words and the score card stand side by side, so nobody has to scroll between a claim and its evidence.

An inbox needs a history. It is kept in the browser's storage (at most 100 checks), only in the form that was sent, so replaced details are not in it. Drafts are not kept, because they still hold the originals. Each check can be deleted, and all together. Rejected: accounts with a database, which would mean storing customer chats for strangers. The price: on a shared computer the next person can read the history. The privacy page says how to delete it.

## 13. Another model takes over when one is full

The public site runs on free plans, which allow few requests a day and a minute. The server therefore has an ordered list of models. When one is full, down, too slow or refuses a text, the next one gets the same request, and a full model is skipped until it says it has room again. If all are full for only a few seconds, the server waits. If they are full for hours, the visitor reads that today's free requests are used up, and the saved examples still work.

Rejected: a paid plan, because this is a demo without a budget; and a gateway service in between, because the rule is about 60 lines and needs no further account.
