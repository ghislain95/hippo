# Proposal

## Why

The Settings screen of the app (E5-08) must show the queue, the failures and the AI cost of the month with the budget alert (RG-81, RG-82). `GET /api/stats` is declared in the contract and answers `501` (backlog E4-11): nothing on the server says how many items wait for the night, how many failed, or what the month has cost so far.

## What Changes

Framed with Ghislain on 5 December 2026, together with E4-10 (`markdown-export`): no open question for the statistics, the choices below were shown to him and confirmed.

- **`GET /api/stats`** answers, for the authenticated user, read in one snapshot:
  - `items_by_status`: the number of the user's live items at each processing status (`queued`, `extracted`, `submitted`, `analyzed`, `failed`), private items included; a deleted item counts nowhere;
  - `queue_size`: the items the nightly batch would select, without its 200-item cap: live, `extracted`, not private (RG-12, RG-32). A queued reanalysis counts; a private item waiting at `extracted` does not;
  - `failed_count`: the user's live items in `failed` (RG-35), the same number as `items_by_status.failed`;
  - `month_cost_usd`: the recorded cost of the user's batches and immediate analyses created in the current Paris calendar month, the very sum the budget guards read (RG-80, RG-81, RG-82);
  - `monthly_budget_usd`: the configured budget (`MONTHLY_BUDGET_USD`);
  - `budget_reached`: true when `month_cost_usd` reaches the budget, by the same comparison as the guards (RG-81).
- The route reads only; it sends nothing to the AI and writes nothing.
- Contract: descriptions of `Stats` made precise (private items, deleted items, the month in Paris time), and `format: double` on `month_cost_usd` and `monthly_budget_usd` so that the generated Go types are `float64`, not `float32` (design D5); no member added or removed; `info.version` 0.7.1.

## Capabilities

### New Capabilities
- `statistics`: what `GET /api/stats` counts and how the cost of the month and the budget alert are computed (RG-81, RG-82).

### Modified Capabilities
None.

## Impact

- **Story**: E4-11.
- **Rules**: RG-12, RG-32, RG-35, RG-80, RG-81, RG-82, RG-90. **ADR**: ADR-0004, ADR-0017, ADR-0021, ADR-0022, ADR-0033.
- **Business rules written in `docs/metier.md`**: none.
- **AI cost**: none. No path of this change calls the AI.
- **Private items**: no new path to the AI. They are counted by status, never sent.
- **Persisted data**: none. No migration.
- **API contract**: `getStats` implemented (was `501`); descriptions of `Stats` and `format: double` on its two amounts, `info.version` 0.7.1. The JSON on the wire is unchanged; the generated Go types become `float64`, the generated TypeScript changes in its comments only.
- **Prompt or fiche schemas**: none.
- **Code**: `internal/store` (one read of the counts and the spend), a new domain package `internal/stats`, the Paris month bounds shared with `internal/analysis`, `internal/httpapi` (handler, stub removed), `cmd/hippo` (wiring).
- **App**: none beyond the regenerated client; the screen is E5-08.

User QA: no (no app screen changes).

## Non-goals

- The Settings screen, its budget alert and the « Relancer » button (E5-08). The list of failed items comes from the local copy or `GET /api/items`, not from this route.
- A history of costs by month, a cost per item, or a cost estimate of the next batch.
- Counting the batches waiting for a recorded cost (`HasBatchWithoutCost`): that guard blocks the night, it is not the budget alert of RG-81.
- The isolation sweep of every route (E4-12): this change proves isolation for its own route only.
