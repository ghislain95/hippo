# Tasks

Before starting: `graphify check-update .`; read RG-09, RG-12, RG-35, RG-52, RG-54, RG-56 to RG-58, RG-60, RG-61, RG-63, RG-70, RG-72 to RG-74, RG-79, RG-90 and ADR-0009, 0017, 0018, 0022, 0032, 0035, then proposal.md and design.md (D1 to D13). Every scenario of the deltas gets one sub-test named after its title. No mock of SQLite. Dates come from the fixture's clock.

Within each group: tests first, see them fail, then implement, then the group's docs (doc-keeper).

## 1. Contract

- [ ] 1.1 `api/openapi.yaml` (design « Contract »): `info.version` 0.7.0; the problem table (`unknown-tag` new, `unknown-content-type`, `name-taken`); the descriptions, refusals, replay and responses of the six operations (`409` on `updateContentType`, `unknown-content-type` on `mergeContentType`, `unknown-tag` on `mergeTag`; the sentence on queueing removed); `ContentTypePatch.name` `maxLength: 40`, `ContentTypeMerge`, `TagPatch.name`, `TagMerge.target_id` `minimum: 1`; one sentence in `syncChanges`. Run `make generate`. Verify `make lint-api`, `make check-generated`, `make test-backend`, the app's typecheck and tests (only `schema.gen.ts` changes under `app/`).
- [ ] 1.2 `server_test.go`: move the examples of an unimplemented route from `/api/tags` to `/api/stats` (lines 339, 386, 396, 533); for the two oversized-body tests that use `PATCH /api/tags/1` as an operation without a strict body, use one that still has none (`git grep` on `strictBody`), or fold them into the strict-body case if none is left. Verify `make test-backend`, the scenarios of `specs/api-conventions` included.

## 2. Migration, tombstones and purge

- [ ] 2.1 `00013_types_and_tags.sql` (D1) with its header. Migration test: a version-12 base with types, tags, tombstones and items, migrated on the pinned driver: rows unchanged but the new null columns, the empty table, the sequence unchanged; each `CHECK` refuses a redirection on a live row and to itself; the foreign keys refuse an unknown type, an unknown tag, and a former name towards another user's tag. Write in D1 that modernc.org/sqlite v1.63.0 accepts and enforces it, or stop. Verify `go test -race ./internal/store/ -run Migration`.
- [ ] 2.2 `storetest` fixtures of D10 (`MergeContentType`, `MergeTag`, `AddFormerTagName`), with their own tests. Verify `go test -race ./internal/store/storetest/`.
- [ ] 2.3 Tests of `specs/item-deletion` (the five new scenarios, the existing ones unchanged), then the purge of D9: former names first, the two new guards, the repeat of tags and content types, `PurgeCounts.FormerTagNames` and its log field. Verify `go test -race ./internal/store/ ./cmd/...`.
- [ ] 2.4 Docs: `docs/spec-v1.md` « Modèle de données » (`content_types.merged_into_id`, `tags.merged_into_id`, `tag_former_names`, the tombstones of D2) and « Purge des marques de suppression » (order, guards, log); conventions-backend « Stockage SQLite » (purge guards, tombstones of a type and a tag); glossary « Marque de suppression » amended and the three terms of D13. Verify `make check-docs`.

## 3. Answers of the AI

- [ ] 3.1 Store tests of `finalType` and `finalTag` (live, one hop, two hops, a fixture's tombstone without redirection, unknown; for tags another user's at each hop), then implement (D2).
- [ ] 3.2 Tests of `specs/item-analysis` (the seven new scenarios, batch and immediate, and the new scenario of the modified requirement) and of the two new scenarios of the modified type requirement of `specs/classification`; then `checkType` on a tombstone (D7), the old comment « refused meanwhile » removed. Verify `make test-backend`.
- [ ] 3.3 `naming.IsTag` with its tests, `editing` moved onto it with no change of behaviour (D6). Verify `go test -race ./internal/naming/ ./internal/editing/`.
- [ ] 3.4 Tests of the requirements « An answer of the AI follows the former name of a tag » and « A former name never overrides a live tag nor reveals a private one » of `specs/tag-management` (written with the fixtures of 2.2 and the store's rename and merge of group 5 replaced by fixtures until then), and of the modified « Tags are reused before they are created » of `specs/classification`; then `resolveAnswerTag`, `resolveTypedTag` and `insertTag` (D8), `EditItem` on `resolveTypedTag`. The private-only scenario checks the next `<tags>` block. Verify `make test-backend`.
- [ ] 3.5 Docs: `docs/prompt/README.md` steps 4 (the minimum counted before former names), 7 and 8 (a merged type's key, its `generic` template), nothing else of `docs/prompt/`; `docs/spec-v1.md` « Validation » and « Écriture d'une réponse valide » (type of a merged key, former names of tags, Q7). Verify `make check-docs` and `make check-generated` (prompt and schemas unchanged).

## 4. Content types

- [ ] 4.1 `internal/classification`: unit tests of the type forms (`checkName` at 40, status, empty edit, malformed key), then the type methods of `Service` and its `Store` interface (D3). Verify `make lint-backend` and `go test -race ./internal/classification/`.
- [ ] 4.2 Store tests then `ListContentTypes` and `UpdateContentType` (D4: stored name trimmed, `name-taken` on a real change only, one `change_seq`, nothing written when nothing changes). HTTP tests of « The content types are listed with the user's counts », « An edit of a type applies its members all or nothing », « Accepting or renaming a proposed type makes it active », « The name of a type is trimmed, fits on one line and is unique »; then the two handlers, stubs removed, `implementedOperations`, `strictBody`, `nonNullMembers`, problems. Verify with `-race`.
- [ ] 4.3 Store tests then `MergeContentType` (D4: refusals in order, replay, the users visited, the tombstone last, sequence order, untouched columns, two concurrent merges of one source). HTTP tests of « A merge moves the items of a proposed type… », « A type merge keeps fiches, statuses and corrections », « A type merge is refused in a fixed order », « A type merge sent again answers its target », « The tombstone of a type keeps its key… », « The type bodies follow the contract strictly », « Managing types needs the token, holds for every user and logs no content »; then the handler, stub removed. Verify with `-race`.
- [ ] 4.4 Tests of `specs/classification` « The référentiel follows the changes of the types and tags » (type scenario) and of `specs/offline-sync` (the type scenarios of both new requirements); fix what fails. Verify the `offline-cache` tests of the app are unchanged and green.
- [ ] 4.5 Benchmark `BenchmarkMergeContentType` (D11). Threshold 1 s mean; above it, the range of D11, then measure again. Write the figures in D11. Verify it runs in `go test -bench`.
- [ ] 4.6 Docs: `docs/spec-v1.md` API table and a « Types de contenu » section (list, edit, merge, order of the refusals, replay, nothing queued, shared types); conventions-backend « Stockage SQLite » (the maintenance exception of D4) and « Dépendances entre couches » if the package rules change. Verify `make check-docs`.

## 5. Tags

- [ ] 5.1 `internal/classification`: unit tests of the tag forms (`naming.Tag` then `naming.IsTag`, `target_id`), then the tag methods of `Service` (D3). Verify `go test -race ./internal/classification/`.
- [ ] 5.2 Store tests then `ListTags` and `RenameTag` (D6: former name recorded and dropped, unique index mapped, nothing written for the same name). HTTP tests of « The tags are listed by name with their counts », « A tag is renamed to its normalised name », « A tag name is unique for its user »; then the two handlers, stubs removed. Verify with `-race`.
- [ ] 5.3 Store tests then `MergeTag` (D6: refusals in order, replay, reunited items, `UPDATE` of `item_tags`, former names moved, tombstone `-` last, sequence order). HTTP tests of « A tag merge puts the target in place of the tag », « A tag merge is refused in a fixed order », « A tag merge sent again answers its target », « The tombstone of a tag holds no name », « The tag bodies follow the contract strictly », « Only the owner manages a tag… »; then the handler, stub removed; the scenarios of 3.4 moved from fixtures to the real rename and merge. Verify with `-race`.
- [ ] 5.4 Tests of the tag scenario of « The référentiel follows the changes… » (`specs/classification`) and of the tag scenarios of `specs/offline-sync`; `isolation_test.go` extended to the six operations. Verify with `-race`.
- [ ] 5.5 Benchmark `BenchmarkMergeTag` (D11), as 4.5. Write the figures in D11.
- [ ] 5.6 Docs: `docs/spec-v1.md` API table and a « Tags » section (list, rename, merge, former names, Q7, replay); `docs/backlog.md` E5 notes (confirm a merge, sync after it, a pending edit to a merged type is dropped, M4). Verify `make check-docs`.

## 6. Integration

- [ ] 6.1 `make check` green; `code-reviewer` on the uncommitted diff, no 🛑 nor 🔴 left; `/opsx:verify`.
- [ ] 6.2 `/opsx:archive`, then the post-archive of `docs/dev/workflow.md`: E4-08 marked done in `docs/backlog.md`, doc impact through doc-keeper, the `## Purpose` of `classification` (types and tags now managed by `content-type-management` and `tag-management`) and of the two new specs checked, `graphify update .`; commit `chore(manage-types-and-tags)`.
- [ ] 6.3 `/dod-check` passes (make check green, definition of done in `docs/dev/workflow.md`).
