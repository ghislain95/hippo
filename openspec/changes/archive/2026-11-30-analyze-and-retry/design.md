# Design

## Context

See proposal.md for the motivation and the decisions taken with Ghislain (Q1 to Q9, 2026-11-30). This design settles how they are built; the specs (`specs/item-analysis`, `specs/item-editing`) say what is observable.

Current state that shapes the approach (E3-01, E3-02 in production):

- One `analysis.Pass` per process, built by `startAnalysis` (`backend/cmd/hippo/analysis.go:50-115`); its `mu sync.Mutex` serialises `Run`, `Reconcile` and `Follow` (`pass.go:111-117`, `follow.go:23-25`). `stop` cancels the analysis context and waits for its goroutines; the HTTP server is built after it (`main.go:205-257`), with `WriteTimeout` 60 s and `shutdownTimeout` 10 s (`main.go:54`).
- The request builder `Requests` writes one segment per item, `{"custom_id":<id>,"params":{…}}` (`requests.go:243-293`), refuses a private item before reading anything (`requests.go:187-190`), and reads `store.AnalysisQueueItem`, which only `AnalysisQueue` returns (`store/analysis.go:31-40`, `extracted` items only).
- The result path: `validate` (`results.go:376`) then `store.WriteAnalysis` or `store.SettleItem` (`results.go:298-361`). Both lock the row with `lockSubmitted` (`store/results.go:154-182`: `status = 'submitted' AND batch_id IS ?`) and write with `WHERE … batch_id = ? AND status = 'submitted'`; `writeAnalysis` reads the model, prompt and envelope versions in the `batches` row (`store/results.go:309-314`). `settle` keeps the `batch_id` of an item it fails.
- `MonthSpend` sums `batches.cost_usd` only (`store/batches.go:69-77`); `BatchCost` hard-codes the batch discount (`cost.go:23-27`).
- `Analyzer` has `CreateBatch`, `ListBatches`, `GetBatch`, `Results` (`analyzer.go:14-33`, which announces « E3-06 adds its methods »). The client sends a batch with the SDK's raw `Post`, `WithMaxRetries(0)` and no `GetBody` (`anthropic/anthropic.go:151-168`), and maps errors to `RejectedError` (4xx), `ServerError` (5xx) or an unknown outcome, never keeping the API's message (`anthropic.go` `outcome`).
- `SetPrivate` never changes the status (`store/items.go:269-302`). `httpapi` already extends the write deadline of two routes through `boundTransfers` (`httpapi/body.go:180-213`) and answers items through `itemFromStore` (`httpapi/items.go:188`).
- Another session frames E4 (`feat/read-api`, merged into `main` on 2026-11-30, before this change): migration `00008_reading.sql`, `storetest` helpers for pin and annotations, `Item` read in a read-only transaction, FTS triggers on `title` and `search_text`.

`graphify affected` on `WriteAnalysis`, `settle`, `MonthSpend`, `BatchCost` and `NewRequests`: every caller is in `internal/analysis` and `internal/store` (`git grep` confirms). Every existing signature is kept and the new ones are added, so the change is not split into add, migrate, remove.

## Goals / Non-Goals

**Goals:**

- One write path for a response, whether it comes from a batch line or a direct call: no copy of `validate`, `writeAnalysis` or `settle`.
- An immediate analysis is sent at most once, by at most one goroutine at a time, after the same privacy and budget guards as a batch, and its cost is counted in both guards.
- A private item never leaves the NAS, on any path, including when it is checked Privé between the build and the send, and a test proves it (`docs/dev/testing.md` « Tests obligatoires »).
- Shutdown loses at most the call in flight (Q7), never writes into a closed database, and never waits more than the shutdown bound.

**Non-Goals:**

- The month's cost in `GET /api/stats` and the budget alert (E3-08 rest, E4-11): `MonthSpend` is ready for them.
- A claim of the item in the database during the call (rejected in D2).
- A `Retry-After` header on `analysis-busy` (rejected in D9: an adapted message instead).
- Any app code (E5).

## Vocabulary

Terms this change introduces or makes precise; `doc-keeper` adds them to `docs/glossary.md` in the task that first uses them.

| Term | Code | Meaning |
| --- | --- | --- |
| **Appel direct** | `direct call`, `Analyzer.Message`, table `analysis_calls` | The one request of an immediate analysis, sent to the Messages API outside any batch, at the standard price. Its tokens and cost are recorded in `analysis_calls`. |
| **Réanalyse en file** | `extracted` with a fiche | An item that has a fiche and waits in the nightly queue for its reanalysis (« Relancer » on an `analyzed` item, or an immediate reanalysis that failed or was cut). Its previous fiche stays shown (RG-36). Checking Privé cancels it (Q9). |
| **Relancer** | `POST /api/items/{id}/retry`, `retryItem` | Put a `failed` item, or an `analyzed` one for a reanalysis, back in the nightly queue, at the batch price. Sends nothing. Not to be confused with the **analyse immédiate**, which sends at once. |
| **Analyse occupée** | `analysis-busy` | Refusal of an immediate analysis while another analysis runs (another immediate analysis, the nightly pass, the follow-up or the reconciliation). |
| **Analyse indisponible** | `analysis-unavailable` | Refusal of an immediate analysis when no usable answer can come: no API key, the AI service in error or silent, the NAS unable to build the request, the backend stopping. Nothing written, no attempt. |
| **Dépense du mois** | `MonthSpend` | The recorded cost of a user's batches and immediate analyses created in the current Paris calendar month, compared to the budget by both guards (RG-81). |

## Packages, contracts and artefacts touched

| Where | Change |
| --- | --- |
| `api/openapi.yaml` | catalogue: `analysis-busy` (409), `analysis-unavailable` (503), `not-retryable` (409) added, `not-failed` removed; `analyzeItem`: description (synchronous, up to a few minutes, not idempotent, never retried automatically by a client), `409` list completed with `analysis-busy`, `503` added; `retryItem`: summary « Queue an item again », description (failed and analysed items), `409` `private-item`, `not-retryable`; `make generate` |
| `internal/store` | migration `NNNNN_analysis_calls.sql` (D7); `results.go`: result target and provenance (D3), direct-call entry points, attempts of a `failed` item, `read_progress` (D5), cancel of a queued reanalysis of a private item (D6); `batches.go`: `MonthSpend` with calls, `RecordAnalysisCall`; `items.go`: `SetPrivate` (Q9), `RetryItem` (D8); `analysis.go`: `ItemForAnalysis` |
| `internal/store/storetest` | helpers for states no store function writes yet: reading position and read status, pin, annotations, an immediate analysis row (D13) |
| `internal/analysis` | `immediate.go` (new: `Pass.Analyze`, `Pass.Retry`, refusals, outcome, log line), `pass.go` (`Pass.Abort`, `Pass.Close`), `requests.go` (`WriteParams`, D4), `cost.go` (D11), `analyzer.go` (`Message`, D10) |
| `internal/analysis/anthropic` | `Message` (D10) |
| `internal/analysis/analysistest` | fake `Message`: scripted answers, a call that blocks until released, recorded bodies, a call counter |
| `internal/httpapi` | `analyze.go` (new: `AnalyzeItem`, `RetryItem`, problem mapping), `problem.go` (three types), `body.go` (write deadline of `analyzeItem`, D9), `server.go` (`Analyses` interface in `Options`), `stubs.go` (two stubs removed) |
| `cmd/hippo` | `startAnalysis` returns the pass with its stop; the pass is given to `httpapi.Options`; `server.RegisterOnShutdown(pass.Abort)` (D9) |
| Docs (doc-keeper) | `docs/metier.md` RG-13, RG-14, RG-33, RG-35, RG-62, RG-63, RG-81, lifecycle diagram; `docs/spec-v1.md` (immediate analysis, « Relancer », `analysis_calls`, `MonthSpend`, timeouts); glossary; `docs/dev/testing.md` « Tests obligatoires »; backlog E3-06, E3-07 done, E3-08 narrowed |

No app folder, no fiche schema, no prompt text changes.

## Decisions

### D1. The immediate analysis is a method of the pass, behind an `httpapi` interface

`httpapi` declares `Analyses { Analyze(ctx, userID, itemID) (store.Item, error); Retry(ctx, userID, itemID) (store.Item, error) }`, implemented by `*analysis.Pass` and wired by `cmd/hippo` (layers of `docs/dev/conventions-backend.md` « Dépendances entre couches »: the handler decodes, calls, maps errors to problems; no rule in it). Living on the pass, the immediate analysis shares its mutex (Q5), its validator, its configuration (model, prompt, prices, budget, image copier, temporary files) and its lifetime.

Refusals are sentinel errors of `internal/analysis`, one per problem type (`ErrPrivate`, `ErrNotReady`, `ErrSubmitted`, `ErrBusy`, `ErrBudgetReached`, `ErrUnavailable`, `ErrNotRetryable`), plus `store.ErrNotFound`. The handler maps them with `errors.Is`; any other error is a `500` (existing `ResponseErrorHandlerFunc`). Every outcome that wrote something (valid, invalid, errored, cut, too long, storage failed) answers `200` with the item re-read by `store.Item` and mapped by the existing `itemFromStore`. A missing item at that read answers `404`.

Alternative rejected: a new domain package `internal/immediate`. It would need the pass's mutex, validator and request building exported, for no gain.

### D2. One analysis at a time: the pass mutex, no claim in the database

`Analyze` calls `p.mu.TryLock()` and returns `ErrBusy` when it fails (Go 1.18+ `sync.Mutex.TryLock`, `backend/go.mod` go 1.27.3). It holds the mutex until the cost row and the item are written. `Run`, `Reconcile` and `Follow` keep `Lock()`: a follow-up tick or the nightly schedule that comes during a call waits for it (spec « The nightly pass waits for an immediate analysis »).

Every write that moves an item to or from `submitted` runs under that mutex (submission, put-backs, result lines, closing). During a call, the item can therefore be neither submitted nor taken by a batch. What can change it during the call goes through its own transaction, and D3's precondition accepts it: Privé (Q8), a correction, « Relancer » (no mutex, D8), a deletion.

Alternative rejected: a claim in the database (`status = 'submitted'` with a pseudo-batch, or a column). It would show the item as « in tonight's batch » during the call. A crash during the call would also leave a claim that needs a recovery at start-up. One process holds the database (ADR-0003, ADR-0004), so the mutex is enough. The mutex is process-wide, not per user: one call at a time bounds the memory (one image copy, ADR-0038) and keeps two calls from passing the budget guard together. With one user in V1, nothing is lost.

`analysis-busy` can last: up to `DefaultSendTimeout` (10 min) during the nightly send, `DefaultReadTimeout` (10 min) during a results read, `DirectCallTimeout` (3 min) during another call. The problem's `detail` says so (D9).

### D3. One write path: result target and provenance

`lockSubmitted` becomes `lockItem(ctx, tx, userID, itemID, target)`. `target` is either a batch (`status = 'submitted' AND batch_id IS ?`, as today) or a direct call (`status IN ('extracted', 'analyzed', 'failed')`). It also reads `status`. Not matching gives `SettledNotSubmitted`, a deleted row `SettledDeleted`, as today. `settle` and `writeAnalysis` take the same `target` and build their `WHERE` from it. Their bodies, the validation steps that read the database, the proposals, the tags and `user_edited` handling are untouched.

- **Provenance**: `writeAnalysis` takes `Provenance{Model, PromptVersion, EnvelopeVersion}`. For a batch target, the public `WriteAnalysis` reads it in the `batches` row in the same transaction, as today. For a call, the pass passes its configured model and prompt, those the request was built with (RG-64).
- **Batch**: a direct write sets `batch_id = NULL` in every outcome, `failed` included. The batch a `failed` item kept did not produce this result.
- **Attempts of a `failed` item** (Q6): for a direct target whose locked status is `failed`, the base is 0 attempts and no `last_error`. The new values are computed in Go from the locked row and written explicitly. An invalid response then gives `extracted` with `attempts` 1; a cut response `extracted` with `attempts` 0, retried. A call without usable answer writes nothing, so the item stays `failed` with its counters (spec « Errors of the service change nothing »).
- **Precondition, not idempotence key**: a direct result is written once, never replayed, so no key guards a repeat. The broad precondition accepts every change a user can make during the call. Only a deletion drops the result (RG-79). An equality on `change_seq` or `updated_at` was rejected: a pin or an annotation during the call would drop a paid result.
- New public entry points, next to the unchanged `WriteAnalysis` and `SettleItem`: `WriteCallAnalysis(ctx, userID, itemID, Provenance, Analysis)` and `SettleCall(ctx, userID, itemID, Outcome)`. `SettleCall` accepts `OutcomeCut`, `OutcomeInvalid`, `OutcomeErrored`, `OutcomeStorageFailed`, never `OutcomeRequeue`.

The pass applies a direct answer with the same code as a line (`applyResult` refactored to take the target): stop reason `max_tokens` → cut; `validate` failure → invalid; `WriteCallAnalysis`; a write error other than a done context → `SettleCall(OutcomeStorageFailed)`, as `results.go:336-352` does for a line.

### D4. The request: the batch segment, sent as its `params`

`Analyze` reads the item with a new `store.ItemForAnalysis(ctx, userID, itemID)`. It returns the same `AnalysisQueueItem` as the queue (same columns, `is_private`, `incomplete_retried`, assets), plus its `status`, and `ErrNotFound` for an unknown, deleted or another user's item. Then it builds the référentiel (`LoadReferentiel`) and a one-item `Requests` (`NewRequests` with `BodyLimit: MaxMessageBody`), and `Add`s the item. The fail-closed private check of `Add` stays.

`Requests` gains `WriteParams(dst io.Writer, id string) (int64, error)`. It copies the item's segment without its `{"custom_id":<id>,"params":` prefix and its closing `}`. The prefix length is recorded at `write` time. The bytes sent are exactly the batch request's `params` (spec « The call carries the request of the nightly batch »), with no second request writer. The body goes to an unnamed temporary file (`Temp.NewFile`), as a batch body does, so the service never holds it whole.

`MaxMessageBody` is 128 MB (128 000 000 bytes), the Messages API's request size limit, beyond which it answers `413 request_too_large` (https://platform.claude.com/docs/en/api/errors, read on 2026-11-30). An item that does not fit (`Add` returns false) answers `503`, logged `too_large`. Realistically it cannot happen: 120 000 characters and one reduced image are under 2 MB.

Build errors map as in the pass: `ErrItemGone` → `404`; `ErrCopierUnavailable` → `503` `copier_unavailable`; a temporary-file error → `503` `storage_unavailable`.

### D5. RG-62: the reading position is reset when the item already had a fiche

The `UPDATE` of `writeAnalysis` sets `read_progress = CASE WHEN fiche_json IS NULL THEN read_progress ELSE 0 END`. It evaluates the old row, so « had a fiche » means a fiche before this write, and it serves the batch and the direct call alike. `read_status`, `is_pinned`, `annotations`, `user_note` are not in the statement (RG-61). A first analysis keeps whatever position the item had (spec « A first analysis leaves the reading position alone »).

### D6. A private item with a fiche is never queued for a reanalysis (Q9)

One store helper, `cancelQueuedReanalysis(ctx, tx, userID, ids)`, runs at the end of every transaction that puts items back to `extracted`:

```sql
UPDATE items SET status = 'analyzed', batch_id = NULL, attempts = 0, last_error = NULL, incomplete_retried = 0
 WHERE user_id = ? AND id IN (…) AND status = 'extracted' AND is_private = 1 AND fiche_json IS NOT NULL
   AND deleted_at IS NULL
```

Callers: `SetPrivate` (checking Privé), `mergeDuplicate` (a duplicate capture checked Privé, RG-15; added after the final review), `settle` (batch and direct), `DropPrivateFromBatch`, `FailBatch`, `closeBatch`. Each caller already wrote these rows with a fresh `change_seq` and `updated_at` in the same transaction, so the helper draws no new sequence. The row commits with the caller's value: the single-writer rule of `docs/dev/conventions-backend.md` « Stockage SQLite » holds. `analyzed_at`, the fiche and the classification are untouched: the item is exactly as after its last analysis.

Rationale: Q9 is stated for checking Privé, but the same state (`extracted`, private, with a fiche) can be reached by a put-back while the item is private: left out of the send, invalid or cut response of an item checked Privé after the send, refused send, closing. Left `extracted`, it would show « en attente » for ever. Unchecking it later would then reanalyse it, against Q9 (« Unchecking it later queues nothing ») and RG-14 (« empêche toute réanalyse »). One helper keeps the invariant everywhere at the cost of one statement per put-back.

### D7. Migration `analysis_calls`

```sql
-- +goose Up
-- E3-06 to E3-08 (change analyze-and-retry): the immediate analyses, for the month's spend
-- (RG-80, RG-81, ADR-0021). One row per direct call answered with a message. Not synced.
CREATE TABLE analysis_calls (
    id                          TEXT PRIMARY KEY,               -- ULID (ADR-0035)
    user_id                     TEXT NOT NULL REFERENCES users (id),
    item_id                     TEXT NOT NULL,                  -- no foreign key: the item may be purged (RG-79)
    model                       TEXT NOT NULL,
    prompt_version              INTEGER NOT NULL,
    envelope_version            INTEGER NOT NULL,
    input_tokens                INTEGER NOT NULL,
    output_tokens               INTEGER NOT NULL,
    cache_creation_input_tokens INTEGER NOT NULL,               -- 5-minute and 1-hour writes summed
    cache_read_input_tokens     INTEGER NOT NULL,
    cost_usd                    REAL NOT NULL,
    created_at                  TEXT NOT NULL                   -- ISO 8601 UTC, when the call was sent
) STRICT;

CREATE INDEX analysis_calls_user_created ON analysis_calls (user_id, created_at);
```

- A new file. No existing migration is touched (`docs/dev/conventions-backend.md` « Migrations »).
- **Number taken at rebase**: the file was written as `00008_analysis_calls.sql` on this branch. E4 (`read-api`) merged first with `00008_reading.sql`: at the merge of `main` (2026-11-30, task 7.1; a merge, the hooks forbid a rebase), the file was renamed `00009_analysis_calls.sql`, « highest number on `main` + 1 », and the migrations are contiguous from 00001 to 00009. Its tests seed a version-8 base (with E4's search index) and migrate it to 9. goose v3.29.0 refuses to migrate a database that holds a version above a missing one (`pressly/goose/v3@v3.29.0/internal/gooseutil/resolve.go:62`), and `store.migrationProvider` does not allow missing versions (`backend/internal/store/store.go:126`). If this file shipped as `00009` before E4's `00008_reading.sql`, the NAS would refuse to start on the update that brings E4 (RG-99). Whichever of E3 and E4 merges second renumbers. `/dod-check` checks that the numbers on the branch are contiguous after `main`'s.
- `item_id` keeps an id only, never content (RG-79, ADR-0027).
- The cost is written once, with the row. A call that got no message writes no row (Q7).
- `created_at` is the send instant (pass clock), so a call counts in the Paris month it was sent, as a batch does (`batches.created_at`).

### D8. « Relancer » is one store transaction, without the mutex

`Pass.Retry` calls `store.RetryItem(ctx, userID, itemID)` and writes the log line. `RetryItem` runs in one write transaction: read the item (`ErrNotFound` for unknown, deleted, another user's), private → `ErrPrivate`, status other than `failed` or `analyzed` → `ErrNotRetryable`. Then:

```sql
UPDATE items SET status = 'extracted', batch_id = NULL, attempts = 0, last_error = NULL, updated_at = ?, change_seq = ?
 WHERE user_id = ? AND id = ? AND status IN ('failed', 'analyzed') AND is_private = 0 AND deleted_at IS NULL
```

`incomplete_retried` is kept (an item failed « fiche trop longue » gets its 8 000 tokens); the fiche, the classification and `analyzed_at` are kept (RG-36). It sends nothing, so no budget check and no mutex. A retry during the nightly pass is not in its selection and waits for the next night. During a submission, `SubmitBatch` re-reads under `BEGIN IMMEDIATE`. During an immediate call, D3's precondition writes the call's result (spec « An item queued for the night during the call is analysed by the call »).

### D9. Contexts, timeouts, shutdown

- **Request context ignored for the work**: after the mutex is taken, the work runs under `context.WithoutCancel(ctx)`, bounded by `DirectAnalysisTimeout` (4 min) and cancelled by the pass's lifetime (below). A client that disconnects (app put in the background, network change) does not abort a call that may already be billed: the result is written and the app gets it at its next sync (spec « A client that leaves does not cancel the call »).
- **Bounds**: the image copy is bounded by its child (30 s, `imagecopy.Timeout`, `internal/imagecopy/imagecopy.go:32`). The call has its own `DirectCallTimeout` (3 min), under the transport's `responseHeaderTimeout` (5 min, `anthropic.go:39`), which bounds a non-streaming generation since the headers come after it. The writes after the answer use `context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)` (10 s), as `Pass.send` does.
- **Deadlines**: `boundTransfers` gains the pattern `POST /api/items/{item_id}/analyze` and extends both the read and the write deadlines to `analysisTimeout` = 5 min, through `extendDeadlines` (`body.go`). The read deadline too: once the server's 60 s `ReadTimeout` passes, `net/http` cancels the request's context (see « As built (tasks 4 to 6) »). Other routes keep 60 s.
- **Shutdown**: the pass gets a lifetime context created in `NewPass`. `Abort()` cancels it (idempotent). `Close()` aborts, then takes `mu`, which waits for a running `Analyze`, `Run` or `Follow` to return, marks the pass closed, and releases it; a closed pass answers `ErrUnavailable`. `cmd/hippo` registers `server.RegisterOnShutdown(pass.Abort)`. `net/http` runs it when `Shutdown` starts (https://pkg.go.dev/net/http@go1.27.3#Server.RegisterOnShutdown; **unverified** for the exact Go version, the API exists since Go 1.9), so the call in flight ends at once with nothing written, its handler answers `503`, and `Shutdown` does not wait its 10 s. `startAnalysis`'s `stop` calls `pass.Close()` after its goroutines returned: the store is closed after the last write.
- **Busy text**: `analysis-busy` carries the detail « Une analyse est déjà en cours, elle peut durer quelques minutes. Réessaie plus tard. ». No `Retry-After`: the wait is unknown, and a header would need its own declaration on a `409` shared by five problem types.

### D10. `Analyzer.Message`: one raw call, never retried

```go
// Message sends the body of one Messages API request, size bytes read from body, once: never
// retried. It returns the result of an answered call (Kind ResultSucceeded, StopReason, ToolCalls,
// Usage), a *RejectedError for a client error status (4xx), a *ServerError for a server error
// status (5xx), or another error when no usable answer came (none, cut, unreadable).
Message(ctx context.Context, body io.ReadSeeker, size int64) (Result, error)
```

- `internal/analysis/anthropic` sends it as `CreateBatch` does (`anthropic.go:151-168`): `c.sdk.Post(ctx, "v1/messages", io.LimitReader(body, size), …)` with `option.WithMaxRetries(0)`, `Content-Type`, and the middleware that sets `ContentLength` and clears `GetBody`. The SDK retries 2 times by default (`anthropic-sdk-go/v2@v2.15.0/internal/requestconfig/requestconfig.go:177`), including without any answer (`:273`). A body without `GetBody` is never retried (`:267`), and `WithMaxRetries(0)` says it twice. A second call would be a second bill with one row. Tested on an `httptest.Server`: exactly one hit after a `500` and after a connection closed without answer (spec « A server error is not retried », « A lost connection is not retried »).
- `Messages.New` is not used: it would need the SDK's typed params instead of Hippo's bytes, and it applies `CalculateNonStreamingTimeout` (`message.go:107-110`).
- The answer is read through `option.WithResponseInto` and bounded at `MaxResultLine` (4 MiB, `anthropic/results.go:23`). It is decoded by the decoder of a result line's `message` (`decodeLine`, `anthropic/results.go:260-292`), factored out so the usage split (5-minute and 1-hour cache writes) is the same. A body over the bound or not JSON is an unreadable answer, with no usable answer.
- **Classification** (in `internal/analysis`, where the rule lives): only a `400` with the error type `invalid_request_error` **not about billing** counts one attempt (`OutcomeErrored`, `request_errored`). Every other `RejectedError`, every `ServerError`, no answer, a cut or unreadable answer answers `503` with nothing written: `401` `authentication_error`, `402` `billing_error`, `403` `permission_error`, `404` `not_found_error` (a model name wrong in `ANALYSIS_MODEL`), `409`, `413` `request_too_large`, `429` `rate_limit_error` (including `enforced_spend_limit_reached`), `500` `api_error`, `504` `timeout_error`, `529` `overloaded_error`: the statuses documented by https://platform.claude.com/docs/en/api/errors, read on 2026-11-30. None of them is the item's fault, and counting one would fail the item after three taps for a configuration or billing problem.
- **Billing in a 400** (fixed after the code review, 2026-11-30): the same page says « The API also returns a 400 when usage reaches an organization or workspace spend limit you set », and an exhausted prepaid credit, not documented there, is in practice a `400 invalid_request_error` whose message says the credit balance is too low (**unverified**). Such a 400 would have counted one attempt per tap and failed the item, which Q6 and this decision avoid. The Anthropic client therefore reads the API's message of a `400 invalid_request_error` for this classification only, never logs nor stores it, and sets `RejectedError.Billing` when it contains (case-insensitive) `credit balance`, `spend limit` or `billing`; the pass answers such a refusal `503 analysis-unavailable` without attempt, logged with the class `billing` and its status and type. A message that changes its wording would fall back to one attempt per tap: bounded (three taps), recoverable by « Relancer ».

### D11. Cost: one function with a discount ratio

`cost.go` gets `cost(u Usage, p Prices, ratio float64) float64` with the formula of `BatchCost`. `BatchCost` calls it with `batchDiscount` (0.5); the new `CallCost` calls it with 1. The cache ratios are those checked on 2026-11-07 (apply-batch-results D12, https://platform.claude.com/docs/en/about-claude/pricing): 1.25 for 5-minute writes, 2 for 1-hour writes, 0.1 for reads. At the standard price they apply to the standard input price. Unit test: the spec example, 0.0286 at standard price for the usage that costs 0.0143 in a batch.

`MonthSpend(ctx, userID, from, to)` keeps its signature and sums both tables, each filtered by `user_id` and `created_at` in `[from, to)`. The nightly guard and the immediate guard call this one function. `GET /api/stats` (E4-11) will too.

`RecordAnalysisCall(ctx, userID, NewAnalysisCall)` inserts the row in its own transaction, before the item is written, under `writeTimeout`. An item whose write then fails, or a deleted item, still has its cost. When the insert itself fails, the error is logged at error level with `cost_not_recorded`, and the outcome is still applied: the database is failing, and losing a few cents is Q7's accepted bound.

### D12. Order of an immediate analysis

1. `ItemForAnalysis` → `404`; private → `409 private-item`; `queued` → `not-ready`; `submitted` → `already-submitted`. Nothing locked yet, so a private item never waits for nor takes the mutex.
2. No `Analyzer` (no API key) or a closed pass → `503`.
3. `TryLock` → `409 analysis-busy`.
4. Under the mutex, step 1 again on a fresh read (the item may have changed while the mutex was taken).
5. Guard: `MonthSpend` of the Paris month (`monthBounds`) `>= BudgetUSD` → `409 budget-exceeded`, logged `budget_reached`. Read under the mutex, so no other call or batch can pass it at the same time. A batch without recorded cost does not block (below).
6. Build (D4). Image copy happens here.
7. **Last check before the send**: `ItemForAnalysis` again. Deleted → `404`, private → `409 private-item`, other status → its refusal, nothing sent. Test hook `beforeSend` between steps 6 and 7. The window left is the upload itself, as for a batch (`pass.go:420-431`).
8. `Message` with the detached, bounded context; `sentAt` = pass clock before the call.
9. No usable answer → `503`, logged with its class (`no_answer`, `server_error`, `rejected` with status and type, `unreadable`, `stopped`).
10. A message → `RecordAnalysisCall` (D11), then the outcome (D3).
11. `store.Item` → `200`, or `404` when deleted.

The immediate guard skips the « batch without recorded cost » check on purpose. A batch in progress has no known cost for minutes to hours after 02:00, and blocking would make « Analyser maintenant » unusable most mornings. The overshoot is bounded by the cost of one batch plus one call (spec « A batch in progress does not block an immediate analysis »).

### D13. Tests

- Pass tests run the real `Pass` over a real temporary SQLite with every migration, the fake `Analyzer` and a fake clock (`docs/dev/testing.md` « Base de test », « Dépendances externes »). HTTP tests go through `httpapi.NewServer` with the real store and a pass over the fake. Client tests use an `httptest.Server`. No test reaches the network.
- The fake records every body it receives. The privacy scenarios assert that no recorded byte contains a private item's id, title, note or content, and that the call counter stays at zero.
- `storetest` gains helpers for states no store function writes yet: reading position and read status, pin, annotations (`SetReading`, `SetPinned`, `SetAnnotations`, documented « until E4/E5 writes it », in a new file `storetest/reading_state.go`), and an `analysis_calls` row at a given date with its read-only reader (`InsertAnalysisCall`, `AnalysisCalls`, in `storetest/analysis_calls.go`, apart from the reading state). No capture-note helper: `store.CaptureItem` already writes a link's capture note (`NewItem.UserNote`), and `docs/dev/testing.md` « Base de test » asks for the store's functions where they exist. If E4 merged its own helpers first, ours are dropped at rebase and E4's used.
- Each scenario is one sub-test named after its title (`docs/dev/testing.md` « Nommage »).

## How the guarantees hold on the paths touched

- **RG-12, private items**: four checks, none trusted from the previous one. The read before the mutex, the read under it, `Requests.Add` (fail closed), and the read just before the send, after the image copy. `retry` refuses a private item, and D6 keeps a private item out of the queue on every put-back. Tests: « Private items at every status are never sent » (immediate), « An item made private while its request is built is not sent », the batch scenarios, and « A reanalysis left out of the send goes back to its fiche ».
- **RG-90, user isolation**: every new statement (`ItemForAnalysis`, `RetryItem`, `lockItem`, `cancelQueuedReanalysis`, `RecordAnalysisCall`, `MonthSpend`) filters by `user_id`, which comes from the authenticated context only. Tests: another user's item (`404`, unchanged) for both routes, another user's spend not counted.
- **RG-81, budget**: checked under the mutex before every direct send, from one function that sums batches and calls. Every answered call is recorded before the item. Tests: the budget scenarios, including « Immediate analyses count in the nightly guard ».

## Prompt and fiche schemas

None changes. The direct call carries the batch request's bytes, `cache_control` included. On a single call, the cache write costs 1.25 times the input price on the cached prefix and is seldom read back (only by another call within 5 minutes). That is at most 0.25 × prefix tokens × 1 $/MTok more, about 0.1 to 0.2 ¢ per call for a prefix of 4 000 to 8 000 tokens. The prefix size is measured in task 4.1 and written here. The minimum cacheable length of Haiku 4.5 is 4 096 tokens (https://platform.claude.com/docs/en/build-with-claude/prompt-caching, read on 2026-11-30); the prefix, about 6 500 tokens (task 4.1), is above it, so the write happens. The proposal's estimate becomes about 2.1 to 2.2 ¢ per usual item. Removing `cache_control` for direct calls was rejected: it changes the request structure documented in `docs/prompt/README.md` « Structure d'une requête », which goes through `prompt-engineer`, for a tenth of a cent.

## Risks / Trade-offs

- [A call billed whose answer never comes is not recorded (Q7)] → bounded by the prepaid credits (ADR-0021 lock 1), one call at a time, no automatic retry (D10). Logged as `no_answer` with the item id, so the loss can be counted from the logs.
- [The immediate guard ignores a batch without cost] → bounded overshoot (D12), written in the spec.
- [`analysis-busy` for up to 10 minutes at night] → accepted by Q5; the detail says it can last (D9).
- [Credit exhaustion reported as `400 invalid_request_error`] → classified as billing by its message, `503` without attempt (D10); the wording is **unverified**, and a change of it is bounded and recoverable.
- [The client gives up before the answer (iOS default request timeout, **unverified**)] → the call goes on and writes (D9); the contract says the route is not idempotent and must not be retried automatically, so that E5 refreshes the item instead of calling again.
- [Shutdown during a call] → the call is abandoned, nothing written, no cost (Q7). A `SIGKILL` before the 10 s grace is the same case.
- [Migration number collides with E4] → renumbered at rebase (D7), checked by `/dod-check`.
- [E4 conflicts] → `api/openapi.yaml` problem catalogue and generated files: regenerate, never merge generated files by hand. `storetest` helpers: D13. `items.go`: E4 moves `Item` reads into a read-only transaction; `SetPrivate` and `RetryItem` keep their own write transactions. `writeAnalysis`'s update of `title` and `search_text` fires E4's FTS triggers. An integration test after both merges checks that a reanalysis is found by its new fiche text (added to E4's or this change's tests, whichever merges second).

## As built (tasks 1 to 3)

- **One constant condition for both targets** (D3): gosec (G202) refuses a statement built by concatenating a non-constant `WHERE`, so `lockItem` and every write of `settle` and `writeAnalysis` use the constant `targetWhere`, whose condition `((? = 1 AND status IN ('extracted', 'analyzed', 'failed')) OR (? = 0 AND status = 'submitted' AND batch_id IS ?))` takes the target as parameters, and the constant fragment `batch_id = CASE WHEN ? = 1 THEN NULL ELSE batch_id END` clears the batch of a direct write. The batch path keeps its behaviour: its `settle` now writes `attempts` and `last_error` from the row locked in the same transaction instead of `attempts + 1`, the same values.
- **`ItemForAnalysis`** returns `store.AnalysisQueueItem`, which gains a `Status` field (always `extracted` from `AnalysisQueue`); both read the same columns through one scan function.
- **Store errors of « Relancer »**: `store.ErrPrivate` and `store.ErrNotRetryable`, next to `store.ErrNotFound`; `internal/analysis` maps them to its own sentinels (group 5).
- **`RecordAnalysisCall`** takes `store.NewAnalysisCall{ItemID, Model, PromptVersion, EnvelopeVersion, Tokens BatchTokens, CostUSD, SentAt}` (the cache writes summed in `Tokens.CacheCreation`, the cost computed by the caller from the split usage) and returns the row's id.
- **Settlement of a cancelled reanalysis** (D6): when `cancelQueuedReanalysis` turns a put-back into `analyzed`, `SettleItem` and `SettleCall` still return `SettledExtracted`, the outcome's settlement (a log class of the pass); the item read back is `analyzed`.

## As built (tasks 4 to 6)

- **`Analyzer.Message`** (D10): the answer is handed over unread through the SDK's raw `**http.Response` destination, as `Results` does, rather than `option.WithResponseInto`; the SDK then reads no body of a `2xx`, and Hippo reads it up to `MaxResultLine` + 1 bytes. A new sentinel `analysis.ErrUnreadableAnswer` marks an answer over the bound, not JSON, or whose `type` is not `message`. A server error status is returned as an `*analysis.ServerError` directly, not wrapped in the « unknown outcome » of a create: a call creates nothing to reconcile. The message is decoded by `messageBody.fill`, shared with `decodeLine`.
- **Fake**: `ScriptMessages(Answer…)` (helpers `Answered`, `Rejected`, `ServerFailure`, fields `NoAnswer`, `Unreadable`; without a script a call gets no answer), `HoldMessages() (started, release)`, `MessageBodies()`, `Messages()`; `Calls()` counts the direct calls too.
- **Pass**: `PassConfig.CallTimeout` (default `DirectCallTimeout`), the test hook `beforeSend` (`WithBeforeSend`), `MaxMessageBody` = 128 000 000 bytes (D4). `applyResult` takes a `resultTarget` (a batch id, or a direct call with its `store.Provenance`); `build` shares `newRequests` with the immediate analysis. `ErrItemGone` while the request is built answers `404`. Log lines: `immediate analysis` and `retry item`, with `outcome` among the result classes (`analyzed`, `invalid`, `cut`, `too_long`, `errored`, `deleted`) and the refusal classes (`not_found`, `private_item`, `not_ready`, `already_submitted`, `no_api_key`, `analysis_busy`, `budget_reached`, `no_answer`, `server_error`, `rejected`, `unreadable`, `stopped`, `copier_unavailable`, `storage_unavailable`, `too_large`, `failed`; `queued`, `not_retryable` for « Relancer »), plus `reason`, `status`, `error_type`, tokens, `cost_usd`, `duration_ms`.
- **HTTP**: `extendDeadlines` takes its duration; `analysisTimeout` (5 min) for `analyzeItem`, on the write **and the read** deadlines. With only the write deadline, the server's 60 s `ReadTimeout` passes during a long call and `net/http` cancels the request's context; the analysis does not depend on it (`context.WithoutCancel`, D9), but the answer would go to a client the server already gave up on. Extending the read deadline too keeps the request alive for the whole call.
- **Shutdown windows** (fixed after the code review): `Abort` may come between the check before `TryLock` and the lock, or while the request is built. `Analyze` checks the lifetime again right after the lock and the work context before the last privacy check, and a read of the item failing on a done context is classed `stopped`: every window answers `503 analysis-unavailable`, never a `500` (tests `TestImmediateStops`, through the test hooks `SetAfterLock` and `WithBeforeSend`).
- **Store failures** (tests on a real SQLite with `RAISE(ABORT)` triggers, `storetest.RefuseAnalysisCalls` and `RefuseItemWrites`): a cost row refused is logged at error level with `cost_not_recorded` and the answer still applied; a valid answer the store cannot write settles `storage_failed` with one attempt, `200`, logged `outcome` `invalid` and `error_type` `store`. Without `Options.Analyses` (no analysis wired: tests of other routes), `analyzeItem` answers `503 analysis-unavailable` and `retryItem` a `500`. The French details are those of `httpapi/analyze.go`.
- **`cmd/hippo`**: `startAnalysis` returns `(pass, stop, err)`; `stop` closes the pass after its goroutines. The HTTP server is built by a new `newServer(addr, handler, pass)`, which sets the timeouts and `RegisterOnShutdown(pass.Abort)`, so that its test (`TestShutdownDuringImmediateAnalysis`) runs the production wiring.
- **Scenario tests adapted**: « A correction made during the call is kept » corrects the category to « À trier » (`user_edited` only), since no store function nor helper files an item in a category by hand yet (E4). « A running analysis is refused before the budget » takes the nightly pass during its reconciliation (`OnList`): with the budget reached, the pass sends no batch, so it cannot be caught during a send. The test server of « An answer that never comes changes nothing » reads the body first: `net/http` sees the client leave only once the body is read.

## Task 4.1: figures re-read on 2026-11-30

The session that implemented groups 4 to 6 had no web access: the figures came from the SDK source in the module cache (`anthropic-sdk-go/v2@v2.15.0`) and from a measure on a test base. The main session then read the Anthropic docs on 2026-11-30 (https://platform.claude.com/docs/en/api/errors, /build-with-claude/prompt-caching, /about-claude/pricing); what they settle is written below.

- **Error types and statuses** (D10): the SDK's `shared.ErrorType` lists `invalid_request_error`, `authentication_error`, `billing_error`, `permission_error`, `not_found_error`, `rate_limit_error`, `timeout_error`, `api_error`, `overloaded_error` (`shared/shared.go:1680-1694`). Its `internal/apierror` documents the spend limits as `402` (`linked_organization_spend_limit_reached`: « has reached a spend limit that it set, or lacks credit for the request ») and `429` (`contract_spend_limit_reached`, `enforced_spend_limit_reached`), and `529` for a transient server error (`apierror.go:782-792`, `1040-1050`, `1106`). None is a `400 invalid_request_error`, so D10's classification stands: they answer `503` without attempt. The errors page, read on 2026-11-30, documents 400, 401, 402 `billing_error`, 403, 404, 409, 413 `request_too_large`, 429 (including `enforced_spend_limit_reached`), 500, 504 `timeout_error` and 529, and a `400 invalid_request_error` when an organization or workspace spend limit is reached: D10 now classifies such a 400 as billing by its message. How an exhausted **prepaid credit** is reported is not documented: **unverified** (in practice a 400 whose message says the credit balance is too low, classified as billing).
- **Request size limit of the Messages API** (`MaxMessageBody`): 128 MB, `413 request_too_large` beyond (errors page, 2026-11-30); the constant is 128 000 000 bytes. Without effect in practice: a request of 120 000 characters and one reduced image is under 2 MB.
- **Prices** (pricing page, 2026-11-30): Haiku 4.5 at 1 and 5 USD per million input and output tokens (the defaults of `config`), the batch at half price, cache writes ×1.25 for 5 minutes and ×2 for 1 hour, cache reads ×0.1: the ratios of D11, unchanged.
- **Cached prefix**: measured on a request built for a seeded user (one link, starting référentiel of 24 categories and 7 types): 22 960 bytes for `tools`, `tool_choice` and `system` (tools 14 332, system 8 590, of which the référentiel 1 664). At about 3.5 bytes per token for this JSON and French text, about 6 500 tokens. The **minimum cacheable length of Haiku 4.5** is 4 096 tokens (prompt-caching page, 2026-11-30): the prefix is cached. Then the extra cost of a single call is 0.25 × 6 500 × 1 $/MTok ≈ 0.16 ¢, within the « 0.1 to 0.2 ¢ » of « Prompt and fiche schemas »: no contradiction with the proposal's cost.

## Migration Plan

- Deploy: the nightly update (RG-99) applies `analysis_calls` at start-up. The table is empty and additive, and nothing existing is rewritten. `MonthSpend` gives the same value as before until the first call.
- Rollback: restore the backup taken before the update (ADR-0039, `docs/runbook-nas.md` § 8). An older binary on the migrated database has no route that writes `analysis_calls`, and its guard ignores the table. goose v3.29.0 accepts a database ahead of the binary's migrations (checked on 2026-11-30, task 2.2, `TestMigrationAnalysisCalls` « an older binary opens a database ahead of its migrations without applying anything »): `UpVersions` finds no missing version below the database's highest one and nothing above the binary's, so `Up` applies nothing and returns no error, and the database stays at its version (the test, after the renumbering: a version-9 base opened with the first 8 files). The older binary therefore starts; the backup restore stays the documented path, as for every migration.
