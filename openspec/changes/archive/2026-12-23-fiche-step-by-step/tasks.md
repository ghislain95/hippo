# Tasks

Tests come first in each group and carry the names of their scenarios. No contract, no migration, no `make generate`: nothing of the server changes. No simulator before the grouped look of the redesign. 5 code tasks, in groups 2 and 3.

## 1. Base and rule

- [x] 1.1 `fiche-redesign` merged and archived; « The main gesture of a fiche is at its top » compared with `openspec/specs/item-fiche/spec.md`, the two removed requirements too; the names of design.md (« Base and numbers ») checked against the code; `graphify update .`; `openspec validate fiche-step-by-step --strict`
- [x] 1.2 `docs/metier.md`: RG-150, word for word from design.md; its number checked against every open branch
- [x] 1.3 `docs/glossary.md`: « Pas à pas », from « Vocabulary » of design.md

## 2. The mode

- [x] 2.1 `StepMode` from `CookingMode`, `recipePages`, the line instead of the dots, three pages drawn (D1, D2). Scenarios of « Pas à pas shows a recipe one step at a time », « The screen stays awake while Pas à pas is open », and « Forty steps draw three pages at most »
- [x] 2.2 `tutorialPages`, the two buttons of a tutorial. Scenarios of « Pas à pas shows a tutorial one step at a time », and « Pas à pas is at the top and beside the steps »
- [x] 2.3 The page kept in the session of the fiche, « Reprendre à l'étape N » (D4). Scenarios of « Pas à pas opens again where it was left », and « Both buttons open the whole Pas à pas »
- [x] 2.4 `docs/spec-v1.md` (« Pas à pas »), `docs/dev/conventions-app.md` (`StepMode` and its pages)

## 3. What a step needs

- [x] 3.1 `ingredientsOf`, by table, then « Dans cette étape » (D3). Scenarios of « A step of a recipe recalls the quantities of what it names »
- [x] 3.2 Large texts, focus, reduced motion (D5). Scenarios of « Pas à pas is usable with large texts, VoiceOver and reduced motion »
- [x] 3.3 `docs/spec-v1.md`: the quantities of a step

## 4. End

- [x] 4.1 The inventory table of design.md checked line by line against the code; « À vérifier sur l'appareil » copied into the list of the grouped look of the redesign; nothing of it said as seen
- [x] 4.2 `make check` green; `code-reviewer`, `/web-design-guidelines` and `/review-animations` on the uncommitted diff, findings settled; `/opsx:verify`
- [x] 4.3 `/opsx:archive` and post-archive: Purpose of `step-by-step` and of `item-fiche`, E10-10 in `docs/backlog.md`, graph
- [x] 4.4 Just before the merge: `main` merged into the branch, RG-150 settled against `main` and the open pull requests
- [x] 4.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)
