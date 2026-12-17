# Tasks

## 1. Rule

- [x] 1.1 Add RG-108 to `docs/metier.md`; « Portions » and « Quantité » to `docs/glossary.md`

## 2. Arithmetic (`app/src/features/recipe/`), tests first

- [ ] 2.1 `quantity.ts`: read and multiply a quantity (D1, D2); scenarios « Each form of quantity… », « Amounts are rounded by their size »
- [ ] 2.2 `servings.ts`: read the portions, their step and bounds (D3)
- [ ] 2.3 `stepQuantities.ts`: the edits of a step (D4); scenarios « What is not an amount… »

## 3. Screens

- [ ] 3.1 The control, in the fiche and in « Pas à pas » (D3, D5, D6), with the scenarios of the portions, of the multiplier, of « Pas à pas » and of the state
- [ ] 3.2 `Ingredients`: recalculated, kept, not given; « 2 × citron »
- [ ] 3.3 The steps, in the fiche and in « Pas à pas », through `FicheText`; scenarios « A step follows… », « A step written in bold… »
- [ ] 3.4 `docs/spec-v1.md` (« Fiche ») and `docs/dev/conventions-app.md` (« Fiches et templates »)

## 4. End

- [ ] 4.1 Check on the iPhone 18 Pro simulator, light and dark, large text
- [ ] 4.2 `make check`; `code-reviewer` on the uncommitted diff and `/web-design-guidelines`; `/opsx:verify`
- [ ] 4.3 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
