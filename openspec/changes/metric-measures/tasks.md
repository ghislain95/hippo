# Tasks

## 1. Rule

- [x] 1.1 RG-166 in `docs/metier.md`, with RG-108, RG-109 and RG-150 completed; « équivalent métrique » in `docs/glossary.md`; story E7-10 in `docs/backlog.md`.

## 2. The computation

- [ ] 2.1 Failing tests: `metric.test.ts` (weights, units, names), and the scenarios of `metric-measures` on ranges, large amounts and portions.
- [ ] 2.2 `metric.ts`, `metricText` in `quantity.ts`.
- [ ] 2.3 Failing tests of the steps: `stepMeasures.test.ts`; then `stepMeasures.ts`, « oz » and « lb » cited in a step.

## 3. The screens

- [ ] 3.1 Fiche: failing tests, then `IngredientWords`, `StepIngredients`, additions in `inlineText.ts`, `FicheText` and `spokenText`.
- [ ] 3.2 Shopping list: failing tests, then `Share.name`, `rows.ts`, `recipe.ts`, `RecipeSheet`.
- [ ] 3.3 `docs/spec-v1.md`, `docs/dev/conventions-app.md`.
- [ ] 3.4 Seen on the simulator: fiche, steps, « Pas à pas », list, light and dark, accessibility text size.

## 4. Checks

- [ ] 4.1 `make check`, `code-reviewer` on the uncommitted diff, `/web-design-guidelines` on the screens, `/opsx:verify`.
- [ ] 4.2 /dod-check passes (make check green, definition of done in docs/dev/workflow.md).
