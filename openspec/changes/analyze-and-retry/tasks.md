# Tasks

Before starting: `graphify check-update .`, read RG-12 to RG-14, RG-33, RG-35, RG-36, RG-61 to RG-64, RG-79 to RG-81, RG-90, RG-92 and ADR-0005, 0006, 0008, 0017, 0021, 0023, 0032, 0035, 0038, then proposal.md (Q1 to Q9) and design.md. Every scenario of the deltas gets one sub-test named after its title (`docs/dev/testing.md` « Nommage »). No test touches the network: the AI service is the fake `Analyzer` (`analysistest`) or an `httptest.Server`; every store, pass and HTTP test opens a real temporary SQLite with all migrations.

The level of each scenario's test is given in its task:
- « Pass tests » run the real `Pass` over the fake and a fake clock.
- « Client-and-pass tests » run the real `anthropic.Client` against an `httptest.Server`, wired into a real `Pass`, in the external test package `analysis_test`.
- « HTTP tests » go through `httpapi.NewServer` with the real store and a real `Pass` over the fake (harness written in 6.1).

Within each group: tests first, see them fail, then implement, then the group's docs.

## 1. Contract

- [ ] 1.1 In `api/openapi.yaml` (design « Packages »):
  - Catalogue: add `analysis-busy` (409, « Another analysis is running », RG-33), `analysis-unavailable` (503, « No usable answer can come from the AI service », RG-33) and `not-retryable` (409, « Only a failed or analysed item can be queued again », RG-35); remove `not-failed`; `private-item` cites RG-14 too.
  - `analyzeItem`: description (synchronous, up to a few minutes, standard price, accepted statuses, `200` whatever the outcome of the response, **not idempotent: a client never retries it automatically, it refreshes the item instead**), `409` listing `private-item`, `not-ready`, `already-submitted`, `analysis-busy`, `budget-exceeded`, new `503` (`analysis-unavailable`).
  - `retryItem`: summary « Queue an item again », description (failed: attempts reset; analysed: reanalysis next night, fiche kept), `409` listing `private-item`, `not-retryable`.
  - Run `make generate`. Verify `make lint-api`, `make check-generated`, and that `TestEveryOperationAnswers501` and the whole `make test-backend` still pass (the stubs still answer 501).
- [ ] 1.2 Docs (doc-keeper): `docs/spec-v1.md` « API » (the two routes, their answers, the three problem types, `not-failed` gone, the non-idempotence note); verify `make check-docs`.

## 2. Migration, month's spend and cost

- [ ] 2.1 Write the migration of design D7 as `backend/internal/store/migrations/00008_analysis_calls.sql` (provisional number, renamed in 7.1), with its header. Write the migration test: version-7 base, migrate, `analysis_calls` exists and is empty, `STRICT` refuses a text in `input_tokens`, the index `analysis_calls_user_created` exists, no existing row changed. Verify `go test -race ./internal/store/ -run Migration`.
- [ ] 2.2 Check what goose v3.29.0 does when a binary with 7 migrations opens a database at version 8: a test that opens a migrated base with a provider over the first 7 files. Write the result in design.md « Migration Plan », replacing « unverified ». Verify the test passes and documents the behaviour.
- [ ] 2.3 Add `storetest.InsertAnalysisCall` (a row at a given date and cost, « until a store function writes one at a chosen date »). Write failing store tests:
  - `MonthSpend` sums batches and calls in `[from, to)`, ignores another user's rows and rows outside the bounds.
  - `RecordAnalysisCall` writes every column, filtered by `user_id`.
  - Verify they fail.
- [ ] 2.4 Write failing unit tests of `CallCost` (0.0286 for the usage of « The cost follows the batch price ») and re-run `BatchCost`'s (0.0143, 0.001). Refactor `cost.go` to `cost(u, p, ratio)` (design D11), implement `MonthSpend` and `RecordAnalysisCall`. Verify 2.3 and 2.4 pass with `-race`.
- [ ] 2.5 Pass tests: write « Immediate analyses count in the nightly guard » and re-run every scenario of the modified requirement « Sends are guarded in a fixed order ». Verify they pass.
- [ ] 2.6 Docs (doc-keeper):
  - `docs/spec-v1.md` « Modèle de données »: the `analysis_calls` table replaces the « Autres tables » line (columns, `STRICT`, no foreign key to `items`, index).
  - `docs/spec-v1.md` « Tokens et coût »: the standard price of a call, `MonthSpend` over both tables.
  - Glossary « Dépense du mois ».
  - Verify `make check-docs`.

## 3. Store: writing outside a batch, « Relancer », Privé

- [ ] 3.1 Add the `storetest` helpers of design D13 in `storetest/reading_state.go`: reading position and read status, pin, annotations, capture note. Each is documented « until E4/E5 writes it ». Verify their own tests, and that only tests use them (`git grep`).
- [ ] 3.2 Write failing store tests of the direct write path (design D3):
  - `ItemForAnalysis`: every status; private; deleted, unknown and another user's give `ErrNotFound`.
  - `WriteCallAnalysis`: accepted for `extracted`, `analyzed`, `failed`; `SettledNotSubmitted` for `queued` and `submitted`; `SettledDeleted` for a deleted item; versions from the provenance; `batch_id` cleared; `user_edited` kept.
  - `SettleCall`, one row per outcome × starting status:
    - a `failed` item counts from 0 attempts;
    - `analyzed` + invalid gives `extracted` with the fiche kept;
    - cut gives `extracted` and retried, or `failed` `too_long` when already retried;
    - storage failed counts one attempt;
    - `batch_id` is cleared in every row.
  - Every write advances `updated_at` and `change_seq`.
  - Verify they fail, and that every existing `WriteAnalysis` and `SettleItem` test still passes.
- [ ] 3.3 Write failing store tests:
  - RG-62 (design D5): a write over an item with a fiche sets `read_progress` 0 and keeps `read_status`, `is_pinned`, `annotations`, `user_note`; a first write keeps `read_progress`.
  - `RetryItem` (design D8): `failed` and `analyzed` items go `extracted` without batch, `attempts` 0, `last_error` null, `incomplete_retried` and the fiche kept; private gives `ErrPrivate`; `queued`, `extracted`, `submitted` give `ErrNotRetryable`; unknown, deleted and another user's give `ErrNotFound`; nothing written on a refusal.
  - `cancelQueuedReanalysis` through each caller (design D6): `SetPrivate(true)`, `settle` (batch and call), `DropPrivateFromBatch`, `FailBatch`, `closeBatch`. A private item with a fiche ends `analyzed` with counters reset and the caller's `change_seq`; a public one, or one without a fiche, ends `extracted`.
  - Verify they fail.
- [ ] 3.4 Implement design D3, D5, D6, D8 in `internal/store`: `lockItem` and the result target, `Provenance`, `WriteCallAnalysis`, `SettleCall`, the `read_progress` clause, `cancelQueuedReanalysis` and its five callers, `ItemForAnalysis`, `RetryItem`. Each writes in `BEGIN IMMEDIATE`, filters every statement by `user_id`, and draws `change_seq` through `nextChangeSeq`. Verify 3.2 and 3.3 pass with `-race`, and the whole `make test-backend`.
- [ ] 3.5 Pass tests:
  - Write « A reanalysis resets the reading position », « A first analysis leaves the reading position alone », « A nightly reanalysis keeps the user's fields », « A reanalysis left out of the send goes back to its fiche », « A rejected reanalysis of an item made private goes back to its fiche ».
  - Re-run every scenario of the modified requirement « A valid response is written to the item ».
  - Verify they pass.
- [ ] 3.6 Docs (doc-keeper):
  - `docs/metier.md`:
    - RG-13 and RG-14: an item checked Privé during an immediate analysis keeps its result (Q8); checking Privé cancels a queued reanalysis, and unchecking it queues nothing (Q9).
    - RG-62: the batch and the immediate analysis both reset the reading position.
    - Lifecycle diagram: `extracted → analyzed : coché Privé, réanalyse en file annulée`.
  - `docs/spec-v1.md` « Écriture d'une réponse valide » (`read_progress`, the direct-call provenance and the cleared `batch_id`).
  - Glossary « Réanalyse en file ».
  - Verify `make check-docs`.

## 4. Analyzer and Anthropic client

- [ ] 4.1 Re-read, at today's date, and write the date and figures in design.md, replacing each « unverified » they settle:
  - https://platform.claude.com/docs/en/api/errors: HTTP status of each error type, and how a credit balance too low is reported.
  - The Messages API request size limit.
  - https://platform.claude.com/docs/en/about-claude/pricing: Haiku 4.5 standard prices, cache ratios at the standard price, minimum cacheable prompt length.
  - The size in bytes of the cached prefix (fixed prompt and référentiel) of a request built for a seeded user, and its estimated token count.

  If a figure contradicts the proposal's cost or design D10's classification, stop and tell the main session.
- [ ] 4.2 Add `Message` to `analysis.Analyzer` (design D10). Extend the fake in `analysistest`:
  - scripted answers: a `Result`, a `RejectedError` with status and type, a `ServerError`, no answer, an unreadable answer;
  - a call that blocks until the test releases it or its context ends;
  - every body received, kept;
  - a `Message` call counter.

  Unit test the fake. Verify `go test -race ./internal/analysis/...`.
- [ ] 4.3 Write failing tests of `anthropic.Client.Message` against an `httptest.Server`:
  - The request: path `v1/messages`, `x-api-key`, `Content-Length` equal to `size`, body byte-identical to the one given.
  - A `200` with one `classify_item` call and the cache breakdown, then without breakdown.
  - `400` `invalid_request_error`, `401`, `402` `billing_error`, `404`, `413`, `429` give a `RejectedError` with status and type only, no API message in the error.
  - `500` and `529` give a `ServerError`.
  - An answer body over 4 MiB, and one that is not JSON, are unreadable.
  - A cancelled context.
  - **Exactly one request received** after a `500`, and after a connection closed without answer (hijacked and closed).

  Verify they fail.
- [ ] 4.4 Implement `Message` (raw `Post`, `WithMaxRetries(0)`, no `GetBody`, `WithResponseInto` bounded at `MaxResultLine`, the message decoder shared with `decodeLine`). Verify 4.3 passes, `make lint-backend` (SDK only in `analysis/anthropic`), and that no test reaches the network.
- [ ] 4.5 Docs (doc-keeper):
  - `docs/dev/conventions-backend.md` « HTTP sortant », client Anthropic paragraph: a direct call is never retried; its answer is bounded at 4 MiB; its time bound is 3 min; only `400 invalid_request_error` counts an attempt.
  - `docs/dev/testing.md` « Dépendances externes »: the fake plays direct calls, blocking calls and recorded bodies.
  - Verify `make check-docs`.

## 5. Immediate analysis and « Relancer » in the pass

- [ ] 5.1 Write the failing unit test of `Requests.WriteParams` (design D4): for an extracted link, a note and an image, the bytes equal the `params` member of the batch segment of the same item, parsed from `WriteBody`. Implement it. Verify it passes.
- [ ] 5.2 Write failing pass tests:
  - The request and the budget: « The call carries the request of the nightly batch », « A retried cut item is called with the doubled cap », « An image is sent as its reduced copy », « A reanalysis starts from the stored content » (the link's URL is an `httptest.Server` that counts zero hits), « Immediate analyses count in the spend », « Spend below the budget allows the call », « Last month's immediate analyses do not count », « The month of an immediate analysis follows Paris time », « Another user's spend does not count for an immediate analysis », « A batch in progress does not block an immediate analysis ».
  - One analysis at a time: « The nightly pass holds the analysis », « The nightly pass waits for an immediate analysis ».
  - Privacy, through the `beforeSend` hook: « An item made private while its request is built is not sent », « An item deleted while its request is built is not sent ».
  - Verify they fail.
- [ ] 5.3 Write failing pass tests of the outcomes:
  - « A rejected response creates no proposal », « An invalid reanalysis keeps the fiche and goes back to the queue », « The third invalid response fails the item », « A failed item counts its attempts from zero », « A request the service refuses as invalid counts an attempt ».
  - Cut responses: « A first cut response is retried with a doubled cap », « A cut reanalysis keeps the fiche », « A second cut response fails the item ».
  - « A stop during the call writes nothing ».
  - Changes during the call, using the blocking fake: « An item made private during the call keeps its result », « A correction made during the call is kept », « An item queued for the night during the call is analysed by the call », « A deleted item's call is dropped and paid ».
  - « An immediate reanalysis keeps the user's fields », « A cut immediate reanalysis of an item made private goes back to its fiche ».
  - Costs: « The cost follows the standard price », « A rejected response is paid », « A cut response is paid ».
  - Verify they fail.
- [ ] 5.4 Write failing client-and-pass tests: « Errors of the service change nothing », « A server error is not retried », « A lost connection is not retried », « An answer that never comes changes nothing » (call bound lowered through `PassConfig`), « An unreadable answer changes nothing ». Verify they fail.
- [ ] 5.5 Implement design D1, D2, D9 (pass side), D11, D12 in `internal/analysis`:
  - `immediate.go`: `Analyze`, `Retry`, the refusal errors, the outcome through the refactored `applyResult`, the log line.
  - `Abort` and `Close` with the lifetime context.
  - `DirectAnalysisTimeout` and `DirectCallTimeout`, the call bound overridable in `PassConfig` for tests.

  Verify 5.2 to 5.4 pass with `-race`, every existing pass, follow-up and result test still passes, and `Close` returns once a blocked call is cancelled.
- [ ] 5.6 Docs (doc-keeper):
  - `docs/metier.md`:
    - RG-33: statuses accepted, one analysis at a time, the refusals.
    - RG-35: « Relancer » for a `failed` item, and for an `analyzed` item to reanalyse it at night.
    - RG-36: a cut immediate analysis goes back to the queue.
    - RG-63: a reanalysis is asked now (immediate) or for the night (« Relancer »).
    - RG-81: immediate analyses count in the spend.
    - Lifecycle diagram: `extracted → analyzed`, `failed → analyzed` and `analyzed → analyzed` by an immediate analysis, `extracted`/`failed` → `extracted`/`failed` on its failures, `analyzed → extracted : « Relancer »`.
  - `docs/spec-v1.md` « Pipeline d'analyse »: the immediate analysis, the order of its refusals (design D12), its outcome table, the batch in progress that does not block, the time bounds, shutdown, cost recorded before the item, and Q7 (a call without answer is not recorded).
  - Glossary « Appel direct », « Relancer », « Analyse occupée », « Analyse indisponible ».
  - Verify `make check-docs`.

## 6. HTTP routes and wiring

- [ ] 6.1 Write the HTTP test harness in `internal/httpapi`: real store, real `Pass` over the fake `Analyzer`, `httpapi.NewServer` with `Options.Analyses`, a log buffer, and a `Run` of the nightly pass on demand. Verify an existing scenario runs through it.
- [ ] 6.2 Write failing HTTP tests:
  - « An extracted item is analysed now », « A failed item is analysed now », « An analysed item is reanalysed now ».
  - The refusals: « Without a token nothing is analysed », « Another user's item is not analysed », « An unknown or deleted item is not analysed », « An item still being extracted is refused », « An item in tonight's batch is refused », « Without an API key the analysis is unavailable », « A private item is refused before the budget », « An item being extracted is refused before the budget », « A running analysis is refused before the budget ».
  - « Private items at every status are never sent », « Budget reached, no immediate call », « Two immediate analyses at once », « An invalid response counts an attempt ».
  - « A client that leaves does not cancel the call »: a real `httptest.Server`, the client cancels its request while the fake blocks.
  - Verify they fail.
- [ ] 6.3 Write failing HTTP tests of « Relancer »: « A failed item is queued again », « A too long item gets one more try at the doubled cap », « An analysed item is queued for a reanalysis », « Queuing again sends nothing », « A private item is not queued again », « Items that are not failed nor analysed are not queued again », « Another user's item is not queued again », « An unknown item is not queued again ». Verify they fail.
- [ ] 6.4 Write failing HTTP tests:
  - item-editing: « An extracted item without fiche made private stays extracted », « A queued reanalysis made private goes back to its fiche », « A cancelled reanalysis made public again queues nothing ».
  - Re-run the five unchanged scenarios of the renamed requirement.
  - Log test « Immediate analysis logs carry no content ».
  - A test that `POST /api/items/{item_id}/analyze` gets a 5-minute write deadline and other routes keep theirs (`deadlineRecorder`, `body_internal_test.go`).
  - Verify they fail where new.
- [ ] 6.5 Implement in `internal/httpapi`:
  - `Analyses` in `Options`.
  - `analyze.go`: `AnalyzeItem` and `RetryItem`, the error-to-problem mapping with the French details of design D9 and D1.
  - The three problem types in `problem.go`.
  - The `analyzeItem` pattern in `boundTransfers`.
  - The two stubs removed from `stubs.go`.

  In `cmd/hippo`: `startAnalysis` returns the pass, which goes into `httpapi.Options.Analyses`; `server.RegisterOnShutdown(pass.Abort)`; `stop` calls `pass.Close()` after its goroutines.

  Verify 6.2 to 6.4 pass with `-race`, `TestEveryOperationAnswers501` passes without the two operations, and a `cmd/hippo` test shows that a stop during a blocked call returns within the shutdown bound with the item unchanged.
- [ ] 6.6 Docs (doc-keeper):
  - `docs/spec-v1.md` « API »: the 5-minute write deadline of `analyzeItem`, and the client that must not retry it.
  - `docs/dev/testing.md` « Tests obligatoires »: RG-12 immediate, RG-81 immediate, RG-35 immediate and RG-61 reanalysis now in place, with their scenario names.
  - `backend/CLAUDE.md` if a command or rule changed (else nothing).
  - Verify `make check-docs`.

## 7. Integration checks

- [ ] 7.1 Rebase on `main`. Rename the migration to « highest number on `main` + 1 » (design D7) and re-run the migration tests. Check that the numbers on the branch follow `main`'s without a gap or a duplicate (`ls backend/internal/store/migrations`).
- [ ] 7.2 `make check` green (lint, tests with `-race`, generated files, contract, schemas, docs, infra, OpenSpec).
- [ ] 7.3 `code-reviewer` pass on the uncommitted diff. Points to check:
  - RG-12: four privacy checks, the `beforeSend` scenario, D6 on every put-back.
  - RG-90: every new statement filtered by `user_id`.
  - RG-81: guard under the mutex, cost row before the item.
  - No automatic retry: `WithMaxRetries(0)`, single-hit tests.
  - No content, API message nor validator message in logs.
  - SDK only in `analysis/anthropic`; no copy of `validate`, `writeAnalysis` or `settle`.

  Fix findings.
- [ ] 7.4 `/opsx:verify` on `analyze-and-retry`: every scenario has its test, and design deviations are written back into design.md.
- [ ] 7.5 `/opsx:archive` and the post-archive steps of `docs/dev/workflow.md`:
  - Backlog E3-06 and E3-07 marked done, E3-08 narrowed to the alert in Réglages.
  - Doc impact.
  - Purpose of `item-analysis` (immediate analysis, « Relancer » and reanalysis are now in) and of `item-editing` (the queued reanalysis exception).
  - `graphify update .`.
- [ ] 7.6 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md, migration numbers contiguous after `main`'s).
