# Proposal

Backlog story: E7-05 (« Portions et liste de courses »), first half. The shopping list is the next change, `shopping-list` (RG-109).

Rules: RG-40, RG-41, RG-42, RG-43, RG-44, RG-97, **RG-108 (new)** · ADRs: ADR-0007, ADR-0011, ADR-0018 (none is challenged).

## Why

A recipe is written for one number of people and cooked for another. Today the reader does the arithmetic by hand, ingredient by ingredient. Ghislain used it in another app, whose known flaw is that the quantities cited in the steps do not follow.

## What Changes

- **Portions (RG-108)**: « − » and « + » in the fiche of a recipe, and on the first page of « Pas à pas », change its portions; its quantities follow at once, without AI.
- **Unknown portions** (absent, or « 4 à 6 personnes »): the same control multiplies the quantities (× ½, × 2, × 3, × 4).
- **Never a guess**: a quantity the app does not read with certainty keeps its text, and the fiche says so.
- **The steps follow too**: a quantity followed by the name of an ingredient is recalculated and highlighted; times, temperatures and sizes never are.
- **Exact amounts**: 3 eggs for 4 become « 4 ½ » for 6. The shopping list will round up.

Agreed with Ghislain on 2026-12-17, with the mock-ups (`mockups.md`).

## Capabilities

### New Capabilities
- `recipe-portions`: the control, what is recalculated in the ingredients and in the steps, and what is not.

### Modified Capabilities
- `item-fiche`: « Portions » of a recipe becomes the control; the texts are as written until the portions change.

## Non-goals

- The shopping list, a meal plan, calories, conversions between units (cups to grams), prices.
- Changing times or temperatures with the portions.
- Recalculating the tips or the free sections: their text stays as written.
- Remembering the portions once the fiche is left. The shopping list will bring them back for a recipe it holds.
- A quantity as a number and a unit in the fiche schema: the free text is enough, and every fiche already stored works.

## Impact

- **AI cost**: none. **Private items**: nothing leaves the phone. **Persisted data**: none. **API contract**: none. **Prompt or fiche schemas**: none.
- **User QA: no** checklist (daily use, agreed on 2026-12-08), although the change is visible in the app. The agent checks it on the iPhone 18 Pro simulator.

## Open questions for Ghislain

None: the five questions of the framing were answered on 2026-12-17.
