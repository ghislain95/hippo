# Tasks

Before starting: `graphify check-update .`; read RG-09, RG-12, RG-35, RG-50 to RG-56, RG-59 to RG-61, RG-70 to RG-74, RG-79, RG-90 and ADR-0009, 0010, 0017, 0018, 0035, then proposal.md and design.md (D1 to D10). Every scenario of the deltas gets one sub-test named after its title. No mock of SQLite. Dates come from the fixture's clock.

Within each group: tests first, see them fail, then implement, then the group's docs (doc-keeper).

## 1. Contract

- [x] 1.1 `api/openapi.yaml` (design « Contract »): `info.version` 0.6.0, the five category operations, `CategoryCreate`, `CategoryPatch`, `CategoryMerge`, `Category.proposal_reason`, the three problem descriptions, one sentence in `syncChanges`. Run `make generate`. Verify `make lint-api`, `make check-generated`, `make test-backend`, the app's typecheck and tests (only `schema.gen.ts` changes under `app/`).
- [x] 1.2 Move the examples of an unimplemented or not strict route in `server_test.go` from `/api/categories` to `/api/tags` (the six uses listed by `git grep`). Verify `make test-backend`, the scenarios of `specs/api-conventions` included.

## 2. Migration and purge

- [x] 2.1 `00012_categories.sql` (D1) with its header. Migration test: a version-11 base with categories and tombstones, migrated on the pinned driver: rows unchanged but the new null column, sequence unchanged; the `CHECK` refuses a redirection on a live row and to itself, the foreign key an unknown id. Write in D1 that modernc.org/sqlite v1.63.0 accepts the statement, or stop. Verify `go test -race ./internal/store/ -run Migration`.
- [x] 2.2 `storetest`: `MergeCategory` (tombstone with a redirection, by SQL, at a given date). The trigger fixture refusing the move of one item exists: `RefuseItemWrites` with an empty status. Tests of `specs/item-deletion` (three new scenarios and the existing ones), then the guard of `purgeCategories` (D2). Verify with `-race`.
- [x] 2.3 Docs: `docs/spec-v1.md` « Modèle de données » (`categories.merged_into_id`, depth kept by the store for every writer) and the purge; conventions-backend « Stockage SQLite » (purge guard, tombstone of a category without content, redirection written once and followed by `user_id`); glossary (D10). Verify `make check-docs`.

## 3. Answers of the AI

- [x] 3.1 Store tests of `finalTarget` (live, one hop, three hops, deleted by hand at each place, unknown, another user's, at each hop), then implement (D8).
- [x] 3.2 Tests of `specs/item-analysis` (nine new scenarios, batch and immediate, and the modified requirement), then `checkCategory` returning the id and `writeAnalysis` filing under it. Verify `make test-backend`.
- [x] 3.3 Tests of `specs/classification`, then `correctedParent`. The scenario « A parent moved under a root gives that root » writes the move by fixture. Verify `make test-backend`.
- [x] 3.4 Docs: `docs/prompt/README.md` steps 9 and 10 (nothing else of `docs/prompt/`), `docs/spec-v1.md` « Écriture d'une réponse valide » step 2. Verify `make check-docs` and `make check-generated` (prompt and schemas unchanged).

## 4. Listing, creating, editing, deleting

- [x] 4.1 `internal/classification`: unit tests of the forms (trimming, code points, control characters and separators, invisible names, colour, empty edit, status, target), then `Service`; depguard rules `classification-knows-no-http` and `internal/analysis` not importing it (D3). Verify `make lint-backend`.
- [x] 4.2 Store tests then `ListCategories` and `CreateCategory` (`categories.go`, its comments « only writer » corrected). HTTP tests of the requirements « The categories are listed flat », « A category is created active » and the creation half of « A name is unique under its parent » and of the three form requirements; then both handlers, stubs removed, `implementedOperations`, `strictBody`, `nonNullMembers`, problems, wiring in `httpapi.Options` and `cmd/hippo`. Verify with `-race`.
- [x] 4.3 Store tests then `UpdateCategory` (`category_edit.go`, D4, D5: `name_key` written, one `change_seq`, nothing written when nothing changes, unique index mapped). HTTP tests of « An edit applies every member… », « Accepting and renaming… », « A category moves within two levels » and the edit half of the name and form requirements; then the handler. Verify with `-race`.
- [x] 4.4 Tests of `specs/offline-sync` « A category whose displayed colour changes comes with it », then the write of the inheriting subcategories (D4). Verify the `offline-cache` tests of the app are unchanged and green.
- [x] 4.5 Store tests then `DeleteCategory` (D6, D7). HTTP tests of « Only an empty category is deleted », « Deleting a category is repeatable », « The tombstone of a category holds no content » (deleted half); then the handler. `storetest.DeleteCategory` writes the same tombstone. Verify with `-race`.
- [x] 4.6 Docs: `docs/spec-v1.md` (API table and a « Catégories » section: list, creation, edit, order of the refusals, deletion; « Hors ligne »: the server also writes the subcategories that inherit), conventions-backend « Organisation » and « Dépendances entre couches » (`classification`, its rules). Verify `make check-docs`.

## 5. Merging

- [x] 5.1 Store tests then `MergeCategory` (`category_merge.go`, D6, D7): order of the sequence values, statuses, untouched columns, tombstones and redirections, unique index, two concurrent merges of one source. Verify with `-race`.
- [x] 5.2 HTTP tests of « A merge moves what the category holds… », « A merge reunites… », « An active category makes the proposal… », « A merge keeps pins… », « A merge is refused… », « A merge sent again… », the merged halves of 4.5; then the handler, stub removed. Verify with `-race`.
- [x] 5.3 Tests of the remaining requirements of `specs/offline-sync` (changes of the categories, order of a merge). Verify they pass.
- [x] 5.4 HTTP tests of « The bodies follow the contract strictly », « Only the owner manages a category », « Managing categories sends nothing to the AI and logs no content »; `isolation_test.go` extended to the five operations. Verify with `-race`.
- [x] 5.5 Benchmark: a merge of 5,000 items, and the wait of a capture started during it. Threshold 1 s; above it, implement the range of D6 and measure again. Write the figures in D6. Verify it runs in `go test -bench`.
- [x] 5.6 Docs: `docs/spec-v1.md` « Catégories » (merge, replay, order in the sync, size), glossary « Fusion », `docs/backlog.md` E5 notes (sync after a merge, confirm it, replay a lost merge, the form sends changed members only). Verify `make check-docs`.

## 6. Integration

- [x] 6.1 `make check` green; `code-reviewer` on the uncommitted diff, no 🛑 nor 🔴 left; `/opsx:verify`.
- [x] 6.2 `/dod-check` passes (make check green, definition of done in `docs/dev/workflow.md`).
