# Design

## Context

`GET /api/stats` is declared in the contract since E0 (schema `Stats`) and answers `501` from the stub of `internal/httpapi/stubs.go`. Everything it reports already exists in the database: the processing status of each item (`items.status`, `is_private`, `deleted_at`), the queue selected by the nightly pass (`store.AnalysisQueue`: `extracted`, not private, not deleted), and the spend of the month (`store.MonthSpend`, batches plus immediate analyses, read by both budget guards between the bounds of the Paris month computed by `analysis.monthBounds`).

Not a structuring change (no new contract member, no migration, no new mechanism): no adversarial pass.

## Goals / Non-Goals

**Goals**: answer the five members of `Stats` from one snapshot, with the very definitions the nightly pass and the budget guards use, so that the Settings screen never disagrees with what the night does.

**Non-Goals**: see the proposal (screen, history, isolation sweep).

## Decisions

### D1. A small domain package `internal/stats`

`stats.Service` holds the rules of the route: the month of now in Paris, and the budget comparison. `httpapi` decodes nothing, calls `Service.Read(ctx, userID)` and maps the result. The package knows neither HTTP, nor the image files, nor the AI: depguard rule `stats-knows-no-http` (deny `net/http`, `internal/httpapi`, `internal/assetfs`, `internal/analysis`), as for `internal/review`. It declares the one-method store interface it needs.

*Alternative*: compute in `library` (reads for the API). Rejected: the budget is an analysis rule, not a library read, and `library` has no clock nor budget.

### D2. One definition of the month: `schedule.MonthBounds`

`analysis.monthBounds` moves to `internal/schedule` (the package of wall-clock times of a location) as `MonthBounds(now, loc)`, unchanged; `analysis` (nightly guard, immediate guard) and `stats` call it. The cost shown and the cost guarded are then read between the same bounds (RG-81, RG-82). Its existing tests move with it.

### D3. One read-only snapshot in the store

`store.Stats(ctx, userID, from, to)` opens a `BeginTx(ReadOnly)` (conventions: reads in one WAL snapshot) and runs:

1. `SELECT status, COUNT(*), COALESCE(SUM(<analysisQueueWhere>), 0) FROM items WHERE user_id = ? AND deleted_at IS NULL GROUP BY status`: the count of each status, and the queue as the sum of the queue condition read as a boolean (`extracted`, `is_private = 0`, not deleted). The queue condition is the selection of `AnalysisQueue`; both read the shared constant `analysisQueueWhere`, written once in the SQL text of each, so that they cannot drift.
2. The spend query of `MonthSpend`, moved to a helper over a `querier` (the `*sql.DB` or the `*sql.Tx`), so that `MonthSpend` and `Stats` share one SQL text.

It answers `store.Stats{ByStatus map[string]int, Queue int, MonthSpend float64}`, every status of the `CHECK` present (zero when absent). Both filter by `user_id` (RG-90). An index is not needed: one user, a few thousand items; the `GROUP BY` reads the `user_id` index already there.

### D4. The budget comparison

`budget_reached = spent >= budget`, the comparison of the nightly guard (`pass.go`) and of the immediate guard. `stats` cannot import `analysis` (D1), so the one-line comparison is written in `stats.Read` with a comment naming both guards; the scenario « The budget reached is flagged » and « A budget of zero is reached at once » pin it. A budget of 0 is reached at once, which is what the guards do.

### D5. Contract

No member changes. Descriptions made precise in `Stats`: `items_by_status` counts live items, private ones included; `queue_size` excludes private items and is not capped; `failed_count` equals `items_by_status.failed`; `month_cost_usd` is the month in Paris time, batches by their send date and immediate analyses. `month_cost_usd` and `monthly_budget_usd` gain `format: double`, as `read_progress` has: without it oapi-codegen generates `float32`, which could answer a spend just under the budget rounded up to it next to `budget_reached: false`; the JSON number and the TypeScript type (`number`) do not change. `info.version` 0.7.1 (descriptions and format only). The two app sessions are told; the generated TypeScript changes in its comments only.

### D6. Wiring

`cmd/hippo` builds `stats.NewService(st, stats.Config{Now: time.Now, Location: paris, BudgetUSD: cfg.MonthlyBudgetUSD})` and passes it as `httpapi.Options.Stats`; the stub `GetStats` is removed. Tests build the service with a fixed clock.

## Risks / Trade-offs

- **A cost not yet recorded** (batch in progress): it is not in `month_cost_usd` until the batch ends (RG-80). The night is then blocked by `HasBatchWithoutCost`, which this route does not report (non-goal). Accepted: the alert of RG-81 is about the recorded spend.
- **Float sum**: `month_cost_usd` is the float the guards compare, unrounded; the app rounds for display.
