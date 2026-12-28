# Tasks

Each test is named after its scenario, written first and seen to fail. On the Mac, only the tests of the files changed, one jest at a time, `--maxWorkers=2`; the full suites run once, in group 7. No contract, no migration, no `make generate`. Each group leaves the app working and `tsc` green: a component is removed in the group that takes its last caller away.

## 1. The card creates and edits

- [x] 1.1 Failing pure tests, then `card/cardState.ts` and `cardView` (D2, D5, D6): path, colour, icon, button in each of its states, place gone, name shared before.
- [x] 1.2 Failing tests, then the header and the two tabs of `CategoryCard` (D4, D5), the places being a plain list for now: « One card creates, edits and moves a category », the colours, the icons, the contrast on each fill in both themes.
- [x] 1.3 Failing tests, then `category/new` and `category/[id]` on the card (D1): creation, edition, proposal renamed, network, refusals, what was typed kept. Remove `CategoryForm`.
- [x] 1.4 Documentation: `docs/spec-v1.md` (gestes, couleur, icône), `docs/dev/conventions-app.md` (routes, management writes).

## 2. The tree in the card, and the move

- [x] 2.1 Failing tests, then the row taken out of `CategoryTree`, « Ranger » unchanged, and the virtualised tree of the card (D3): the place at any level, the opening, the search, the 300 categories.
- [x] 2.2 Failing tests, then the slide of the category and of the rows between, none with reduced motion.
- [x] 2.3 Failing tests, then « Déplacer vers… » on the card (D6): every scenario of « A category is moved by the button of its card ». Remove `MoveSheet` and the route `move/[id]`; `PlaceList` goes to `arrange/`, « Organiser » unchanged. `PlacePicker` stays until 4.3: `PlaceView` of « Ranger » is its last caller.
- [x] 2.4 Failing tests, then the keyboard, small windows, accessibility sizes and VoiceOver (D7).
- [x] 2.5 Documentation: `docs/spec-v1.md` (« Déplacer vers… », listes), `docs/dev/conventions-app.md` (route table, the tree of the card).

## 3. « Corriger »: several categories

- [x] 3.1 Failing tests, then the plus, the check and « Principale » on `ItemCategoryRow` (D8): every scenario of « One touch moves an item, the plus adds a category ».
- [x] 3.2 Failing tests, then the chips in the head, and the list that follows their height.
- [x] 3.3 Failing tests, then « Ranger dans X et Y », and the draft that follows the copy.
- [x] 3.4 Documentation: `docs/spec-v1.md` (« Ranger un élément »).

## 4. « Ranger » opens the card

- [x] 4.1 Failing tests, then `createdEvents` and the card opened with a name, a place and an item (D1).
- [x] 4.2 Failing tests, then « Nouvelle » and « Créer « … » » in the sheet: every scenario of « A category that does not exist is created where it is wanted » but the landing, and of « Creating needs the server, and the sheet says it », the private item included.
- [x] 4.3 `useCreation` for the types only; remove `Where`, `PlaceChips`, `PlaceView`, `PlacePicker` and the functions of the places in `creation.ts`; creating a type is unchanged, its tests too.
- [x] 4.4 Documentation: `docs/spec-v1.md`, `docs/dev/conventions-app.md`.

## 5. The library

- [x] 5.1 Failing tests, then the plus in the heading, the row gone in tiles and in rows, « Tout replier » under the categories (D9).
- [x] 5.2 Failing tests, then a category just created shown before the sync (D10).
- [x] 5.3 Failing tests, then the menu ⋯ of the page: every scenario of « The page of a category offers its gestures ».
- [x] 5.4 Documentation: `docs/spec-v1.md` (Bibliothèque), `docs/dev/conventions-app.md` (« Tout replier », the menu).

## 6. The landing

- [x] 6.1 Spike on the simulator, not kept: `FullWindowOverlay` over two sheets, and the place measured in each (D11). Its result is written in `design.md`; if it fails, the fallback and its scenarios are written before the code.
- [x] 6.2 Failing tests, then the entry in `movements` and the flight: every scenario of « A category just created lands where it lives », and the one of `filing-sheet`.
- [x] 6.3 Documentation: `docs/dev/conventions-app.md` (« Mouvement »).

## 7. Integration checks

- [x] 7.1 `code-reviewer` on the uncommitted diff, `/web-design-guidelines` and `/review-animations`, findings settled.
- [x] 7.2 The list « To see on the simulator » of `design.md`, by the main session, in a production build.
- [x] 7.3 `make check` is green.
- [x] 7.4 `/opsx:verify`: every scenario of the deltas named by a test.
- [x] 7.5 `doc-keeper` reads again what the change wrote: glossary, spec, conventions, backlog.
- [x] 7.6 `/dod-check` passes (`make check` green, definition of done in `docs/dev/workflow.md`).
