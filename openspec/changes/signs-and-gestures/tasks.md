# Tasks

Each test is named after its scenario, written first and seen to fail. On the Mac, only the tests of the files changed, one jest at a time, `--maxWorkers=2`; the full suites run once, in group 6. No contract, no migration, no `make generate`. Groups 1, 2, 3 and 5 are independent; group 4 uses the title of group 3 in one scenario. Each group leaves the app working and `tsc` green.

## 1. The signs

- [x] 1.1 Failing tests, then the icons of D10 outside Réglages: every scenario of « A clock says what waits, a half-filled circle what is being read ».
- [x] 1.2 Failing tests, then the icon and the wheel of « Synchroniser maintenant » and of the export, in one box: « The wheel of a sync takes the place of the icon », « The wheel of the export takes the place of the icon ».
- [x] 1.3 Documentation: `docs/spec-v1.md` (Réglages, the places that name an icon).

## 2. The plus

- [x] 2.1 `ui/PlusButton` taken out of `CategoriesHeading`, its tests unchanged and green; failing test, then its disabled look (D1).
- [x] 2.2 Failing tests, then the plus of « Types » and the row « Nouveau type » gone (D2): every scenario of « The types are listed under their row, which has a plus ».
- [x] 2.3 Failing tests, then both sides of « Ta veille » (D3): the three new scenarios of « The page shows the same links from two sides »; the tests that pressed the rows press the plus.
- [x] 2.4 Documentation: `docs/spec-v1.md` (Bibliothèque, Ta veille), `docs/dev/conventions-app.md` (`PlusButton`).

## 3. « Corriger » opens « Corriger »

- [x] 3.1 Failing tests, then `correctHref`, `filingTitleOf`, and the title apart from the button (D9): the two new scenarios of « One sheet files an item ».
- [x] 3.2 Failing tests, then every way in of the table of D9: the changed scenarios of `item-fiche`, `review-screen` and `item-gestures`.
- [x] 3.3 Documentation: `docs/spec-v1.md` (« Ranger un élément »), `docs/dev/conventions-app.md` (route `filing`).

## 4. The long press on a row

- [x] 4.1 `features/item-actions` added, the callers migrated, the former files removed (D4); no test changes but its import.
- [x] 4.2 Failing tests, then the menu of a row and its accessibility actions (D5): every scenario of « A long press on a row gives the actions of its item ». The tests of press, relief, covers and labels of a row stay green.
- [x] 4.3 Failing tests, then `useRowFocus` (D7): every scenario of « A row changed by its menu leaves the reader where he is », the count of drawn rows included (D6).
- [x] 4.4 Documentation: `docs/spec-v1.md` (Bibliothèque, lists), `docs/dev/conventions-app.md` (item actions, `ContextMenu`, focus).

## 5. The menu « ⋯ » of a type and of a tag

- [x] 5.1 Failing tests, then `usePageMenu` and `ListBar` for the three kinds, and the title read from the copy (D8): every scenario of « The list of a category, a type or a tag offers its gestures ».
- [x] 5.2 Failing test, then the grey line removed: « No line explains the long press », « The shelves are in order and folded ».
- [x] 5.3 Documentation: `docs/spec-v1.md` (Bibliothèque, Gestion du classement), `docs/dev/conventions-app.md` (the menu ⋯).

## 6. Integration checks

- [x] 6.1 `code-reviewer` on the uncommitted diff, `/web-design-guidelines` and `/review-animations`, findings settled.
- [x] 6.2 The list « To see on the simulator » of `design.md`, by the main session, in a production build.
- [x] 6.3 `make check` is green.
- [x] 6.4 `/opsx:verify`: every scenario of the deltas named by a test.
- [x] 6.5 `doc-keeper` reads again what the change wrote: glossary, spec, conventions, backlog.
- [x] 6.6 `/dod-check` passes (`make check` green, definition of done in `docs/dev/workflow.md`).
