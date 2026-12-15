# Design

## Context

The model and its prices are configuration (ADR-0005). Facts on Haiku 5.5 were read on 2026-12-15 in the pricing page and the migration guide of Anthropic (links in ADR-0042).

## Decisions

### D1 — Defaults in one place, the compose files alongside
`config.DefaultAnalysisModel` and its prices change; `cmd/evalprompt` follows them, and a test ties its price table to them. The example environment file repeats the three values; the compose files repeat the model only.
The NAS environment file was copied from the example, so it sets the three old values: model and prices stay consistent there until Ghislain changes them together. No code guesses a price from a model name. The default prices are those of the default model only: with another model, a missing price stops the start-up. Otherwise an environment that names Haiku 4.5 and no price would be counted ten times too low, and the budget would let 50 $ through (RG-81). The compose files therefore pass an absent price as empty instead of hiding it behind a default.

### D2 — Output caps 6000 and 12000
4000 × 1.3 = 5200, rounded up. Only the tokens written are billed, so the cap itself costs nothing. The retried cap stays the double of the first one (RG-36). An immediate analysis waits 3 minutes at most: a full answer at 12000 tokens needs about 67 tokens a second. The gate run gives the real durations; the conclusion is written here before the merge.

### D3 — Long prompts stay under-counted, and it is written down
Over 100,000 input tokens the price is five times higher. The content is cut at 120,000 characters (RG-24), about 45,000 tokens of French. Only very dense text can pass the threshold, for an error under 0.10 $ per item. Counting it would need the price per request in the batch sums; the prepaid credit stays the hard limit (ADR-0021).

### D4 — The request does not change
Haiku 5.5 accepts a forced `tool_choice` and then answers without a thinking block; the request sends no sampling parameter, no prefill and no thinking budget, which it refuses. A `refusal` stop reason is already an invalid answer that counts one attempt (RG-35).

## user_id, private items, budget
No path changes.

## Prompt and schemas
None changes. The eval set plays both models on the 12 fictional cases.

## Migration, contract
None.

## Risks
- A fiche of lower quality than before: the gate run, then daily use; going back is the same runbook procedure with the old values.
- A batch in flight during the switch is priced with the new prices: once, a few cents.
