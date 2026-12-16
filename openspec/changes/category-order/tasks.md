# Tasks

Tests first: each scenario's test is written, seen failing, then made to pass, and bears its name. D1 to D13 are the decisions of `design.md`. A scenario of a modified requirement that is not named here keeps its test. No prompt, fiche schema, schema of the copy nor dependency changes. Each group ends with `make check` green.

## 1. The rule, and the proof that can stop everything

- [x] 1.1 `docs/metier.md` (RG-132), `docs/glossary.md` (Catégories sœurs, Position, Organiser), E9-05 in progress in `docs/backlog.md`. `make check-docs`.
- [x] 1.2 On the iPhone 18 Pro simulator, the five points of D10 in a throw-away screen of a scratch copy of the app, outside the repository: 100 rows of several heights on four levels, plain responder props on the view around a `ScrollView`, `Animated`, auto-scroll, unfolding under a pause, full-screen modal with its native header, then a release build for the frames. **Stop and ask Ghislain if 1, 2, 3 or 4 fails even with the fallback**: new dependencies, or a screen without dragging. Write what was seen in D9 and D10.

## 2. Contract and position

- [x] 2.1 `api/openapi.yaml` 0.11.0: `Category.position`, required and nullable (D1); `arrangeCategories` with `CategoryArrangement`, `CategoryMove`, `CategoryOrder`, its refusals and their order (D3); `updateCategory` and `mergeCategory` say what becomes of a position; the rows of `name-taken` and `category-loop` in the table of problems. `make lint-api generate`. The operation answers `501` until 3.3; the fixtures of the app that build a `Category` get the member.
- [x] 2.2 Migration `00017_category_position.sql` (D1), `latestVersion`. Scenario « An existing database gives no position »; an older binary opens a version 17 base.
- [x] 2.3 `position` read with the tree and the sync, answered by the list, the sync, the review and the edits; emptied by a `PATCH` with another parent, a merge and a tombstone (D1, D4). Scenarios: « A category that arrives has no position », « An edit that keeps the parent keeps the position », « A merge keeps the positions of the target only », « A deleted category leaves the others as they are ». Positions are set by the store's own write until 3.2, through a test helper of `storetest`, then by the API.
- [x] 2.4 Docs: `docs/spec-v1.md` (table `categories`, « Catégories », sync). `make check`.

## 3. The arrangement, on the server

- [x] 3.1 Forms in `internal/classification`: ids from 1, nothing given twice, an order not empty; strict body in `internal/httpapi/body.go`, a missing `parent_id` told from null. Scenario « An arrangement outside the contract is refused ».
- [x] 3.2 `store.ArrangeCategories` (D4): the final tree built and checked before any write. Scenarios: « Siblings take the order given », « A category is moved between two others », « A category moved without an order has no position », « Names swapped between two parents are accepted », « A category and its parent swap their places », « A category the arrangement does not know comes last and stays where it is », « A sibling moved elsewhere meanwhile stays there », « The last arrangement wins », « An arrangement does not accept a proposal », « An arrangement sent again writes nothing ». A moved category of a stored loop put to the root repairs it, as by `PATCH`.
- [x] 3.3 The route, its refusals and its log. Scenarios: « A category gone meanwhile refuses the arrangement », « A loop made of several moves is refused », « A name taken at the end is refused », « An arrangement that fails writes nothing »; changed: « The category operations need the token », « Another user's category is not found », « Managing categories sends nothing to the AI », « Managing categories logs no content ». The isolation sweep gets its entry, with the other user's ids as category, parent and sibling (RG-90).
- [x] 3.4 The sync. Scenarios: « An arrangement brings only what it changes », « A category moved by an arrangement brings the levels below whose display changes », « An arrangement cut between two pages holds no loop ».
- [x] 3.5 The AI. Scenarios: « An arrangement without a move changes nothing the AI receives », « A proposal comes last among arranged siblings ».
- [x] 3.6 Docs: `docs/spec-v1.md` (table of the routes, « Catégories »: the arrangement, its refusals, its order of writes, its log). `make check`.

## 4. The order in the app

- [x] 4.1 `bySiblingOrder` in `categoryTree.ts` (D1). Scenarios of `offline-cache`: « Arranged siblings come first, then the others by name », « Siblings never arranged come by name whatever the others do », « A copy filled before the positions keeps its order », « Positions half received still give every category ».
- [x] 4.2 The shelves and the page of a category. Scenario « The unfolded tree follows the order of the user »; the row of subcategories of a page in the test of « A subcategory narrows the page », with two arranged.
- [x] 4.3 Docs: `docs/dev/conventions-app.md` (« Copie locale »: one order for every list), `docs/spec-v1.md` (« Catégories à tous les niveaux »: « Listes »). `make check`.

## 5. « Déplacer vers… »

- [x] 5.1 The gesture in `menus.ts` (D11). Scenarios: « A lone root offers no move »; changed: « A proposed subcategory with items offers accept, edit and merge », « An empty active root offers every category gesture ».
- [x] 5.2 Route `move/[id].tsx`, `MoveSheet`, `moveEvents` and the unfolding of the shelves. Scenarios: « A category is moved by one touch », « A category is moved to the root », « The current place sends nothing », « A name taken at the new place is said », « A category gone meanwhile closes the sheet ».
- [x] 5.3 Docs: `docs/dev/conventions-app.md` (routes, « Écritures de gestion »: `moveEvents`), `docs/spec-v1.md` (« Gestion du classement »). `make check`.

## 6. « Organiser »: the draft, without any gesture

Pure functions, in `features/classification/arrange/`; nothing changes on screen.

- [x] 6.1 `categoryKey.ts`, the replica of `naming.CategoryKey`, with the table of `naming_test.go` (`docs/dev/testing.md`, « Répliques des règles du serveur »).
- [x] 6.2 `draft.ts`: `drafted`, `placed`, `arrangementOf` (D8). Unit tests: between, onto, first inside, last root; a category moved twice; siblings arranged then left; what is put back; a newcomer, a category gone, a parent gone; a name taken.
- [x] 6.3 `dropAt` (D9). Unit tests: the three zones of rows of different heights, an unfolded category, above and below every row, the dragged row and those below it.
- [x] 6.4 `outcomes.ts` (D8). Unit tests over every outcome, `404` included.
- [x] 6.5 Docs: `docs/dev/testing.md` (the new replica). `make check`.

## 7. « Organiser »: the screen

- [x] 7.1 Route `arrange.tsx`, `ArrangeScreen`, `ArrangeRow`, « Organiser » in the heading (D7, D13). Scenarios: « Organiser opens on the tree as the shelves show it », « A lone category is not arranged », « A row keeps its name and its handle at the largest text size »; changed: « The shelves are in order and folded », « Nothing above the touched row changes » with « Organiser » beside.
- [x] 7.2 `useDrag` as proved in 1.2, and a helper in `testing/` that gives the rows their heights and moves a finger. Scenarios: « A category is dropped between two others », « A category is dropped between two others of another level », « A category dropped just under an unfolded one goes first inside it », « A category is dropped onto another », « A category is dropped below every row », « A category dropped on itself or below itself stays », « A touch beside the handle does not drag », « A name taken at the place is refused at the drop ».
- [x] 7.3 Unfolding and auto-scroll. Scenarios: « A folded category unfolds under a pause », « The list scrolls near its edges ».
- [x] 7.4 « Terminé » (D7, D8). Scenarios: « Terminé sends the moves and the orders », « What was put back is not sent », « Nothing is touched while the answer is awaited ».
- [x] 7.5 Leaving, refusals, the copy that changes. Scenarios: « Annuler changes nothing », « Another way out asks first », « Without network the arrangement stays and can be sent again », « An arrangement accepted without its answer is not sent twice », « A category gone meanwhile leaves the rest of the work », « A loop or a name taken meanwhile keeps the arrangement », « A server that does not know the gesture is said », « A category that appears meanwhile is shown at its place ».
- [x] 7.6 Without dragging (D12). Scenarios: « VoiceOver moves a category up and down », « VoiceOver moves a category elsewhere ».
- [x] 7.7 Every list. Scenarios: « Every list follows the order of the user »; changed, in `app-shell`: « Every list of categories shows the same icons ».
- [x] 7.8 Docs: `docs/dev/conventions-app.md` (route `arrange`; the touch that belongs to a view around the list, with its source; `useDrag` to be seen again at each update of React Native), `docs/spec-v1.md` (« Gestion du classement »: « Organiser »), `docs/dev/testing.md` (the finger's helper). `git grep -n console app/src/features/classification` stays empty. `make check`.

## 8. Integration checks

- [ ] 8.1 `make check` is green.
- [x] 8.2 On the simulator (iPhone 18 Pro), against a local backend with fictitious data, then a hundred categories: every way to drop, the auto-scroll to both ends, the pause; the shelves just after « Terminé » and after « Déplacer vers… »; the backend stopped, then back; a proposal created while the screen is open; a link opened over it; light, dark, the largest text size, reduced motion; what VoiceOver reads, its actions and its focus after « Monter », with the Accessibility Inspector.
- [ ] 8.3 `code-reviewer`, `/web-design-guidelines` and `/review-animations` on the uncommitted diff, findings settled, then `/opsx:verify`.
- [ ] 8.4 Just before merging: pull request #86 (`library-shelves`) is merged, `main` merged into the branch, the numbers of the migration and of the contract checked, the CI green again.
- [ ] 8.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)
