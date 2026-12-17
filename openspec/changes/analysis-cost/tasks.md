# Tasks

Tests first: each scenario's test is written, seen failing, then made to pass, and bears its name. D1 to D8 are the decisions of `design.md`. Each group ends with `make check` green.

## 1. Rule and contract

- [ ] 1.1 `docs/metier.md` (RG-105, worded as in `design.md`, after RG-82), `docs/glossary.md` (« Coût de l'analyse », under « Coûts et exploitation »), E7-03 in `docs/backlog.md` (the two halves and their changes).
- [ ] 1.2 `api/openapi.yaml` (D6): `analysis_cost_micro_usd` on `Item`, required and nullable; version: the next minor after the one of `main`. `make generate`, `make lint-api`, `make check-generated`.
- [ ] 1.3 The least that keeps both sides compiling: `internal/httpapi/items.go` answers null; `anItem` and the other complete items of the app's tests carry the member.

## 2. Backend: counting

- [ ] 2.1 `00022_item_analysis_cost.sql` (D5), `latestVersion`, `Item.AnalysisCostMicroUSD` in `itemColumns`, `reviewColumns` and `scanItem`, cleared by `DeleteItem`, answered by `internal/httpapi/items.go`. Scenarios: « Past analyses give no figure » (`item-analysis`), « The detail carries the cost », « An item without cost answers null » (`item-reading`).
- [ ] 2.2 The conversion and the statement that raises the total (D1), with unit tests: 0.0143 is 14 300, a cost of 0 leaves NULL, two costs add up.
- [ ] 2.3 A line of a night (D2): `SettleItem` and `WriteAnalysis` with the cost, their callers. Scenarios: « Each line of a night adds its own cost », « A request that is not billed adds nothing », « A line applied before a cut read counts once », « An answer the store refuses counts once », « Lost results add nothing », « An item made private after its batch left counts its line », « A batch sent before the update counts when it is read ».
- [ ] 2.4 A direct call (D3): `RecordAnalysisCall` in one transaction, the savepoint, `ErrItemCostNotAdded` and its log class. Scenarios: « An immediate analysis adds its cost », « A cut answer adds its cost », « Everything spent on an item adds up », « An item deleted during the call gets no cost », « An analysis refused because another runs adds nothing », « An older item counts from its next analysis », « A cost the item refuses still counts in the month », « The month counts each cost once », « Another user's item gets no cost ».
- [ ] 2.5 A dropped second pass (D4). The changed scenario « A second answer that adds no missing fact is dropped », and the assertion shared by the ten dropped answers of `second_pass_test.go`.
- [ ] 2.6 Docs: `docs/spec-v1.md` (column of `items`, « Tokens et coût », « Coût » of the immediate analysis, log class), `docs/dev/conventions-backend.md` (the two writers of the total, the month first). `make check-docs`.

## 3. Backend: sync and export

- [ ] 3.1 Scenarios of `offline-sync`: « A dropped second pass brings its item again », « The update brings no item again ».
- [ ] 3.2 The export (D8): the item of the test « An analysed link has every field » has a cost, and the expected file does not change.
- [ ] 3.3 Docs: `docs/spec-v1.md` (content of an `Item`). `make check-docs`.

## 4. App: the line

Needs group 1 only.

- [ ] 4.1 The text of the cost in `features/fiche/texts.ts` (D7). Scenario of `item-fiche`: « The cost has four decimals and is never zero ».
- [ ] 4.2 The line in `FicheScreen`. Scenarios: « The cost closes the fiche », « An item without cost shows no line », « An item in failure shows what it cost », « VoiceOver reads the cost in one piece », « The cost is shown offline ».
- [ ] 4.3 Docs: `docs/spec-v1.md` (the fiche screen). `make check-docs`.

## 5. Integration checks

- [ ] 5.1 `make check` is green.
- [ ] 5.2 On the simulator (iPhone 18 Pro), against a local backend and fictitious data: the line at the end of a link, of a note and of an item in failure, in light and dark, at the largest text size; no line on an older item.
- [ ] 5.3 `code-reviewer` and `/web-design-guidelines` on the uncommitted diff, findings settled, then `/opsx:verify`.
- [ ] 5.4 Just before merging: `main` merged into the branch, the number of the migration and the contract version settled as D5 says, against `main`, the remote branches and the local ones; the CI green again.
- [ ] 5.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)
