# Proposal

Backlog story: **E7-10** (new, epic E7), « Les mesures américaines en grammes ».

Rules applied: **RG-166** (new, 2026-12-29 with Ghislain); RG-108 and RG-109 follow it, RG-150 as it is. Rules that hold as they are: RG-12, RG-40, RG-41, RG-44, RG-91, RG-102, RG-164. ADRs applied, none contradicted, none new: ADR-0018, ADR-0026.

## Why

Since `french-fiches` a recipe from an English page is in French, with the measures of its source: « 2 tasses de farine, 350 °F » (RG-40). Ghislain cooks with a scale and an oven in °C, and buys in grams. The AI is not asked to convert: it is less exact than a multiplication, and the app no longer recomputed the portions nor added up the shopping list.

## What Changes

- The fiche of a recipe shows, at the right of an ingredient given in cups, ounces or pounds, its metric equivalent: « ≈ 240 g ». The measure of the source stays, first.
- A step shows it in parentheses: « 350 °F (≈ 175 °C) », « 4 oz (≈ 115 g) de beurre », « 9 pouces (≈ 23 cm) ». « Pas à pas » does the same.
- The shopping list shows the metric amount first, and the measure of the recipe in its detail. Two cups and 250 g of flour make one row.
- A cup is converted to grams for a short list of common ingredients, whose weight the app holds, and to millilitres for anything else.
- Spoons, « livre » and what is counted are not converted.

## Impact

- **AI cost**: none. Nothing is asked to the AI.
- **Private items**: none sent anywhere (RG-12): the equivalent is computed on the phone.
- **Persisted data**: none. The fiche, the list and the export keep the text of the source.
- **API contract**: none.
- **Prompt and fiche schemas**: none.

**User QA: yes**, by daily use.

## Capabilities

### New Capabilities

- `metric-measures`: what is converted, how it is rounded, and where the fiche and « Pas à pas » show it.

### Modified Capabilities

- `shopping-list-screen`: a row is in the metric amount, and lines that only differed by their measure add up.

## Non-goals

- Converting to American measures.
- Converting what is written elsewhere than in the quantity of an ingredient or in a step: a note, a tip, the servings, the weight of a tin (« 1 boîte de 14 oz »).
- A setting to turn it off.
- Asking or changing the prompt.

## Decisions

**2026-12-29, Ghislain**, on a mock-up:

- a cup in grams for common ingredients, in millilitres otherwise;
- Q1 A: the equivalent at the right, in a column; under the name with an accessibility text size;
- Q2 A: the shopping list in grams first.

Told to Ghislain the same day, no objection: the rounding of the app (8 oz are « ≈ 225 g »), always « ≈ », no conversion of a spoon nor of « livre ».

## Open questions

None.
