# Proposal

Backlog stories: **E3-06 — Analyse an item now** and **E3-07 — Queue again and reanalyse**, with the first two points of **E3-08 — Respect the monthly budget** (the guard of the immediate analysis and `analysis_calls`; decided with Ghislain on 2026-11-30). The budget alert in Réglages stays in E3-08.

Rules: RG-12, RG-14, RG-33, RG-35, RG-36, RG-37, RG-61, RG-62, RG-63, RG-64, RG-79, RG-80, RG-81, RG-90 · ADRs: ADR-0005, ADR-0006, ADR-0008, ADR-0017, ADR-0021, ADR-0023, ADR-0032, ADR-0035, ADR-0038.

## Why

`POST /api/items/{item_id}/analyze` and `POST /api/items/{item_id}/retry` are in the contract but answer `501`. Without them, a capture waits for the night, a `failed` item stays failed for good (RG-35 promises « Relancer »), and a fiche cannot be redone (RG-14, RG-44: « pour la refaire, la réanalyse »). The batch pipeline (E3-01, E3-02) is in production: its request builder, its validation and its write can now serve a direct call.

## What Changes

- **Immediate analysis, synchronous** (decision Q1): `analyzeItem` builds the same request as the nightly batch (`docs/prompt/README.md`: fixed prompt, référentiel, forced `classify_item`, output cap 4 000 or 8 000 after a cut, image copy RG-38) and sends it once to the Messages API, at the standard price (RG-33, ADR-0005). The HTTP request waits for the answer and returns the updated `Item`. The response is validated and written by the code of E3-02 (`validate`, `writeAnalysis`), made usable outside a batch, not duplicated.
- **Statuses accepted by `analyze`** (decision Q3): `extracted`, `analyzed` (immediate reanalysis) and `failed`. Refused with `409`: private item, whatever its status (`private-item`, RG-12); `queued` (`not-ready`); `submitted` (`already-submitted`, RG-33). A reanalysis replaces the fiche, keeps every field of `user_edited`, the annotations, the capture note, the pin and the read status (RG-61), and sets `read_progress` to 0 (RG-62); it starts from the stored content (RG-63). This applies to the nightly batch too: its write now resets `read_progress` when the item had a fiche.
- **Budget guard and cost of immediate analyses** (decision Q2, RG-81, ADR-0021): before any content is read, the month's spend (Paris month) is compared to `MONTHLY_BUDGET_USD`; reached (`>=`): nothing is sent, `409 budget-exceeded`, the refusal is logged. Each immediate call that got an answer records its tokens and cost in a new table `analysis_calls` (one row per call, `user_id`); the cost uses the standard price (no batch discount) with the cache ratios of E3-02. The month's spend sums batches and immediate calls, for both guards (nightly pass and immediate analysis).
- **One analysis at a time** (decision Q5): the immediate analysis takes the mutex of the nightly pass, follow-up and reconciliation without waiting; when it is held, `409 analysis-busy` (« Une analyse est déjà en cours, réessaie dans un instant. »). This bounds memory (one image copy at a time, ADR-0038), stops a double tap from sending twice, keeps the nightly batch from taking the item during the call, and keeps two calls from passing the budget guard together. No daily cap: the budget bounds the spend.
- **Outcome of a direct call**, following RG-35 and RG-36 as the batch does:
  - valid response → `analyzed`, attempts reset; the model, prompt and envelope versions are those of the call (RG-64);
  - invalid response, or a request the service refuses as invalid (400 `invalid_request_error` unrelated to billing) → one attempt (`invalid_response` or `request_errored`), back to `extracted` with its fiche kept if any, `failed` at the third (decision Q6); `200` with the updated item;
  - response cut by its output cap → nothing written, no attempt, `incomplete_retried` set the first time (next try at 8 000, batch or immediate), `failed` « fiche trop longue » when already retried (RG-36); `200` with the item. For a reanalysis the previous fiche stays (RG-36);
  - no usable answer (no API key, 401/403, 404, 413, 429, billing, 5xx, 529, timeout, lost connection) → nothing written, no attempt, `503 analysis-unavailable`; the cost of an answer that never came is not known and not recorded (decision Q7).
  - item checked Privé during the call → it keeps the result, as an item whose batch already left (RG-14, decision Q8); item deleted during the call → nothing written (RG-79), the cost is recorded, `404`.
- **« Relancer »** (`retryItem`, decision Q4): puts the item back in the nightly queue (`extracted`, no batch), at half price:
  - `failed` → `attempts = 0`, `last_error` cleared; `incomplete_retried` is kept, so an item failed « fiche trop longue » gets one more try at 8 000 tokens;
  - `analyzed` → queued for a reanalysis next night; its fiche stays shown until the new one (RG-36), with the same rules as above (RG-61, RG-62);
  - refused with `409`: private item (`private-item`, RG-14: a private item is never reanalysed); `queued`, `extracted` or `submitted` (`not-retryable`, replacing `not-failed`).
  Nothing is sent to the AI by this route.
- **Contract**: `analyzeItem` documents `200`, `409` (`private-item`, `budget-exceeded`, `not-ready`, `already-submitted`, `analysis-busy`) and `503` (`analysis-unavailable`); `retryItem` documents `409` (`private-item`, `not-retryable`). New problem types `analysis-busy`, `analysis-unavailable`, `not-retryable`; `not-failed` is removed (never served: the route answered `501`).
- **Server timeout**: the 60 s write timeout of the HTTP server is extended for `analyzeItem` only, to cover a call bounded at a few minutes.
- **Logs**: one line per immediate analysis or retry: `user_id`, `item_id`, outcome, reason class or error type, tokens, cost, duration; never a title, content, response, fiche or API message (tested).

## Non-goals

- The budget alert and the month's cost in Réglages (E3-08, depends on E4-11 and E5-08); the app buttons « Analyser maintenant » and « Relancer » (E5).
- Bulk reanalysis (« every fiche of schema v1 ») and the requeue after a merge of a proposed type (RG-72, E4).
- A daily cap of immediate analyses; an asynchronous (`202`) analysis; a one-item batch.
- Any change to the system prompt, the `classify_item` envelope or a fiche schema; the prompt eval set (E3-09).
- Any read route of E4 (`feat/read-api`).

## Decisions taken with Ghislain (2026-11-30)

- **Q1** Immediate analysis by a synchronous call to the Messages API, standard price (about 2 ¢ for a usual item, 5 ¢ for a long article, against half at night).
- **Q2** The budget guard of the immediate analysis and `analysis_calls` ship with this change; the month's spend sums batches and immediate calls for both guards.
- **Q3** `analyze` accepts `extracted`, `analyzed` (immediate reanalysis) and `failed`.
- **Q4** `retry` puts `failed` and `analyzed` items back in the nightly queue.
- **Q5** One analysis at a time, sharing the nightly pass's mutex; `409 analysis-busy` when held.

## Decisions taken with Ghislain after the adversarial pass (2026-11-30)

- **Q6** A direct call applies exactly the outcomes of a batch line, whatever the starting status: an invalid or errored response counts one attempt and puts the item back to `extracted` (its fiche kept, if any), `failed` at the third attempt; a cut response follows RG-36 (back to `extracted` the first time, next try at 8 000 tokens, at night or immediate). `analyze` on a `failed` item first resets `attempts` and `last_error`, like `retry`.
- **Q7** A call billed but whose answer never comes (timeout, lost connection) is not recorded: the loss (a few cents at most per case) is accepted, documented and logged; ADR-0021 is unchanged, bounded by the prepaid credits, one call at a time and no automatic retry.
- **Q8** An item checked Privé during an immediate analysis keeps its result, as an item whose batch already left. RG-13 and RG-14 are extended to the immediate analysis.
- **Q9** Checking Privé on an item queued for a reanalysis (`extracted` with a fiche) cancels the reanalysis: the item goes back to `analyzed` with its fiche (RG-14: checking Privé prevents any reanalysis). Unchecking it later queues nothing.

Resolved in the design (objections of the adversarial pass): writes outside a batch through a precondition and a provenance passed by the caller (no claim in the database, the mutex held until the cost and the item are written, `batch_id` cleared by a direct write); no automatic retry of the SDK on the direct call; migration number taken at rebase as « max of `main` + 1 »; a call context detached from the client, bounded, cancelled and awaited by the analysis lifecycle at shutdown; a fixed and tested order of refusals, the budget checked under the mutex; one attempt only for a 400 `invalid_request_error` unrelated to billing, every other error `503` without attempt; the cost row written before the item, one month-spend function for batches and calls; a single-request mode of `Requests`; one cost function with a discount ratio; `404` when the item is deleted during the call.

Taken by the agent from the docs and listed in the framing message: cut and invalid responses follow RG-35 and RG-36 with `200` and the item; no usable answer gives `503` without attempt; an item checked Privé during the call keeps its result (RG-14); `retry` on a private item answers `private-item`; a crash during a call loses that call's cost (at most a few cents, accepted).

## Impact

- **AI cost**: new paid path, on demand only: about 0.02 $ per immediate analysis of a usual item (10 k input tokens, 1.5 k output), 0.05 $ for a long article; about 250 immediate analyses in the 5 $ budget. Bounded by the budget guard and by one call at a time. `retry` and reanalysis at night cost the batch price. Tests never call the real API (fake `Analyzer`, `httptest.Server`).
- **Private items**: never sent by the immediate analysis, checked before any read of the content and again under the claim transaction just before the send; a test proves that no request reaches the fake analyzer for a private item, whatever its status. `retry` refuses a private item.
- **Persisted data**: one migration (`analysis_calls`, `STRICT`, `user_id`, index on `(user_id, created_at)`), numbered at rebase as « max of `main` + 1 » (E4, `feat/read-api`, may merge first). Writes of `items` (statuses, attempts, `read_progress` on reanalysis). No existing data rewritten.
- **API contract**: the two operations are implemented; three problem types added, `not-failed` replaced by `not-retryable`; `503` on `analyzeItem`. Additive for clients: no client used these routes.
- **Prompt and fiche schemas**: none.
- **Configuration**: none new (`ANTHROPIC_API_KEY`, `ANALYSIS_MODEL`, prices and `MONTHLY_BUDGET_USD` exist).
- **Private flag** (`item-editing`): checking Privé on an `extracted` item that has a fiche cancels its queued reanalysis and puts it back to `analyzed` (decision Q9).
- **Docs**: `metier.md` RG-13 and RG-14 (immediate analysis keeps its result; Privé cancels a queued reanalysis), RG-33 (statuses accepted, one analysis at a time), RG-35 (« Relancer »), RG-62 or RG-63 (how a reanalysis is asked), RG-81 cross-reference; lifecycle diagram (`failed → analyzed`, `analyzed → analyzed`); `spec-v1.md` (immediate analysis, retry, `analysis_calls`); glossary; backlog E3-06, E3-07, E3-08 narrowed.
- **User QA: no.** Backend only; the app buttons come with E5.
