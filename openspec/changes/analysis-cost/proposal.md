# Proposal

Backlog story: **E7-03** (« Légende d'un reel et coût d'une analyse »), its second half. The caption stays in `reel-caption`, from which this change was split on 2026-12-17.

Rules: RG-12, RG-33, RG-35, RG-36, RG-39, RG-63, RG-79, RG-80, RG-81, RG-82, RG-90, RG-91, RG-95, RG-97, **RG-105 (new: the cost of an item)** · ADRs: ADR-0017, ADR-0018, ADR-0021, ADR-0022, ADR-0032, ADR-0035.

## Why

Ghislain wants to see what each fiche has cost. Today only the total of the month is visible. The cost of a night is on its batch, never on its items, and nothing about the cost of an item is in the API.

## What Changes

- **Decisions taken with Ghislain (2026-12-17)**:
  1. The fiche shows « Coût de l'analyse ».
  2. The figure counts everything spent on the item since this change: its share of each night's batch, immediate analyses, answers asked again (RG-35), second passes (RG-39), reanalyses (RG-63).
  3. An older fiche shows no line until it is analysed again.
- **RG-105 (new)** writes these decisions down.
- **Each item keeps a running total**, in whole millionths of a dollar, raised by each billed answer when that answer is recorded. Nothing before the update is counted, even where a cost is known.
- **Contract**: one nullable member on `Item`, `analysis_cost_micro_usd`.
- **The app** ends the fiche with one quiet line, « Coût de l'analyse : 0,0014 $ ». Nothing is shown when there is no figure.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `item-analysis`: each billed answer raises the cost of its item, once; a dropped second pass now changes the item, by its cost.
- `item-reading`: the detail of an item carries its cost.
- `offline-sync`: a cost alone brings its item again.
- `item-fiche`: the cost line.

`offline-cache`, `statistics`, `markdown-export` and the search keep their requirements as they are (design D6, D8).

## Non-goals

- The costs of before the update, whole or estimated.
- A breakdown by step, a history, a cost in the lists, by type or by month, in the export or the search.
- Any change to the month's total, the budget guards or Réglages.
- The transcription of a voice (E7-04): its cost will be added to the same figure by its own change. Nothing is built for it here.

## Impact

- **AI cost**: none. No call added, no paid run.
- **Private items**: no new path to the AI (RG-12). The cost of an item is not among what a request reads. An item made private keeps its figure.
- **Persisted data**: one migration, one nullable column on `items`. No row is rewritten.
- **API contract**: one member added to `Item`, nothing else. An older app ignores it.
- **Prompt, fiche schemas**: none.
- **Dependencies**: none.
- **Rollout**: the NAS counts from the night of its update. The app has to be installed again to show the line; what was synced meanwhile by the older build already holds the figure.
- **Parallel work**: `feat/news-today`, not pushed yet, holds migration `00021` and contract version 0.12.0. The order of the merges matters (design D5).
- **Docs**: `metier.md`, `glossary.md`, `spec-v1.md`, `backlog.md`, `conventions-backend.md`.

User QA: no checklist (daily use, agreed on 2026-12-08), although the line is visible in the app; the simulator check is done by the agent.
