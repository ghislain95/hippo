# Proposal

Backlog story: **E7-10**, its last question.

Rules applied: **RG-166**, completed on 2026-12-29 with Ghislain; RG-109 follows it as it is. Rules that hold as they are: RG-12, RG-40, RG-41, RG-108. No ADR applied nor contradicted.

## Why

`metric-measures` shows « 8 oz » of milk as « ≈ 225 g ». An American recipe gives a liquid in fluid ounces, 30 ml each, and nobody weighs milk; in the shopping list, those grams were not added to the « 50 cl » of another recipe.

## What Changes

- « oz » and « once » of a common liquid (milk, stock, wine, spirits) are in millilitres: « 8 oz » of milk is « ≈ 240 ml », in the fiche, the steps, « Pas à pas » and the shopping list.
- Any other name stays in grams, « lait concentré » and « crème fraîche » included, which are sold by weight.

## Impact

- **AI cost**: none. **Private items**: none sent anywhere (RG-12). **Persisted data, API contract, prompt and fiche schemas**: none.

**User QA: yes**, by daily use.

## Capabilities

### Modified Capabilities

- `metric-measures`: the ounce of a liquid.

## Decisions

**2026-12-29, Ghislain**: Q1 A, in millilitres, for milk, stock, wine and spirits. Read the same way and told to Ghislain: juice, water, oil, vinegar, soy sauce, black coffee and syrups are liquids too; what is sold by weight stays in grams.

## Open questions

None.
