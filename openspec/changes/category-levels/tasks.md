# Tasks

Tests first: each scenario's test is written, seen failing, then made to pass. D1 to D9 are the decisions of `design.md`. A scenario already in `openspec/specs/` keeps its test; only those named here are new or changed.

## 1. Rules and contract

- [x] 1.1 `docs/metier.md` (RG-51, RG-55, RG-59, RG-74), `docs/glossary.md`, ADR-0042 with the status of ADR-0010 and the index, epic E9 in `docs/backlog.md`.
- [x] 1.2 `api/openapi.yaml`: the descriptions listed in the design, `category-loop` in place of `category-too-deep` in the table of problem types and in `createCategory`, `updateCategory`, `mergeCategory` (D2). `make generate`; `make check-generated` and `make lint-api` are green.

## 2. Backend: reading a tree of any depth

- [x] 2.1 Before any code: record the `<categories>` block of the starting tree with a proposed category, from the current code, as the expected value of « A tree of two levels gives the same block as before ».
- [x] 2.2 `store/category_tree.go` (D1). Internal tests, on a real database: order of `below`, `isBelow`, `rootOf`, `inheritedColor`, each at four levels, on a loop, with a deleted parent, with another user's tree beside it.
- [x] 2.3 Counts and colours in `sync.go` (D1, D4), `RootColor` renamed `InheritedColor`; `TestCategoryCountQueryPlan` still passes unchanged. Scenarios: « The list counts every level below », « The list gives the colour of the nearest category above that has one » (category-management), « A category counts the items of every level below », « A category inherits from the nearest category above that has a colour » (offline-sync).
- [x] 2.4 The filter `category` in `reading.go`, with and without a search. Scenario: « Filter by category includes every level below » (item-reading).
- [x] 2.5 `analysis/referentiel.go` (D8). Scenarios: « A category of the fourth level is listed with its whole path », « A moved category is listed at its new place », « A tree of two levels gives the same block as before » (classification). The deep trees are written by fixtures until group 3.
- [x] 2.6 `correctedParent` by `rootOf` (D6). Scenario: « A parent of the third level is replaced by its root » (classification).
- [x] 2.7 Export, test only: « An item at the fourth level is in its nested folder » (markdown-export).
- [x] 2.8 Docs: `docs/spec-v1.md` (référentiel if it names levels, filter `category`, counts and colour in the sync, export tree and `../` per level), `docs/prompt/README.md` step 10 (a parent at any level gives its root). Not `system-prompt.md` nor the schemas. `make check-docs`.

## 3. Backend: creating and moving

- [x] 3.1 Creation under any live category (`checkParent`). Scenario: « A category is created at any level », and the surviving scenarios of its requirement.
- [x] 3.2 Moves and the loop check (D3), `store.ErrCategoryLoop` mapped to `category-loop`. Scenarios: « A category moves with everything below it », « A category moves under a subcategory », « A move that would close a loop is refused », « A proposal created meanwhile follows the move », « A category moved while a batch was out receives its answers », « The refusals come in a fixed order », « Accepting a category leaves every category above it proposed ».
- [x] 3.3 Colours after an edit (D4), in place of `touchInheriting`. Scenarios: « A recoloured category comes with every level that inherits from it », « A moved category brings the levels below whose colour changes », « A category moved with its own colour comes alone » (offline-sync).
- [x] 3.4 Scenarios: « A loop written in the database stops no answer », « Moving a category of a loop to the root repairs it ». Each call runs under a deadline, so that an endless walk fails the test instead of hanging it.
- [x] 3.5 Docs: « Catégories » and « Modèle de données » of `docs/spec-v1.md` (create, move, colour, order of the refusals, who keeps the tree without loop), the table of routes. `docs/dev/conventions-backend.md`: the tree is read by `readCategoryTree`; a recursive expression uses `UNION` without a depth column. `make check-docs`.

## 4. Backend: merging

- [x] 4.1 The recursive plan (D5), without write. Internal table tests: reunion on three levels, a branch without twin, the merged category excluded as a twin at both places of the design, a target below refused.
- [x] 4.2 The writes in the order of D5, the name released first. Scenarios: « A category with subcategories is merged into a subcategory », « A subcategory moved by a merge keeps what is below it », « Subcategories are reunited level after level », « A category merged into its parent gives its place to the one of the same name it holds », « A category merged above its parent is reunited with the branch it leaves », « A pair reunited two levels down is considered on its own », « A category is not merged into a category further below ». « A merge that fails writes nothing » also checks that the released name is back.
- [x] 4.3 What the sync answers. Scenarios: « The tombstones of a merge reunited on two levels come deepest first », « A merge brings the levels below whose colour changes » (offline-sync). Also: a purge 31 days later removes the tombstones of a merge on three levels, and an answer of the AI naming a category reunited on the third level is filed in its target.
- [x] 4.4 `ErrCategoryTooDeep` and `category-too-deep` removed; `git grep -iE "too.?deep|deux niveaux"` finds nothing left in `backend/` and `api/`, the generated prompt schema aside.
- [x] 4.5 The isolation sweep (RG-90) and « Managing categories sends nothing to the AI » (RG-12) play on a tree of four levels, moves and merges included.
- [x] 4.6 Docs: « Fusionner » in `docs/spec-v1.md` (reunion level after level, the name released, order in the sync, refusals), `docs/dev/conventions-backend.md` (« Catégorie supprimée ou fusionnée »). `BenchmarkMergeCategory` run once: no slower than before. `make check-docs`.

## 5. App: the tree of the copy

- [x] 5.1 `CategoryNode` recursive, `listCategories` at any depth, `flattenTree` and `findInTree` on it, colours (D7). The callers still compile. Scenarios: « A category counts the items of every level below », « Categories left under each other halfway through a sync are still given », « A category takes the colour of the nearest category above that has one » (offline-cache).
- [x] 5.2 The category filter of the copy. Scenario: « A category filter includes every level below ». Also: it ends on two categories under each other.
- [x] 5.3 `parents` beside `root` in `LibraryEntry`, `categoryPath` on it, then `root` removed. Scenarios: « A card shows the whole path of a category at any level » (library), « The header shows the whole path of a category at any level » (item-fiche).
- [x] 5.4 `categoryPaths` and the line of a proposal. Scenario: « A proposed category under a subcategory shows the path above it » (review-screen).
- [x] 5.5 Docs: « Hors ligne » of `docs/spec-v1.md` (tree, counts, colour, two categories under each other between two pages). `make check-docs`.

## 6. App: the screens

- [x] 6.1 The indentation of D9 in `ui/`, with its unit test, and `depth` in place of `nested` in `ExploreRow`, `ChoiceRow` and `OptionRow`.
- [x] 6.2 Explorer. Scenarios: « A tree of four levels is listed in order with its counts », « Beyond the fifth level the rows are set in no further », « A category whose parent is not in the copy keeps those below it » (explore).
- [x] 6.3 The category filter and « Corriger » list every level, each with a test at three levels.
- [x] 6.4 Gestures of a row. Scenarios: « A proposed subcategory with items offers accept, edit and merge » (changed), « A subcategory with an empty subcategory offers no deletion » (classification-actions).
- [x] 6.5 « Emplacement » and the form, with their new texts (D9). Scenarios: « A subcategory is created under its root with the root's colour », « A subcategory takes its root's colour again », « Nine swatches, and the root's colour for a subcategory » (changed texts), « A subcategory is created under a subcategory », « The emplacement leaves out the category and what is below it », « A category with subcategories is moved », « A loop the copy did not see is refused by the server », « A move sends the new parent » (kept).
- [x] 6.6 Merge targets. Scenarios: « The category targets leave out what is impossible » (changed), « The category targets leave out every level below ».
- [x] 6.7 Docs: `docs/spec-v1.md` (Explorer, gestures, filter), `docs/dev/conventions-app.md` (every list of categories reads `flattenTree`; the indentation has one function). `make check-docs`.
- [x] 6.8 VoiceOver reads where a subcategory is in the pickers and the filter (D9). Scenarios: « The emplacement tells apart two categories of the same name », « The merge targets tell apart two categories of the same name » (classification-actions), « The category choice tells apart two categories of the same name » (item-fiche), « The category sheet tells apart two categories of the same name » (library).

## 7. Integration checks

- [ ] 7.1 `make check` is green.
- [x] 7.2 On the simulator (iPhone 18 Pro) against a local backend with fictitious data: « Tech » created, « Dev » moved under it, a category created at the fifth level, one merged into its parent; Explorer, « Emplacement », the merge sheet and the filter seen in light and dark, and at the largest text size.
- [ ] 7.3 `code-reviewer` and `/web-design-guidelines` on the uncommitted diff, findings settled, then `/opsx:verify`.
- [ ] 7.4 Just before merging: `main` merged into the branch, the number of the ADR checked again, the CI green again.
- [ ] 7.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)
