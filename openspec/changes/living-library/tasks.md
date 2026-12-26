# Tasks

Ghislain chose on the mock-up on 25 December 2026 (`proposal.md`, « Decided by Ghislain »). No contract, no migration, nothing to generate. Before each group: `graphify affected` on the brick it changes. Each group leaves the checks of the app green and is a commit of its own, read by `code-reviewer` first.

## 1. The drop of ink

- [x] 1.1 Failing test: « A drop is dark for a moment only »; the test that reads its three stops is written again.
- [x] 1.2 `dropOf`: a linear first step, whole at a quarter (D6). As they are: every other test of the drop.

## 2. The numbers roll

- [x] 2.1 Failing tests on the bricks, with the real engine: the six scenarios of « A number that lives rolls ».
- [x] 2.2 `odometer` in `movements.ts`; `Odometer`, `OdometerText` (D1).
- [x] 2.3 Failing tests on the shelves: « The numbers roll when the tiles first come » (after seconds on Aujourd'hui), « The numbers roll when the copy answers late », « The numbers are there when the shelves come back », « A number rolls when a sync changes it ». On a page: « The number of a page rolls », the half of « The header is still with reduced motion ».
- [x] 2.4 `EntranceScope` around the shelves and a list; `CategoryTile`, `PageSummary`. The tests that read these numbers as a text find them by what VoiceOver reads; they check nothing less.
- [x] 2.5 `living-review` told of the brick. It keeps one of its own, `RollingNumber`, for a number that changes at each card (D1): no copy to give.

## 3. The scroll

- [x] 3.1 Failing tests: the three scenarios of the glide of the tiles at 6 %; « The curves of the header leave slower than it », « The curves cover the header all along », « The header is still with reduced motion ».
- [x] 3.2 `useGlide` with its share and its limit; `CategoryHeader` (D3).
- [x] 3.3 Failing tests, pure, on the move of a part: spreads both ways, 34 points at most, 0 out of sight and at rest; then on the shelves: the scenarios of « The shelves are stretched by a fast scroll ».
- [x] 3.4 `elastic.tsx`, `slack` in `movements.ts` and in `Parted`; the blocks of the shelves (D2). As they are: the tests of the neighbours that make room, of the landing and of the shadows.

## 4. The sea

- [x] 4.1 Failing tests: the nine scenarios of « The library ends in the sea », the two of « The mascot keeps to a few places ».
- [x] 4.2 `Shore` (D5). The two tests that read the whole of the shelves have the sea at their end, and one that looks for « Plonger dans ta mémoire » by its first words takes the row. As they are: those of « Plonger ».
- [x] 4.3 « Nothing that lived has left the library »: the page that grows from a tile, the neighbours, the landing, the curves, the mascot of « Aucun résultat », on one screen.

## 5. The name of the back button

- [x] 5.1 A test on the real routes: nothing writes the bar of a category's page between its opening and its end, nor when the copy answers (D7).
- [x] 5.2 The two looks of D7 in the list for the simulator, at the end of the report.

## 6. Documentation

- [x] 6.1 `docs/metier.md` (RG-131: the sea, dated, its words to be agreed by Ghislain), `docs/glossary.md` (« Compteur », « Ressort des rayons », « Mer de la Bibliothèque », the places of « Mascotte »), `docs/dev/conventions-app.md` (« Mouvement »: table of movements, bricks; `useGlide`), `docs/spec-v1.md` (Bibliothèque, page of a category), `docs/dev/testing.md` if a helper is added.
- [ ] 6.2 `docs/backlog.md` (E10-17, with what is left for « Plonger ») at the archive only.

## 7. Integration checks

- [ ] 7.1 The whole suite of the app once, then what is left of `make check`.
- [x] 7.2 `code-reviewer`, `/web-design-guidelines` and `/review-animations`, findings settled.
- [ ] 7.3 `/opsx:verify`: every scenario of the deltas named by a test.
- [ ] 7.4 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
