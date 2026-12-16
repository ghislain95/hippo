# Tasks

Tests first: each scenario's test is written, seen failing, then made to pass. D1 to D9 are the decisions of `design.md`. A scenario already in `openspec/specs/` keeps its test; only those named here are new or changed. Each group ends with `make check` green.

## 1. Rule and contract

- [x] 1.1 `docs/metier.md` (RG-130, § 6 with the new tree and its icons), `docs/glossary.md` (« Icône », « Icône affichée », palette), E9-02 in `docs/backlog.md`.
- [x] 1.2 `api/openapi.yaml` 0.10.0 (D1): `CategoryIcon` with its 83 keys and the promise that they only grow, `icon` and `display_icon` on `Category`, `icon` on `CategoryCreate` and `CategoryPatch`, the descriptions the design lists. `make generate`; `make lint-api` and `make check-generated` are green.
- [x] 1.3 The least that keeps both sides compiling: `categoryFromStore` answers `icon` null and `display_icon` `folder`; `aCategory` and the other category fixtures of the app carry both members. Verified by `make check-backend check-app`.

## 2. Backend: the former tree frozen

No behaviour changes in this group: `startingTree` still holds the former tree.

- [x] 2.1 Before any code: record the `<categories>` block that an eval request carries today, as the expected value of a new test of `internal/promptev` (« The eval set is played on the former starting tree »), green on the current code.
- [x] 2.2 `StartingCategory`, `seedCategories` at any depth, `FormerStartingTree`, `CreateUserWithTree` (D5); `startingTree` in the new type, same content. A store test seeds a tree of three levels and reads its ids, parents and order.
- [x] 2.3 `promptev/run.go` and `committed_test.go` create their user with `FormerStartingTree`. Verified by 2.1 and by every test of the package, `backend/testdata/eval` untouched.
- [x] 2.4 The shared users of the helpers of `internal/analysis`, `internal/httpapi` and `internal/store`, and the seeds at version 6, take `FormerStartingTree`; a helper that opens an already seeded database keeps `EnsureSingleUser`. Verified by `go test ./...`.
- [x] 2.5 Docs: `docs/dev/testing.md` (which tree the shared users have and why), `docs/prompt/eval-set.md` (the expected paths are those of the former tree, frozen; link to the store). `make check-docs`.

## 3. Backend: the icon of a category

- [x] 3.1 `00016_category_icons.sql`, the column only for now, and `icon` in `categoryRow`, `SyncCategory`, the reads, the creation, the edit and the tombstone (D3); `latestVersion` 16. Scenarios of `category-management`: « An icon is chosen », « A category is created with an icon », « Sending the current icon writes nothing », « A deleted or merged category keeps no icon ».
- [x] 3.2 The check of the key by `Valid()` in `httpapi` (D2). Scenario: « An icon outside the list is refused ». « The refusals come in a fixed order » also plays with a malformed icon.
- [x] 3.3 `inherited`, `inheritedIcon`, `DisplayIcon()`, `DefaultCategoryIcon` (D3). Internal tests beside those of the colour: four levels, a loop, a deleted parent, another user's tree. Scenarios: « The list gives the icon of the nearest category above that has one », « A category without any icon shows the folder », « A null icon inherits again », « The folder can be chosen against the icon above », « Another user's icons are never answered nor inherited ».
- [x] 3.4 Proposals and merges. Scenarios: « Choosing an icon does not accept a proposal », « A proposed category takes the icon above it », « A merge keeps the icon of the target ».
- [x] 3.5 `writeChangedDisplays` in place of `writeChangedColors` (D3). Scenarios of `offline-sync`: « A new icon comes with every level that inherits it », « An icon that displays the same brings the category only », « A moved category brings the levels below whose icon changes », « A merge brings the levels below whose icon changes », « A category whose icon and colour change comes once ». Those of the colour still pass.
- [x] 3.6 Nothing for the AI nor the logs. Scenario of `classification`: « An icon changes nothing the AI receives ». « Managing categories sends nothing to the AI », « Managing categories logs no content » and the isolation sweep also create and edit with an icon.
- [x] 3.7 Docs: `docs/spec-v1.md` (model of `categories`, « Catégories », content of the sync), `docs/dev/conventions-backend.md` (`DisplayIcon` and `DefaultCategoryIcon` beside the colour; the one form checked in `httpapi`), `docs/prompt/README.md` (the icon among what the AI does not give). `make check-docs`.

## 4. Backend: the icons of an existing tree

- [x] 4.1 A fixture at version 15: the former tree untouched, then edited as the scenarios ask (moved, renamed, homonyms, merged, deleted, proposed, a loop, a second user).
- [x] 4.2 The rest of `00016_category_icons.sql` (D4): the file of 3.1 is completed, not yet merged nor deployed. Scenarios of `category-management`: « An existing starting tree gets its icons », « A starting category keeps its icon where the user moved it », « A category created, renamed or proposed gets no icon of its own », « A deleted or merged starting category gets no icon », « Every user's starting categories get their icon », « The icons are given once ».
- [x] 4.3 What the sync answers after it. Scenarios of `offline-sync`: « The starting icons come at the update », « The starting icons advance the sequence once per category », « The starting icons end on a loop of categories », « A database without categories gets its icons without writing ».
- [x] 4.4 The tests of `00014` (D4): « The palette comes with every category whose displayed colour changes » and « The palette advances the sequence once per category it changes » stop at version 14 as their scenarios now say; « Another user's palette never comes » and `TestCategoryKeysBackfill` count the rows `00016` advances; the table of `00014` is compared with the colours of `FormerStartingTree`. « An existing starting tree gets the palette » (category-management) no longer compares with a new user.
- [x] 4.5 A test of `internal/httpapi`: every key of the migration is in the contract. It is extended to the starting tree in 5.1.
- [x] 4.6 Docs: `docs/spec-v1.md` (icons on an existing database, beside the palette), `docs/dev/conventions-backend.md` (`00016` in the exceptions to the sequence). `make check-docs`.

## 5. Backend: the new starting tree

- [x] 5.1 `startingTree` as `metier.md` § 6 (names, descriptions, colours of D6, icons), the description of Tech as proposed in D5, not yet confirmed by Ghislain. Scenarios: « A new user's starting categories carry their icon », « A new user's starting roots carry their palette colour », « The starting tree is listed » (category-management); « A new user gets the starting tree », « A user created before the categories gets them once », « Deleting every category does not bring them back », « A user never sees another user's categories », « The starting tree has three levels », « A user who has the former tree keeps it » (classification). The key of each is in the contract, and the icon of each former name is the one `00016` gives.
- [x] 5.2 The référentiel and the proposals on the new tree. Scenarios of `classification`: « A sub-category follows its root with its path », « A root category carries its description », « A category proposed for a sub-category of Tech goes under Tech ». On the former tree, unchanged: « Proposed categories are listed with their status », « A category of the fourth level is listed with its whole path », « A moved category is listed at its new place », « A tree of two levels gives the same block as before ». 2.1 still passes: the eval requests did not move.
- [x] 5.3 Docs: `docs/spec-v1.md` (« Catégories de départ »: 25 categories, 6 roots, who has the former tree), `docs/dev/conventions-app.md` (palette table: Tech and Actus), the comments of `categoryPalette.ts` and of `DefaultCategoryColor`. `make check-docs`.

## 6. App: the copy and the icon

- [x] 6.1 `ui/categoryIcons.ts` and `sf-symbols.d.ts` (D1). Tests: each key of the contract has a name and a symbol, names all different; `symbolOf` gives the folder for an unknown key and for `constructor`. `npm run typecheck` refuses a symbol of iOS 17 (checked once by hand, then removed).
- [x] 6.2 `categoryTree` and `LibraryEntry.category.icon` (D7), `SCHEMA_VERSION` unchanged. Scenarios of `offline-cache`: « A subcategory takes the new icon of the category above », « A subcategory keeps its own icon », « A category whose parent is not in the copy takes the icon the server sent », « A copy filled before the icons shows folders, then the icons », « An item is read with its category and type names ».
- [x] 6.3 `ui/CategoryIcon.tsx` and `radius.tile` (D8). Scenarios of `app-shell`: « Every palette colour is readable in its tinted square », « The icon follows the text size », « An icon the app does not know is drawn as the folder ».
- [x] 6.4 The four lists: Explorer, « Corriger », filter, merge targets. Scenarios of `app-shell`: « Explorer shows the icon of each category », « Every list of categories shows the same icons », « VoiceOver reads no icon ».
- [x] 6.5 The four places of an item: card, fiche, review, « Échecs »; then `CategoryDot` removed (`git grep CategoryDot app/src` is empty). Scenarios: « The category of an item is shown with its icon », and the changed « A palette colour keeps its light shade in the light theme », « A palette colour takes its dark pair in the dark theme », « A colour outside the palette is lightened in the dark theme » (app-shell); « An invalid category colour falls back to the theme », « An item whose category was removed is not À trier » (library); « The header tells what the item is » (item-fiche).
- [x] 6.6 Docs: `docs/spec-v1.md` (« Hors ligne », « Explorer », theme), `docs/dev/conventions-app.md` (« Couleurs de catégorie »: the icon in place of the dot, its three forms, contrasts, accessibility sizes; « Icônes »: the type narrowed to iOS 16.4, how a key is added). `make check-docs`.

## 7. App: the picker

- [x] 7.1 `CategoryFields.icon`, `fieldsOf`, `newFields`, `changedMembers`, `creationBody` (D9), with their unit tests.
- [x] 7.2 `IconPicker` and the section « Icône ». Scenarios of `classification-actions`: « The grid offers every icon, and the parent's for a subcategory », « A category is created with its icon », « Only the icon is sent when it alone changes », « A subcategory takes the icon above it again », « An icon the app does not know is kept », « Every icon of the grid can be touched ».
- [x] 7.3 The banner of a proposal. Scenario: « The sheet of a proposal says what accepts it » (changed text).
- [x] 7.4 Docs: `docs/spec-v1.md` (category sheet). `make check-docs`.

## 8. Integration checks

- [x] 8.1 `make check` is green.
- [x] 8.2 On the simulator (iPhone 18 Pro), against a local backend migrated from version 15 with the former tree and fictitious data: the icons come at the first sync, « Dev » moved under a « Tech » made by hand keeps its icon, an icon is chosen then given back to the one above; Explorer, the four lists, a card, a fiche, the review and the picker seen in light and dark, and at the largest text size; the sheet opens without a visible delay.
- [x] 8.3 `code-reviewer` and `/web-design-guidelines` on the uncommitted diff, findings settled, then `/opsx:verify`.
- [x] 8.4 Just before merging: `main` merged into the branch, the number 00016 checked again against `main` and the open pull requests, the CI green again.
- [x] 8.5 At the archive, the sentence of D5 on the former starting tree joins the Purpose of `category-management`, `classification`, `offline-sync` and `review`.
- [x] 8.6 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)
