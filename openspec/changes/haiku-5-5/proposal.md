# Proposal

Backlog story: none of its own; decided with Ghislain on 2026-12-15 while framing the Instagram reels (V1.5). It uses E3-09 (`prompt-eval`).

Rules: RG-30, RG-33, RG-36, RG-64, RG-80, RG-81 · ADRs: ADR-0005 and ADR-0021 (amended by a new **ADR-0042**), ADR-0040.

## Why

The reels and the morning news do not fit the 5 $ budget with Claude Haiku 4.5: 300 full reels a month would cost about 9.7 $ alone. Claude Haiku 5.5, released on 2026-10-07, costs ten times less per token. Haiku 4.5 may also be retired at any time since 2026-10-15.

## What Changes

- **Decision taken with Ghislain (2026-12-15)**: Haiku 5.5 for every analysis, nightly and immediate.
- The default model becomes `claude-haiku-5-5`, its default prices 0.10 and 0.50 $ per million input and output tokens, in the backend and the example environment file; both compose files default the model only.
- Another model without its two prices stops the start-up, so that the budget never counts with the prices of another model (RG-81).
- The output caps go from 4000 and 8000 to 6000 and 12000 tokens: Haiku 5.5 counts about 30% more tokens for the same text, so the same fiche would otherwise be cut sooner (RG-36).
- The NAS runbook gets the procedure to change the model: the NAS environment file holds the old model and prices, which the automatic update never touches.
- **Gate**: the change merges only after a paid run of the eval set on both models without a blocking failure on Haiku 5.5 (golden rule 5). Ghislain agreed to that run when choosing this option, for less than 1 $.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `item-analysis`: default model and prices, refusal of another model without prices, output caps.

## Non-goals

- Changing the prompt or a fiche schema (next changes).
- A thinking budget: a forced tool call answers without thinking.
- Counting the higher price of prompts over 100,000 tokens (design D3).
- Reanalysing existing items.

## Impact

- **AI cost**: expected 0.30 to 0.70 $ a month at 20 items a day, instead of 2 to 4 $. The gate run: at most `MAX_USD`.
- **Private items**: unchanged, never sent (RG-12).
- **Persisted data, API contract, prompt, fiche schemas**: none.
- **User QA: no** for the merge; Ghislain follows a short procedure of the runbook afterwards to switch the NAS.
