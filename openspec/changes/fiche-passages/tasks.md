# Tasks

Each test is named after its scenario, written first and seen to fail. On the Mac, only the tests of the files changed, one jest at a time, `--maxWorkers=2`; the full suites run once, in group 6. Groups 1 and 2 are the first commit, then one commit a group (D12). The documentation goes with the code of its group.

## 1. The contract

- [x] 1.1 `api/openapi.yaml` (D4): `Passage`, `PassageChange`, `Item.passages`, `ItemPatch.passage` and `removed_passage`, then `make generate`; `make lint-api`, `make check-generated`.
- [x] 1.2 Migration `00041_fiche_passages.sql` (D5) and its test: « A library made before the passages is searched as before »; the tests of the index run on the new schema.

## 2. The server

- [x] 2.1 `internal/fiche`: `SearchText` and the ordered members moved from `internal/analysis`, nothing else changed, the existing tests green.
- [x] 2.2 The shared cases `backend/internal/fiche/testdata/passages.json` (D3), their failing test, then `Show`.
- [x] 2.3 Failing tests, then `writePassages`, `EditItem` and `internal/editing`: the scenarios of `item-editing`; the two libraries of `TestIsolationSweep` hold passages (RG-90).
- [x] 2.4 Failing tests, then `WriteAnalysis`, `CompleteFiche` and `DeleteItem`: « An analysis keeps the words of the user… », `item-deletion`.
- [x] 2.5 The canary tests of « What the user writes in a fiche never leaves » (D6), one for each path, each seen red with the read turned to `shown_text`; then `namedFiches` and its failing test (`note-requests`).
- [x] 2.6 Failing tests, then the search and the export (D5, D7): `item-reading`, `markdown-export`; the examples exported byte for byte as before.
- [x] 2.7 Documentation: glossary (Vocabulary of the design; « Fiche » and « Passage »), `docs/spec-v1.md`, `docs/dev/conventions-backend.md`, the canary line of `docs/dev/testing.md`. Review by `code-reviewer`, commit.

## 3. The data of the app

- [x] 3.1 Failing test on the same shared cases, then `passagesOf` and `shownFiche` in `features/offline/`.
- [x] 3.2 Failing tests, then the queue: version 9, `part`, `setPassage`, `removePassage`, overlay, `isUndoable` (D8): `offline-writes`.
- [x] 3.3 Failing tests, then `indexedFiche` and version 15 of the copy: `offline-cache`.
- [x] 3.4 Failing tests, then every reader of D8 on the fiche shown: the templates, « Sommaire », the review card, « Pas à pas », the portions, the shopping list; what a recipe keeps follows the fiche of Hippo (D9).
- [ ] 3.5 Documentation: `docs/dev/conventions-app.md`. Review, commit: nothing new is visible.

## 4. Changing, removing, putting back

- [ ] 4.1 The first drawing of the longest example fiche timed in production mode on the simulator, before anything is changed.
- [ ] 4.2 Failing tests, then `PassagesContext`, `useRows`, `PassageRow` and `at` in the components of the templates (D9): « Every passage of every type lifts »; the tests of the templates unchanged but for the circle.
- [ ] 4.3 Failing tests, then `PassageLayer`, `PassageActions` and `useLift` made general (D10), the tests of the title unchanged.
- [ ] 4.4 Failing tests, then « Modifier », « Remettre », « Retirer », the two fields of an ingredient and its circle, a fiche replaced meanwhile.
- [ ] 4.5 Failing tests, then the menu, VoiceOver, reduced motion and the largest sizes; « Lifting a passage draws nothing else again » in `redraws.test.tsx`.
- [ ] 4.6 The first drawing timed again and written in D9. Review, commit.

## 5. Annotating, adding, « Noté par toi »

- [ ] 5.1 Failing tests, then the empty card, « Annoter » and « Ajouter », the annotation under its passage, « Annuler ».
- [ ] 5.2 Failing tests, then the lines of « Noté par toi », the count at the top, the question before a reanalysis (D11).
- [ ] 5.3 The movements: the stroke, the wave of an annotation, the mascot. Seen on the simulator with 4.4, light and dark, before the review.
- [ ] 5.4 Documentation: `docs/dev/conventions-app.md` (« Le texte d'une fiche n'est pas éditable », the layer), `docs/spec-v1.md` (the ticks of the ingredients, the screen of the fiche). Review, commit.

## 6. Integration checks

- [ ] 6.1 The simulator, iPhone 18 Pro, in production mode: light, dark, reduced motion, largest text, offline; a recipe, a long article, a fiche of a former type; a body of 900 characters written with the keyboard up; scrolling with a finger on the passages; a long press that selects.
- [ ] 6.2 The app of today against the new server, and the new app against the server of today: nothing is lost, the refusal is said once.
- [ ] 6.3 Whole suites, `make check`.
- [ ] 6.4 `code-reviewer` on the whole, asked to look for any read of `passages` or `shown_text` that leaves (D6), then `/opsx:verify`.
- [ ] 6.5 `docs/backlog.md`, E7-08; archive, post-archive.
- [ ] 6.6 `/dod-check` passes (`make check` green, definition of done in `docs/dev/workflow.md`).
