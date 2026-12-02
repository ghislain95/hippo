# Tasks

Before starting: `graphify check-update .`; read RG-02, RG-04, RG-08, RG-09, RG-12 to RG-14, RG-26, RG-58, RG-60, RG-61, RG-63, RG-75 to RG-79, RG-90, RG-98 and ADR-0004, 0018, 0019, 0022, 0035, then proposal.md (Q1 to Q8) and design.md (D1 to D13). Every scenario of the deltas gets one sub-test named after its title (`docs/dev/testing.md` « Nommage »). No mock of SQLite: every store, domain and HTTP test opens a real temporary base with every migration. « HTTP tests » go through `httpapi.NewServer` with the real store, as `edit_test.go` does.

Within each group: tests first, see them fail, then implement, then the group's docs.

## 1. Contract and business rules

- [x] 1.1 In `api/openapi.yaml` (design D10): `info.version` 0.4.0; catalogue `invalid-tag`, `too-many-tags`, `unknown-category`, `unknown-content-type` (400), `empty-note` widened; `updateItem`, `updateReadingProgress`, `deleteItem`, `createItem`, `syncChanges` descriptions and responses; schema `ForcedReadStatus` (`read`, `to_read`) used by `ReadingProgress.read_status`; `ItemPatch.tags` description. Run `make generate`. Verify `make lint-api`, `make check-generated`, and `make test-backend` (stubs still answer 501).
- [x] 1.2 `docs/metier.md` (doc-keeper), decisions of 2 December 2026 with Ghislain: RG-08 (a replay after the deletion of its item creates a new item), RG-58 (2 to 5 tags is for the AI; 0 to 5 by hand), RG-60 (only a real change is a correction), RG-75 (thresholds, forced statuses, position on « non lu »), RG-78 (annotations trimmed, blank clears). Verify `make check-docs`.

## 2. Migration and purge horizon

- [x] 2.1 Write `backend/internal/store/migrations/00010_edit_and_delete.sql` (design D8, D5) with its header; migration test: version-9 base, migrate, `sync_sequence.purged_through` is 0, existing value unchanged, `items.read_progress_at` null for existing items. Contract: `read_progress_at` in `Item` and `ItemSummary` (1.1 amended), read by the store. Verify `go test -race ./internal/store/ -run Migration`.
- [x] 2.2 The purge horizon is read with the sync (`SyncPage.PurgedThrough` since 6.1b); `library` refuses a token or cursor below it. Tests (library and HTTP sync): « A token issued before a purged deletion answers 410 », « A token issued after the purged deletion is accepted », « A cursor issued before a purged deletion answers 410 » (purge through `store.PurgeTombstones` from 6.1, or a `storetest` helper until then). Verify they fail, implement, pass.

## 3. Editing (E4-03)

- [x] 3.1 Export `capture.NoteTitle` and `capture.ImageTitle` (design D3); verify `make test-backend` unchanged.
- [x] 3.2 Store tests then `store.EditItem` (design D2): unknown and deleted category and type, another user's category, proposed allowed, `user_edited` only on a real change and once, tags as a set, nothing changed writes nothing, all or nothing, title recomputed only when `analyzed_at IS NULL`, privacy through the existing cancellation. Verify with `-race`.
- [x] 3.3 `internal/editing` (design D1, D4): tag normalisation, `invalid-tag`, `too-many-tags`, trimming, `empty-note`, `ProvisionalTitle`; unit tests of each rule. Add the depguard rule `editing-knows-no-http`; verify `make lint-backend`.
- [x] 3.4 HTTP tests of every scenario of `specs/item-editing` (ADDED and MODIFIED), including « A corrected category survives a nightly reanalysis » (real `Pass` over the fake `Analyzer`) and « Annotations, note and tags are not logged »; remove the 501 tests of the removed requirement. Wire `UpdateItem` to `editing`, strict body registry for non-nullable members, problem mapping. Verify they pass.
- [x] 3.5 Docs (doc-keeper): `docs/spec-v1.md` « API » (PATCH line), glossary (« correction manuelle » precision, `ForcedReadStatus` if named), conventions-backend « Organisation » and « Dépendances entre couches » (`editing`). Verify `make check-docs`.

## 4. Reading progress (E4-04)

- [x] 4.1 Unit tests of `editing.NextReading` (design D5) for every RG-75 case, then implement.
- [x] 4.2 Store test then `store.UpdateReading` (writes only when the state changes, filtered by `user_id`).
- [x] 4.3 HTTP tests of every scenario of `specs/reading-progress` (`read_progress_at` included); handler `UpdateReadingProgress`, strict body registry entry, `in_progress` refused. Verify they pass.
- [x] 4.4 Docs (doc-keeper): `docs/spec-v1.md` « API » (progress line) and model (`items.read_progress_at`), glossary « Date de lecture » (`read_progress_at`) beside « Position de lecture ». Verify `make check-docs`.

## 5. Deletion (E4-05)

- [x] 5.1 `assetfs.Dir.Remove(rel)` (missing file is no error, `os.Root`) with tests.
- [x] 5.2 Store tests then `store.DeleteItem` (design D6): tombstone columns cleared, kept columns, dependant rows deleted, FTS row gone, repeat answers `AlreadyDeleted`, unknown and another user's `ErrNotFound`, `normalized_url` freed, `capture_ids` deleted.
- [x] 5.3 Batch and extraction guards (design D7): tests « An item deleted after submission and before the send is left out of the send », « When every item of the batch is deleted, nothing is sent », « A deleted item is not put back in the queue by a failed batch » (pass tests over the fake), plus a store test that `StartExtractionAttempt` refuses a tombstone; then the fixes in `DropPrivateFromBatch`, `submittedItems`, `StartExtractionAttempt`.
- [x] 5.4 `editing.Delete` and handler `DeleteItem`: HTTP tests of every scenario of `specs/item-deletion` requirements « Deleting an item removes it for good », « The images of a deleted item are removed from disk » (the restart part in 6.3), « Deleting is repeatable and limited to the owner », « An item can be deleted at any processing status », « Deletion and purge keep content out of the logs ». Verify they pass.
- [x] 5.5 HTTP tests of `specs/item-capture`: « A replayed capture after the deletion of its item creates a new item », « A replayed image capture after deletion stores the image again », « A link captured again after its deletion creates a new item », and re-run « A replayed capture returns the existing item ». Verify they pass.
- [x] 5.6 `isolation_test.go`: the three routes on another user's item answer `404` and change nothing; `TestReadRoutesLogNothing` style check for the write routes. Verify they pass.

## 6. Purge and orphan files

- [x] 6.1 Store tests then `store.PurgeTombstones` (design D8): items, tags, categories, content types older than the cutoff purged; younger kept; a referenced category, tag or type kept; `purged_through` raised; FTS `optimize` run. Scenarios « A tombstone of 31 days is purged », « A referenced category tombstone is kept ».
- [x] 6.1b The horizon is checked in the snapshot that reads the pages (review of slice 1): `library` refuses with `ErrSyncExpired` a token or cursor whose bound is below the `purged_through` read in the same read-only transaction as the page, so that a purge committed between `SyncState` and `ReadSync` cannot let a token miss a tombstone; test with a purge between the two reads (store hook or two-step test). Also: regroup the three horizon HTTP sub-tests under « A token older than a purged tombstone is refused with 410 », `capture.KindNote`/`KindImage` in `editing/edit.go`, remove `minLength: 1` from `ItemPatch.tags.items` (normalisation decides, `invalid-tag`) then `make generate`, D11 says « members sent ».
- [x] 6.2 `assetfs.Dir.AssetFiles` and `store.AssetPaths` with tests (pattern, ignored files, user folders).
- [x] 6.3 `cmd/hippo`: start-up purge and orphan scan before the server listens, `beforeRun` purge of the nightly backup. Tests: « The purge runs at start-up », « The purge runs before the nightly backup », « A failed purge does not stop the backup », « A file left by a crash during a capture is removed », « Unknown files are left alone », « An empty database never empties the assets folder », « A file that cannot be removed is removed at the next start ». Verify they pass.
- [x] 6.4 Docs (doc-keeper): conventions-backend « Fichiers des images » (orphans removed at start-up, deletion order) and « Stockage SQLite » (purge, horizon, maintenance exception to RG-90, design D11b: an item's sequence moves with what its `Item` answers), `docs/spec-v1.md` (model: `sync_sequence.purged_through`, tombstone columns, assets orphan sentence; sync: horizon), runbook NAS if a log line is worth knowing. Verify `make check-docs`.

## 7. Integration checks

- [ ] 7.1 Rebase or merge `main`; check that `00010` is still the next migration number.
- [ ] 7.2 `make check` green.
- [ ] 7.3 `code-reviewer` on the uncommitted diff, no 🛑 nor 🔴 open; then `/opsx:verify`.
- [ ] 7.4 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
