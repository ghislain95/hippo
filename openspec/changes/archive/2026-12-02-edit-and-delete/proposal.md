# Proposal

## Why

The app can read and search items but cannot change them: corrections of the AI's classification, pins, annotations, reading progress and deletion all answer `501`. These three writes are what turns Hippo from a reading list into a second brain (backlog E4-03, E4-04, E4-05), and the offline cache of E5 needs them to replay its queued writes. The 30-day purge of tombstones, postponed by `read-api`, and the cleanup of image files orphaned by a crash during a capture (inherited from E2-04) come with the deletion.

## What Changes

- **E4-03** `PATCH /api/items/{item_id}` applies every member of `ItemPatch`, not only `is_private`: content type, category, tags, pin, annotations, capture note (or note text), privacy, in one transaction, all or nothing.
  - A member absent changes nothing; `null` clears `category_id` (back to À trier), `annotations` and `user_note`.
  - A content type, category or tag set **to a different value** is added to `user_edited` (RG-60); sending the current value records nothing (decision Q1). Moving an item to À trier (`category_id: null`) is a correction too.
  - Tags are given by name, normalised as the AI's (RG-58, `naming.Tag`), duplicates merged, unknown names created; a name still invalid after normalisation answers `400`; an item carries 0 to 5 tags; `[]` removes them all (Q2).
  - A `proposed` category or content type can be chosen without being accepted; an unknown, deleted or another user's category, or an unknown or deleted content type, answers `400` (Q3). Changing the type never queues a reanalysis: the fiche keeps its template (RG-63).
  - `user_note` and `annotations` are trimmed (RG-09); blank becomes `null`; the text of a `note` item cannot be emptied (`400 empty-note`, RG-02). While the item has no analysis, its provisional title follows its new note (RG-26). Nothing is reanalysed (Q4).
  - Privacy keeps its current behaviour (RG-14), including the cancellation of a queued reanalysis, already implemented by `analyze-and-retry`.
  - The `501` for members other than `is_private` is removed.
- **E4-04** `PUT /api/items/{item_id}/progress` records `read_progress` and moves `read_status` by RG-75 on the server (Q5): any position sent moves `to_read` to `in_progress`; a position of 0.95 or more moves it to `read` with `read_at`; a `read` item stays `read` when its position goes back. `read_status` forces `read` or `to_read` only (`in_progress` answers `400`); « non lu » sets the position to 0 and `read_at` to null; a forced status wins over a position sent with it. Same values write nothing. Every write records `read_progress_at`, the date of the last reading write, in `Item` and `ItemSummary`, null until the first write and again after « non lu », so that the app's « Reprendre la lecture » shows the item read most recently (decided by Ghislain on 2 December 2026, asked by the app session; `updated_at` also moves on pins, corrections and reanalyses).
- **E4-05** `DELETE /api/items/{item_id}` deletes for good (RG-79): in one transaction, the item becomes a tombstone (`deleted_at`, new `change_seq`, every content column cleared, normalised URL included, so that capturing the same URL again creates a new item), its tag links, asset rows, extraction attempt and capture identifiers are deleted; **then** its image files are removed from `DATA_DIR/assets` (Q6). A crash between the two leaves orphan files, removed at the next start-up.
  - A capture replayed (same `client_id`) after the deletion of its item creates a new item (Q7, RG-08 made precise with Ghislain on 2 December 2026).
  - Deleting an item that is in tonight's batch or under an immediate analysis is allowed; its result is dropped (`deleted` outcome, already implemented). An item deleted after its submission and before the send of the batch is left out of the send, as a private one is (not implemented today).
  - A `DELETE` of an item already deleted and not purged yet answers `204`, so that a delete replayed by the app's offline queue succeeds; an unknown, purged or another user's item answers `404`.
- **Purge** (Q8): tombstones older than 30 days, in the four synced tables (items, categories, content types, tags), are deleted at start-up and every night just before the nightly backup; a row still referenced by another row is kept. The highest modification sequence purged is recorded (**purge horizon**): a sync token or cursor whose bound is below it answers `410 sync-expired`, so that the app never misses a tombstone (adversarial pass). Image files under `DATA_DIR/assets` with no `assets` row are removed at start-up only, before the server accepts captures.

## Capabilities

### New Capabilities
- `reading-progress`: recording the reading position and moving the read status through `PUT /api/items/{item_id}/progress` (RG-75, RG-76).
- `item-deletion`: deleting an item for good, the tombstone it leaves, its image files, the purge of tombstones after 30 days and the start-up cleanup of orphan image files (RG-79, ADR-0018, ADR-0035).

### Modified Capabilities
- `item-editing`: every `ItemPatch` member is applied; manual corrections (RG-60); tags, category and type validation; note and annotations cleaning; the « 501 until implemented » requirement is removed.
- `item-capture`: a capture replayed after the deletion of its item creates a new item; a link captured again after deletion creates a new item (RG-04, RG-08, RG-79).
- `item-analysis`: an item deleted between its submission and the send of its batch is left out of the send and never put back in the queue (RG-79; found by the adversarial pass: today only private items are dropped).
- `offline-sync`: a token or cursor whose bound is below a purged tombstone answers `410` (purge horizon, ADR-0035).

## Impact

- **Story**: E4-03, E4-04, E4-05 (and the inherited cleanup of E2-04, the purge postponed by E4-09).
- **Rules**: RG-02, RG-04, RG-08, RG-09, RG-12, RG-14, RG-26, RG-58, RG-60, RG-61, RG-63, RG-73, RG-75, RG-76, RG-77, RG-78, RG-79, RG-90, RG-98. **ADR**: ADR-0004, ADR-0018, ADR-0019, ADR-0022, ADR-0035.
- **Business rules to write in `docs/metier.md`** (decided with Ghislain on 2 December 2026): RG-08 made precise (replay after deletion creates a new item); RG-60 made precise (only a real change is a correction; 0 to 5 manual tags); RG-75 made precise (thresholds and forced statuses as above).
- **AI cost**: none. No path of this change calls the AI; a correction or a type change queues nothing.
- **Private items**: no new path to the AI. Privacy edits keep RG-12 and RG-14 as implemented.
- **Persisted data**: deletion removes content for good (RG-79); backups keep it until they expire (RG-98). Tombstones are purged after 30 days. Migration `00010_edit_and_delete.sql` adds the purge horizon to `sync_sequence` and `items.read_progress_at`.
- **API contract**: `updateItem`, `updateReadingProgress`, `deleteItem` amended (descriptions, `400` responses); new problem types `invalid-tag`, `too-many-tags`, `unknown-category`, `unknown-content-type` (400); `empty-note` widened to an edit; `ReadingProgress.read_status` gets its own enum `read`, `to_read`; `Item` and `ItemSummary` get `read_progress_at`; `createItem` and `syncChanges` descriptions (replay after deletion, purge horizon). Version bump of `info.version`.
- **Prompt or fiche schemas**: none.
- **Code**: `internal/store` (edit, progress, deletion, purge), `internal/httpapi` (three handlers, strict body registry), `internal/assetfs` (removal of an item's files, orphan scan), `cmd/hippo` (start-up cleanup, purge before the nightly backup), `internal/naming` reused.
- **App**: none in this change (E5 uses these routes).

User QA: no (no app screen changes; the routes are exercised by integration tests and come into the app with E5).

## Non-goals

- The app screens that call these routes (E5).
- Categories, content types and tags management routes (E4-07, E4-08): they write tombstones later; this change only purges them.
- Automatic reanalysis after a correction or a note edit (RG-63: reanalysis is asked by hand).
- Forcing the fiche template to follow a corrected content type.
- Restoring a deleted item (RG-79: deletion is definitive; only a backup brings it back, RG-98).
- Accepting a proposed category or type by choosing it (review, E4-06).
- Any orphan cleanup while the service runs.
