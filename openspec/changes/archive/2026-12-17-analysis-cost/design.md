# Design

## Context

Read on `main` at `e94925a`:

- **Direct calls** (immediate analysis, answer asked again, second pass) each record one row of `analysis_calls`, through one function, `Pass.recordCall` (`internal/analysis/immediate.go`), in a write of its own before the item's.
- **A night** records one cost, on its batch, when it is closed. But the usage of each line is known when the line is applied (`applyResults`, `internal/analysis/results.go`), and the price formula is linear in the tokens: the costs of the lines add up to the cost of the batch.
- **The month** is one SQL text, `monthSpend` (`internal/store/batches.go`): batches + `analysis_calls` + `edition_calls`.
- **The copy of the app** keeps each `Item` whole, as the server answered it (`writeItemRow`, `app/src/features/offline/apply.ts`), and receives it again only when its `change_seq` moves. `conventions-backend.md` already says that every write that changes what an `Item` answers moves it.

## Goals / Non-Goals

**Goals:** a figure that is right to a millionth of a dollar for each answer, never counts an answer twice, and can never disturb the budget.

**Non-Goals:** those of the proposal.

## Vocabulary

- **Cost of the analysis** (« Coût de l'analyse », `items.analysis_cost_micro_usd`): what an item has cost since RG-105. Added to the glossary. Not to be confused with « Coût d'un batch » nor « Dépense du mois ».

## The rule, as it goes into `docs/metier.md`

> **RG-105** — **Coût de l'analyse d'un élément.** La fiche se termine par ce que son élément a coûté : « Coût de l'analyse : 0,0014 $ ». Ce coût additionne tout ce qui a été facturé pour lui : sa part du batch de chaque nuit, les analyses immédiates, les réponses redemandées (RG-35), les secondes passes (RG-39) et les réanalyses (RG-63), même quand la réponse a été rejetée, coupée ou laissée de côté. Il commence avec cette règle : les dépenses d'avant n'y entrent pas, et une fiche plus ancienne n'affiche rien tant qu'elle n'est pas analysée de nouveau. Un élément en échec l'affiche aussi ; un élément qui n'a rien coûté n'affiche rien. Une réponse que Hippo n'a pas pu lire n'est pas comptée. Ce coût ne change ni le coût du mois ni le budget (RG-80 à RG-82), qui comptent déjà ces dépenses et les gardent quand l'élément est supprimé (RG-79). Il n'est ni exporté (RG-91) ni cherché (RG-95). *(Ajoutée le 17 décembre 2026 avec Ghislain.)*

## What is touched

- **Contract** `api/openapi.yaml`: `Item` gains `analysis_cost_micro_usd`, required and nullable. Seen in every answer that is an `Item` and in the sync. No operation, no problem type. `ItemSummary` unchanged.
- **Migration**: yes, one new file (D5). No existing file changes.
- **Backend**: `internal/store` (`batches.go`, `results.go`, `items.go`, `review.go`, `delete.go`), `internal/analysis` (`results.go`, `immediate.go`), `internal/httpapi` (`items.go`).
- **App**: `features/fiche` (`FicheScreen.tsx`, `texts.ts`), the item builder of the offline fixtures.
- **Prompt, envelope, fiche schemas**: none.

**Guarantees on these paths.** `user_id`: the column is written and read by statements that filter by it, and a scenario checks it. Private items: requests are built from `AnalysisQueueItem` and `CompletionItem`, which do not get the column; the existing tests of RG-12 stand. Budget: `monthSpend` is not touched and never reads `items`. Logs: nothing new but one error class (D3).

## Decisions

### D1 — A running total on the item, in whole millionths of a dollar

```sql
ALTER TABLE items ADD COLUMN analysis_cost_micro_usd INTEGER CHECK (analysis_cost_micro_usd > 0); -- RG-105; NULL: nothing counted
```

NULL means that nothing was counted, so a cost of zero (a request in error or expired) leaves it NULL. The store receives dollars, as today, and converts each cost once, to the nearest millionth, in one function. Whole numbers add up without drift, and the JSON never shows `0.0021000000000000003`.

The rounding is at most half a millionth per answer; the smallest usual analysis costs about 900. The figure is for reading: the budget goes on comparing the unrounded costs.

*Rejected:*

| Alternative | Why not |
| --- | --- |
| Sum at each read: `analysis_calls`, and a new table with one row per line of a batch | A join in the five reads of an item, a cut-off date to leave out the past calls, rows to purge, and still a `change_seq` to move at each cost. It would give a breakdown nobody asked for |
| The cost of the batch divided by its items | Not what each one cost: a long article costs five times a note |
| A `REAL` in dollars, as `month_cost_usd` | It fits a sum compared to a budget. Here it brings binary noise to the API, to the tests and to the last digit shown |

### D2 — A line of a night: in the transaction that settles it

`SettleItem` and `WriteAnalysis` receive the cost of the line (`BatchCost` of its own usage) and raise the total in their transaction, by one more statement that draws no sequence of its own, since the row has just been written with a new one:

```go
func (s *Store) SettleItem(ctx context.Context, userID, batchID, itemID string, outcome Outcome, costUSD float64) (Settlement, error)
func (s *Store) WriteAnalysis(ctx context.Context, userID, batchID, itemID string, costUSD float64, a Analysis) (AnalysisWrite, error)
```

They already write only while the item is `submitted` in that batch. That guard is what makes each line count once, and it answers most cases:

| Case | Figure of the item |
| --- | --- |
| Valid, rejected, cut, or of another envelope version | The line is billed: added |
| In error, expired, cancelled | Not billed: unchanged |
| Read cut, then read again from the start | The lines already applied are skipped: added once |
| Valid, but the store refuses to write it | Its write is rolled back with its cost, then the item is settled as `storage_failed` with the cost: added once |
| Item deleted meanwhile | Nothing is written |
| Item made private after the batch left | Its line is applied, as today: added |
| Results lost, or a line that cannot be read | What it cost is unknown: nothing added. Lines applied before the loss stay counted |

Each item pays for its own line, so the one whose line writes the shared cache pays a little more than its neighbours. That is what was billed.

### D3 — A direct call: with its row of `analysis_calls`

`RecordAnalysisCall` is the one writer. In one transaction it inserts the row, then, if the item is live, raises its total with a new `updated_at` and `change_seq`. `SettleCall`, `WriteCallAnalysis` and `CompleteFiche` do not know the cost: an answer rejected, cut or dropped is counted without any of them.

**A refusal of the item alone takes nothing from the month.** Today a call is counted in the month even when the item refuses every write (RG-81), and a test proves it. So the item's part runs under a savepoint: if it is refused, it alone is undone, the row is committed, and the call is recorded. The error is returned as `ErrItemCostNotAdded`, beside the id of the row, and logged by the class `item_cost_not_added`. It does not stop the next calls, as `cost_not_recorded` does. The savepoint does not cover a transaction that falls as a whole (deadline during the item's write, full disk, I/O error): the row is lost with the item's part, the error is `cost_not_recorded` and the direct calls stop, as before. In both cases the figure is too low by one call, never too high.

A deleted item gets nothing, its tombstone and its sequence unchanged; the month keeps the call.

*Rejected:* adding the cost where the outcome is written (a dropped second pass writes none, and five functions would share the job); two separate transactions (a stop between them would lose the item's part).

**Two at once.** One analysis runs at a time (the mutex of `Pass`). The total is raised by SQL (`COALESCE(…, 0) + ?`) in a `BEGIN IMMEDIATE` transaction, never by a value read before.

### D4 — A cost alone moves the revision of its item

Yes: `updated_at` and `change_seq` move, as for every write of an item. Otherwise the app would show an old figure, for good if the item never changes again. It happens in one case: **a second pass whose answer is dropped**. Everywhere else the item is written again just after.

Three consequences, accepted:

- A direct call moves the sequence of its item twice. The sync answers each item once, in its last state.
- A sync between the two may show the new cost with the old fiche for a moment.
- The current spec says that a dropped second answer keeps the `change_seq` of the first write. That scenario is changed, and the test shared by the ten dropped answers now compares the fiche, the dates of analysis and the counters, with a sequence that has grown.

`analyzed_at` does not move: the item does not come back to the review, and the reading position stays.

### D5 — The migration, its number, and what « since » means

The file adds the column of D1. It writes no row and advances no sequence: every existing item answers `null`, which shows the same as the member being absent from the copy. So no item is synced again, and the copy of the app keeps its schema version.

**One rule: what counts is what is recorded after the update.** There is no date to compare and no marker to store: the column starts at NULL.

- The direct calls already in `analysis_calls` are not added, not even for an item entirely analysed that way: the cost of its nights is unknown, and a sum of what happens to be known would look whole and be wrong.
- A batch sent before the update and read after it counts: its lines are recorded then.
- The line appears with the first answer billed, even a rejected one: the older fiche is still there and the figure is what was spent since.

**Number.** No remote branch is above `00020`, but the local branch `feat/news-today` holds `00021_edition_read.sql`. The file is therefore `00022_item_analysis_cost.sql`. goose refuses to start when a migration lower than the version of the database appears later (`internal/gooseutil/resolve.go:62`, goose v3.29.0 of `backend/go.mod`; `store.migrationProvider` does not allow it): 22 deployed without 21 would stop the NAS at the next update. So, just before merging:

- `feat/news-today` is merged: nothing to do.
- It is not: this file becomes `00021`, and `news-today` takes the next number.

Agreed with the session of `news-today` on 2026-12-17: it merges first. Until then, the test « the migrations are numbered without a gap » stays red on this branch, and no pull request is opened. Never a deferred merge while another open branch carries a migration. The contract version follows the same order: the next minor after the one of `main`.

A restored backup brings back its own figures (RG-98); one from before the update is migrated at start.

### D6 — The contract: one whole number, nullable

```yaml
analysis_cost_micro_usd:
  type: [integer, "null"]
  format: int64
  minimum: 1
  description: What the analyses of this item have cost since it is counted (RG-105), in millionths of a US dollar - nightly batches, immediate analyses, answers asked again, second passes; null when nothing was counted.
```

The unit is in the name, as in `month_cost_usd`. It stays a whole number of dollars' millionths whatever the provider, so a price per minute fits (E7-04).

| Pair | What happens |
| --- | --- |
| Older app, newer server | The member is ignored, and kept in the copy with the rest of the `Item`: the new build shows it without a new sync |
| Newer app, older server, or an item synced before | The member is absent: no line. The app reads absent as null |

`ItemSummary` does not get it: no list shows it. The statistics do not change.

### D7 — The line in the app

The last element of the fiche, under « Ouvrir l'original »: `ThemedText`, `size="caption"`, `color="textMuted"`, centred by the style `FicheScreen` already has. No new component, no new style, nothing to press.

- **Words**: « Coût de l'analyse : 0,0014 $ », no-break spaces before the colon and `$`, so that neither starts a line at the largest text size.
- **Digits**: always four decimals, so that two fiches compare at a glance (a night costs 0.0009 to 0.0043 $ per item, `docs/spec-v1.md`, « Coûts et garde-fous »). A cost under one ten-thousandth shows « 0,0001 $ », never zero. The function is in `features/fiche/texts.ts`; `formatUsd` of Réglages keeps its cents.
- **When**: whenever there is a figure, with or without a fiche. An item that failed three times has cost three answers, and hiding it would hide the money best worth knowing. No figure: no line, no dash, no zero.
- **VoiceOver**: one element, the same words with a plain space before `$`, as the cost of Réglages.
- **Offline**: from the copy, like the rest of the fiche.
- **Reading**: the line is under the template, the only part the position is measured on (RG-75): nothing moves.

*Rejected:* the header (what the item is, not what it cost); the menu (a figure is no action); cents of a dollar (a second unit beside the one of Réglages).

### D8 — What stays as it is

- **Export**: RG-91 lists the front matter exactly. Nothing is added; its test exports an item that has a cost.
- **Search**: the triggers of the index name their columns (`00008_reading.sql`), and the cost is not one: no row is indexed again.
- **Deletion**: `DeleteItem` clears the column with the others. The month keeps what was spent. The same link shared again is a new item, without figure.
- **Editions**: their calls belong to no item and never count in one.

## Risks / Trade-offs

| Risk | Answer |
| --- | --- |
| The figure and the month drift apart | Two separate uses. The month is never computed from the items; a test compares the month before and after on the same answers |
| A figure too low | Results lost, unreadable line, cost refused by the item: the money is unknown or logged. Never too high |
| An older fiche analysed again shows only its new cost | Decided by Ghislain; RG-105 says it |
| Two migrations in flight | D5, checked again just before merging |
