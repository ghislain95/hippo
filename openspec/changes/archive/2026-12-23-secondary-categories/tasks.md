# Tasks

Tests first: each scenario is one test, written, seen failing, then made to pass, and bears its name. D1 to D8 are the decisions of `design.md`. Names in the tests are fictional (ADR-0027). Groups 1 to 4 are the backend, 5 to 8 the app. The order is add (table, member always `[]`), read, write, then the app: each group leaves `make check` green.

# Backend

## 1. Rules, contract and table

- [x] 1.1 `docs/metier.md`: RG-50, RG-51, RG-60, RG-74, RG-91, word for word from `design.md`. `docs/glossary.md`: section « Vocabulary ». `docs/backlog.md`: E9-09. ADR-0052, its line in the index and the status of ADR-0010 are written. Verify `make check-docs`.
- [x] 1.2 `api/openapi.yaml` 0.25.0: `secondary_category_ids` on `Item`, `ItemSummary` and `ItemPatch`, the texts of `category_id`, of the `category` filter and of `CorrectedField`, the problem type `no-main-category`. `make generate`, `make lint-api`, `make check-generated`; the app's fixtures of an item take `secondary_category_ids: []`.
- [x] 1.3 `store/migrations/00034_item_categories.sql` (D1) and `latestVersion`; a migration test: a base of version 33 keeps its items, no `change_seq` moves; a row naming a category of another user is refused by the database.

## 2. Backend: give and read

- [x] 2.1 Failing tests: every scenario of `item-editing`; « A listed item… » and « Filter by category finds the items it is another category of » (`item-reading`); « An item in several categories counts once… » (`offline-sync`). Unit table of the rule of D2.
- [x] 2.2 `store/item_categories.go`; `ItemEdit.SecondaryCategoryIDs`, `planEdit`, `ErrNoMainCategory` (D2); checks in `editing`; mapping and problem in `httpapi`; the member read in the detail, the list, the review and the sync.
- [x] 2.3 The filter of `listQuery` and the count of `syncCategoriesSelect` (D3). Tests of 2.1 green; `updateItem` of the isolation sweep sends the other user's category among the others.

## 3. Backend: merge, delete, export

- [x] 3.1 Failing tests: the four new scenarios of `category-management`, « A merge comes with the items it is another category of », « A deleted item leaves its other categories empty », the two of `markdown-export`; the property test of the merges with other categories.
- [x] 3.2 `itemMoves` and `moveItems`, `DeleteCategory`, `DeleteItem`, `purgeItemCategories`, `purgeCategories` (D4), with a unit test of the purge on a tombstone still referenced.
- [x] 3.3 `ExportItem.SecondaryCategoryIDs`, `other_categories` (D5). Tests of 3.1 green.

## 4. Backend: nothing for the AI

- [x] 4.1 The two scenarios of `classification`: they pass without any code; if one does not, stop and say so.
- [x] 4.2 `docs/spec-v1.md`: data model, `PATCH /api/items`, sync, export, merge; `docs/dev/conventions-backend.md` if it lists the tables read by `user_id`. `make check-backend`, `code-reviewer` on the slice, then the commit. Reviewed on 22 December 2026: nothing blocking, findings settled.

# App

## 5. App: one tree brick

- [x] 5.1 `CategoryTree`, `ShelfRow`, the unfolding and `shownRows` moved to `features/classification/tree/` (D8), the shelves on top of them. No test of `library-shelves` changes but its imports.

## 6. App: copy and queue

- [x] 6.1 Failing tests: every new scenario of `offline-cache` and `offline-writes`; `categoryTree` against a naive count on random trees; migration from a real file of version 9.
- [x] 6.2 `schema.ts` version 11 (live and `next`), `apply.ts`, `overlay.ts` (D6, D7).
- [x] 6.3 `selectionOf`, `Names.otherCategories`, `listCategoryRows` and `categoryTree` (D6), « Organiser » included; `setFiling` in `itemWrites.ts` and `WriteQueue.ts`, called by `CorrectSheet`. Tests of 6.1 green.

## 7. App: Ranger, the type, Corriger

- [x] 7.1 Failing tests: every scenario of `item-fiche`, those of `library`, `review-screen` and `app-shell`; unit tests of `filing.ts` (`openFiling`, `toggle`, `makeMain`: order at the opening, order of the checks, exchange, last one unchecked, category absent from the copy).
- [x] 7.2 `filing.ts`, `FilingTree.tsx` (box, « Principale », « En principale », sentence of À trier, VoiceOver); the category step of `CorrectSheet` on it, from the fiche, the lists and the review alike, `CategorySheet.tsx` removed.
- [x] 7.3 `FilingSheet.tsx` with the types under the tree and « Nouveau type », the choice of the type alone, the two routes, the message with « Annuler » (D8).
- [x] 7.4 `FicheHeader`: category and type as buttons, « Aussi dans … », « Choisir un type »; « Aussi dans … » on the card of the review. Tests of 7.1 green.

## 8. App: docs and look

- [x] 8.1 `docs/spec-v1.md` (« Application mobile », local copy version 11), `docs/dev/conventions-app.md` (the tree brick). `make check-app`, `code-reviewer`, `/web-design-guidelines` and `break-ui` (long names, five levels, ten categories, largest text) on the slice, then the commit. Done on 23 December 2026: two passes of `code-reviewer`, every finding settled but two rare ones written in the risks; `break-ui` by tests and reading only, nothing rendered.

## 9. Integration checks

- [x] 9.1 `make check` green; `git diff` of `infra/`, `docs/prompt/`, `app/package.json` and `backend/go.mod` empty.
- [x] 9.2 `code-reviewer` on the whole diff, findings settled; `/opsx:verify`: every scenario of the deltas named by a test.
- [x] 9.3 Moved to the grouped check of the redesign, to spare the battery of Ghislain (23 December 2026); nothing here was seen on a device. One grouped check on the simulator (iPhone 18 Pro), then shut down: « Ranger » on a deep tree (box and row told apart by touch and by VoiceOver), « En principale », « Annuler », a copy of version 9 or 10 opened by the new build.
- [x] 9.4 `main` merged into the branch; the numbers of the migration, of the contract and of the copy checked against `main` and the open pull requests.
- [x] 9.5 `/opsx:archive` and the post-archive steps (E9-09 done, Purposes, `graphify update .`), committed as `chore(secondary-categories)`.
- [x] 9.6 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)
