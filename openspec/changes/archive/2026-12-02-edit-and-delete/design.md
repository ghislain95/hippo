# Design

## Context

See proposal.md for the why and the decisions Q1 to Q8 taken with Ghislain on 2 December 2026. State of the code at the start (`main` at `0294ef4`):

- `PATCH /api/items/{item_id}` applies `is_private` only (`internal/httpapi/edit.go`, `store.SetPrivate`); every other member answers `501`. `SetPrivate` and the duplicate merge already cancel a queued reanalysis (`cancelQueuedReanalysis`, analyze-and-retry D6).
- `PUT /progress` and `DELETE` answer `501` (`notImplemented` stubs).
- Nothing writes `deleted_at` yet; `storetest.DeleteItem`, `DeleteCategory`, `DeleteTag`, `DeleteContentType` write tombstones by SQL. The sync already answers tombstones (read-api D11–D13) and accepts a token for 30 days after its `bound_at` (`library/sync.go`, `valid`).
- Items, categories, tags and content types filter `deleted_at IS NULL` everywhere they are read. `itemByNormalizedURL` does not (`store/items.go:436`): its predicate is the one of the unique index `items_user_normalized_url`.
- `DropPrivateFromBatch` (`store/batches.go:380`) and `submittedItems` (`batches.go:270`) do not filter `deleted_at`: an item deleted between submission and send would still be sent and paid, and would be put back in the queue by a failed batch (adversarial pass, objection 2).
- Foreign keys to `items`: `assets`, `item_tags`, `extraction_attempts` (composite `(item_id, user_id)`), `capture_ids` (`item_id` only). `items.category_id`, `items.type_id`, `items.batch_id`, `categories.parent_id` and `item_tags.tag_id` reference the other synced tables. No `ON DELETE` clause anywhere.
- `assetfs` is a leaf imported by `httpapi` and `cmd/hippo` only (conventions « Dépendances entre couches »); `cmd/hippo` removes `.tmp-*` files at start-up (`openAssets`).
- The nightly backup runs from `cmd/hippo/backup.go` (`startBackup`), which has no access to the store; `internal/backup` must not import `database/sql` (depguard `backup-stays-on-the-nas`).

## Goals / Non-Goals

**Goals:**
- One domain package that holds the rules of the three writes, handlers without rules, the store doing each write in one `BEGIN IMMEDIATE` transaction that advances `change_seq` once (conventions « Stockage SQLite »).
- No deleted item ever reaches the AI, the queue, a read, or the dedup and replay lookups.
- A purge that can never make a valid token miss a tombstone.

**Non-Goals:**
- `secure_delete`: SQLite frees the pages of deleted content without zeroing them, and FTS5 keeps the tokens of a deleted row until its segments merge. Backups keep deleted items 14 days anyway (RG-98). The purge runs the FTS5 `optimize` command; no `PRAGMA secure_delete` (confirmed by Ghislain on 2 December 2026, after the merge).
- Batching progress writes: the app (E5) throttles them (RG-76 « toutes les quelques secondes »).

## Decisions

### D1. A domain package `internal/editing`

The rules of the three writes (trimming, tag normalisation and count, empty note, RG-75 thresholds, title recomputation, deletion then file removal) go to a new top-level package `internal/editing`, created by this change (conventions « Organisation »: a domain package is born with its stories). `httpapi` decodes, calls `editing`, maps errors; `editing` calls the store and an `AssetRemover` interface it declares (implemented by `*assetfs.Dir`, wired by `httpapi`, as `capture` does). New depguard rule `editing-knows-no-http`: `editing` imports neither `net/http`, `internal/httpapi` nor `internal/assetfs`.

Alternative rejected: rules in the store, as `SetPrivate`. The store would import `naming` and `capture` and grow rules it cannot test without SQL; `SetPrivate` stays as is and `editing` calls it through the edit.

### D2. One store write per edit, rules passed as values

`store.EditItem(ctx, userID, itemID, store.ItemEdit) (Item, error)` runs one transaction:
1. read the live item (`ErrNotFound`);
2. resolve `ContentType` to a live type by key (`ErrUnknownContentType`) and `CategoryID` to a live category of the user (`ErrUnknownCategory`); `proposed` is accepted (Q3);
3. resolve each tag name (already normalised and checked by `editing`) with `resolveTag`, which creates the missing ones, each with its own `change_seq` (existing behaviour);
4. compare each member with the current value: type key, category id (nullable), tag id set, pin, annotations, note, privacy; build `user_edited` by adding `content_type`, `category` or `tags` when, and only when, its value changes (Q1); keep the existing order and never duplicate an entry. The category entry is `category`, the value of `CorrectedField` in the contract and the one the analysis already honours (`editedCategory`, RG-61), not `category_id` (deviation found at implementation: writing `category_id` would let a reanalysis overwrite the correction);
5. when the note changes and `analyzed_at IS NULL`, the title is recomputed by `ItemEdit.ProvisionalTitle func(kind string, note *string, createdAt time.Time) (string, bool)` (`false` keeps the current title: a link, or a note without text), a value `editing` passes (built on the capture helpers, D3), so that the rule stays out of the store while the read and the write share one snapshot;
6. nothing changed: commit nothing, return the item; otherwise one `nextChangeSeq`, one `UPDATE items` with every changed column, `replaceItemTags` when the set changed, then `setPrivate`'s path (privacy and `cancelQueuedReanalysis`, D6 of analyze-and-retry) when `is_private` changes; return `itemByID`.

`ItemEdit` carries each member as « absent / value » (and « absent / null / value », `store.Change[T]`, for `category_id`, `annotations`, `user_note`). The write is one static `UPDATE` of every editable column with its final value (unchanged ones with the value read), so that no SQL is assembled at run time; privacy goes through that `UPDATE` and `cancelQueuedReanalysis` when the item becomes private. `UpdateItem` no longer calls `SetPrivate`; `SetPrivate` stays for the capture path and its tests. Writing the tags before `items` would reindex FTS twice; the `UPDATE` comes first, then `item_tags` (both triggers fire inside the transaction).

The tags read by the AI's référentiel (`ReferentielTags`) already exclude private items: a tag typed on a private item never reaches the AI (RG-12).

### D3. Capture's title helpers become exported

`capture.NoteTitle(text)` and `capture.ImageTitle(note, capturedAt, loc)` are exported (today `noteTitle`, `imageTitle`). `editing` builds `ProvisionalTitle`: `note` kind → `NoteTitle(text)`; `image` → `ImageTitle(note, created_at, Paris)` (the capture day, not now: adversarial pass, objection 9); `link` → the current title (the note never changes it). « Not analysed yet » is `analyzed_at IS NULL`: a queued reanalysis or a failed item that had a fiche keeps the AI's title.

### D4. Validation in `editing`, errors typed

`editing.ValidationError{Field, Reason}` for the shape (`about:blank`): malformed content type key (pattern of `ContentTypeKey`), `read_status` outside `read`/`to_read`, position outside `[0, 1]` or not finite, `{}`. Business errors are sentinels mapped to problem types: `ErrInvalidTag` → `invalid-tag`, `ErrTooManyTags` → `too-many-tags`, `ErrEmptyNote` → `empty-note`, `store.ErrUnknownCategory` → `unknown-category`, `store.ErrUnknownContentType` → `unknown-content-type`, `store.ErrNotFound` → `404`. Tags: each name goes through `naming.Tag`; an empty result, or one that does not match `^[a-z0-9]+(-[a-z0-9]+)*$` (the pattern of the envelope's tags, RG-58), is `ErrInvalidTag`; duplicates after normalisation are merged; more than `MaxManualTags = 5` distinct names is `ErrTooManyTags` (Q2). The count is after normalisation, so the contract does not declare `maxItems` (a body of 7 names that are 5 tags is valid). Whether a `note` item's text is emptied needs the kind: the store checks it in the transaction and returns `store.ErrEmptyNote` (`editing.ErrEmptyNote` is the same value) (the store knows the kind), so that no extra read is needed.

`null` for `is_private`, `is_pinned`, `content_type` or `tags` is refused by the strict body middleware, as `is_private` already is: these members are non-nullable in `ItemPatch`, and the registry entry of `updateItem` declares them so.

### D5. Reading progress: a pure function applied in the transaction

`editing.NextReading(current store.Reading, change Change, now time.Time) store.Reading` holds RG-75 (Q5):
- forced `to_read`: status `to_read`, progress 0, `read_at` null, whatever position;
- forced `read`: status `read`, `read_at` kept when already `read`, else now; progress = the sent one, else unchanged;
- position only: progress = sent; `to_read` → `in_progress`; `progress >= 0.95` → `read` with `read_at` now unless already `read`; `read` stays `read`.

`store.Reading` also carries `read_progress_at` (added after the framing, decision of Ghislain relayed by the app session on 2 December 2026: the app's « Reprendre la lecture » needs the item read most recently, and `updated_at` moves on every write): `NextReading` sets it to now when the status or the position changes, to null on a forced `to_read`, and keeps it otherwise. Only `UpdateReading` writes it; the reanalysis (RG-62), `EditItem` and `DeleteItem` (cleared with the content) never touch it otherwise.

`store.UpdateReading(ctx, userID, itemID, func(store.Reading) store.Reading) (Item, error)` reads `read_status`, `read_progress`, `read_at`, `read_progress_at` of the live item in the transaction, calls the function, and writes only when the result differs (a new `change_seq` then). The comparison is on the resulting state, so `{"read_progress": 0}` on a `to_read` item at 0 does write (status changes; objection 8). The forced status uses a new contract schema `ForcedReadStatus` (`read`, `to_read`); `in_progress` is refused by the generated enum check in `editing` (`about:blank`).

Deviations found at implementation: the function `UpdateReading` takes is `func(current store.Reading, now time.Time) store.Reading`, the store passing its own clock, as `NoteMerge` and `ProvisionalTitle` do, so that `read_at`, `read_progress_at` and `updated_at` share one clock reading; the write the user sent is `editing.Progress` (`Position`, `Status`), not `Change`, a name `store.Change[T]` already holds; the store function lives in `store/progress.go`, `store/reading.go` being the list and the search. `read_progress` is declared `format: double` in `Item`, `ItemSummary` and `ReadingProgress` (review of slice 1): the generated type is a `float64`, so `0.95` reaches `NextReading` as `0.95` and the handler converts nothing (a first version took a `float32` back to its shortest decimal). Dates compare at the stored precision (`TimeLayout`).

### D6. Deletion: tombstone, then rows, then files

`store.DeleteItem(ctx, userID, itemID) (DeletedItem, error)`, one transaction:
1. read the row by `user_id` and `id`, deleted or not: unknown → `ErrNotFound`; already a tombstone → return `{AlreadyDeleted: true}` and write nothing (the handler answers `204`, adversarial pass objection 7);
2. read the asset paths of the item;
3. `UPDATE items` with `deleted_at = updated_at = now`, a new `change_seq`, and every content column cleared: `title = ''`, `search_text = ''`, `user_edited = '[]'`, `url`, `normalized_url`, `site_name`, `user_note`, `content_text`, `fiche_json`, `content_ok`, `content_issue`, `language`, `freshness`, `annotations`, `reading_minutes`, `type_id`, `category_id`, `model`, `prompt_version`, `schema_version`, `envelope_version`, `last_error` to null, `is_pinned = 0`. Kept: `id`, `user_id`, `kind`, `source`, `status`, `batch_id`, `is_private`, `created_at` and the counters, so that `lockItem` still sees a deleted row (`SettledDeleted`) and the NOT NULL and CHECK constraints of `00002_items.sql` hold. Clearing `normalized_url` frees the unique index: a new capture of the URL creates an item (spec item-capture);
4. `DELETE` the rows of `item_tags`, `assets`, `extraction_attempts` and `capture_ids` of the item (by `user_id` and `item_id`). The tombstone comes first, so that `items_fts_tag_ad` finds the item deleted and does not reindex it; `items_fts_au` already removed its index row. Deleting `capture_ids` makes a replay create a new item (Q7).

Then `editing.Delete` removes each file through `AssetRemover.Remove(rel)` (`assetfs.Dir.Remove`, through `os.Root`, a missing file being no error). A failure is logged (`item_id`, `asset_id`, error class) and the answer is still `204`; the file is an orphan, removed at the next start (D9). Order chosen with Ghislain (Q6): a crash can leave a file without row, never a row without file (conventions « Fichiers des images »).

Deviations found at implementation: `DeletedItem` is `{AlreadyDeleted bool; Assets []Asset}`, the asset rows deleted, whose `Path` the caller removes; `read_progress_at` is cleared with the content (D5), `read_status`, `read_progress` and `read_at` are kept (they are no content). `editing.Delete(ctx, userID, itemID, files AssetRemover)` receives the remover per call: `httpapi` passes its `*assetfs.Dir`, as it passes the upload to `capture`, so `editing.NewService` and `cmd/hippo` are unchanged. A file not removed logs a warning `delete item: file not removed` (`item_id`, `asset_id`, the error of `assetfs`, which names no file); every deletion logs `delete item` at info with `assets` and `files_not_removed`; a repeated delete logs at debug only.

A backup copies the database, then the images (`backup/run.go`): a deletion between the two gives a backup with a live item whose image is missing (`ImagesGone` counter). Accepted, written in the spec-v1 and runbook notes on backups.

### D7. Deleted items stay out of the batch

`DropPrivateFromBatch` takes out `is_private = 1 OR deleted_at IS NOT NULL` before the send. A dropped private item goes back to `extracted` without batch (today's behaviour); a dropped deleted item keeps its tombstone and gets `batch_id = NULL`, nothing else. `submittedItems`, which every put-back uses (`FailBatch`, refused send, reconciliation), filters `deleted_at IS NULL`, so a tombstone is never put back to `extracted`. The pass already removes from the requests the items `DropPrivateFromBatch` drops; the batch is `failed` when none remains (existing code path). Spec item-analysis « A deleted item is never sent to the AI ».

`StartExtractionAttempt` gets an `EXISTS (live item)` guard, so that an extraction selected before a deletion cannot recreate an attempt for a tombstone (objection 3); `WriteExtraction` already refuses a deleted item.

Deviations found at implementation: a dropped tombstone keeps its `status` (`submitted`) and its `change_seq`, only `batch_id` becomes NULL (« nothing else »: the sync answers nothing new for it), and `cancelQueuedReanalysis` runs on the private items only. `StartExtractionAttempt` answers `ErrNotFound` when no live item of the user matches (another user's, unknown or deleted), in place of the unexported error it had for another user's row; the extraction worker logs `extraction skipped: item deleted` (`item_id`) at debug for it and moves on to the next item, any other error staying at error level. The pass keeps the outcome `private_after_submit` for a round that leaves out private or deleted items (its log message now says « made private or deleted »): `docs/spec-v1.md` (logs of the pass) names private items only, to align by doc-keeper.

### D8. Purge of tombstones and the purge horizon

Migration `00010_edit_and_delete.sql`: `ALTER TABLE sync_sequence ADD COLUMN purged_through INTEGER NOT NULL DEFAULT 0` (an added column with a constant default is allowed on a `STRICT` table) and `ALTER TABLE items ADD COLUMN read_progress_at TEXT` (D5). No backfill: nothing is purged yet, and no reading date was ever recorded.

`store.PurgeTombstones(ctx, before time.Time) (PurgeCounts, error)`, one transaction, across every user: the purge is maintenance of the database, like the migrations and the `name_key` backfill; it reads no content and answers nobody (documented exception to RG-90 in the code and in conventions-backend). In this order:
1. items deleted before `before`: delete their `items_fts_rowids` row through the existing `items_fts_ad` trigger (it removes the map row), and any remaining dependant row (none after D6, but the statements are kept for tombstones written by older fixtures); then the items;
2. tags deleted before `before` that no `item_tags` row references;
3. categories deleted before `before` that no item (live or tombstone) and no category references as parent;
4. content types deleted before `before` that no item references;
5. `purged_through = MAX(purged_through, max change_seq of the purged rows)`;
6. when items were purged, `INSERT INTO items_fts(items_fts) VALUES ('optimize')`.

Each step is one statement with `NOT EXISTS` guards, so a referenced tombstone is kept rather than failing a foreign key (objection 3). `before` is `now − 30 × 24 h`, the same retention as tokens.

Deviations found at implementation: the retention is `store.TombstoneRetention`, which `cmd/hippo` subtracts from its clock; each step is a `DELETE … RETURNING change_seq`, which gives the count and the highest sequence in one statement; the category step runs again until it deletes nothing, so that a deleted parent whose deleted subcategory goes in the same purge is not kept until the next night; `items.category_id` and `capture_ids.item_id` reference the id alone, so their guards and deletes match the id alone; the horizon is raised by `raisePurgeHorizon` in `store/sequence.go`, beside `nextChangeSeq`, and never touches `value`; a purge that removes nothing rolls back and writes nothing (no `optimize`, no horizon write). `PurgeCounts` returns the four counts and `purged_through` after the purge.

The horizon is checked in the snapshot that reads the page (review of slice 1): `ReadSync` reads `value` and `purged_through` in the first statement of its read-only transaction and returns `SyncPage.PurgedThrough`; `library` refuses the token and the cursor whose bound is below it, after the page is read and before answering it. A purge committed between `SyncState` and `ReadSync` therefore cannot let a token miss a tombstone (test with a store whose `SyncState` runs a purge before returning). `SyncState` no longer carries the horizon: it answers the epoch and the sequence, checked before the page as before.

`store.ReadSync` returns `SyncPage.PurgedThrough`, read in the snapshot of the page (deviation, review of slice 1); `library` refuses (`ErrSyncExpired`) a token or cursor whose `bound < PurgedThrough`. A token whose bound is at or above the horizon has seen every purged tombstone's row before its deletion or after; one below may have missed one: `410`, the app syncs everything (spec offline-sync). This removes the race of objection 1 (a deletion committed after a token's `bound_at` but dated before it, or a clock that jumps) without any margin on dates.

Where it runs (Q8): `cmd/hippo` calls `PurgeTombstones` at start-up, after the migrations and before the server listens, and `startBackup` gets a `BeforeRun func(ctx context.Context)` hook (a field of `backupOptions`) that runs it just before each nightly backup. A failure is logged at error level (`purge tombstones`, counts and error class) and never stops the start-up nor the backup. The manual `hippo backup` command does not purge (it runs beside the service).

### D9. Orphan image files at start-up

`assetfs.Dir.AssetFiles() ([]string, error)` lists, one level under each user folder, the files whose name matches `^[0-9A-HJKMNP-TV-Z]{26}\.(jpg|png|heic|webp)$` (the names `capture` writes), as `<user_id>/<name>`; everything else (`.DS_Store`, `@eaDir/`, unknown files, `.tmp-*` handled by `RemoveTemps`) is ignored. `store.AssetPaths(ctx) (map[string]bool, error)` returns every `assets.path` of every user (same maintenance exception). `cmd/hippo` (`openAssets`, then after the store is open) removes the listed files not in the map, logs `removed orphan images` with the count, and does nothing but a warning `orphan scan skipped` when the map is empty while files exist (a new or wrong database must never empty the folder, objection 5). It runs only at start-up, before the server accepts captures: a file renamed by a capture whose transaction is not committed yet is never seen (Q8).

Deviations found at implementation: `AssetFiles` reads only the top folders named as a ULID (the user ids), and lists regular files only: a symbolic link, a folder named as an asset, a top-level `@eaDir` are left out (the pattern is checked against capture by a capture test that lists every format it stores). The scan runs after the start-up purge, which may drop the asset rows of old tombstones. A failure to list the folder or to read the paths logs `orphan scan failed` at error level and removes nothing; a file that cannot be removed is counted in a warning `orphan images not removed` (`count`, the error of `assetfs`, which names no file); none of them stops the start-up. The guard counts the files named as an asset: when the only image of the database was deleted and its file could not be removed, the file stays until another asset exists (accepted: the guard protects the folder first).

### D10. Contract

`api/openapi.yaml`, `info.version` 0.4.0:
- problem catalogue: `invalid-tag`, `too-many-tags`, `unknown-category`, `unknown-content-type` (400); `empty-note` reads « The text of a note is empty (RG-02) », for a capture or an edit;
- `updateItem`: description rewritten (every member, corrections, all or nothing, `null` rules), `400` lists its problem types; the 501 sentence removed; `ItemPatch.tags` description (0 to 5 once normalised), its items without `minLength` (an empty name is the normalisation's `invalid-tag`, review of slice 1);
- `updateReadingProgress`: description (RG-75 rules), `ReadingProgress.read_status` → `ForcedReadStatus`;
- `deleteItem`: description (tombstone, 204 for an item already deleted, 404 unknown, purged or another user's; a 404 replayed from the app's queue drops the entry);
- `createItem`: a replay after a deletion creates a new item;
- `syncChanges` and `sync-expired`: a token older than a purged tombstone answers 410;
- `Item` and `ItemSummary`: `read_progress_at` (`[string, "null"]`, `date-time`, required), D5.

`make generate` regenerates `api.gen.go`, `openapi.bundled.gen.json` and `app/src/api/schema.gen.ts`; the app's code does not use these routes yet. The strict body registry gets `PUT /api/items/{item_id}/progress` (`ReadingProgress`) and the non-nullable members of `ItemPatch`.

### D11. Logs

`edit item` and `update reading` log at debug the item id and the members sent (names only, never values; a member sent with the current value is listed too, the comparison being the store's); `delete item` logs at info the item id, the number of assets and of files not removed (at debug for an item already deleted), and `delete item: file not removed` at warn with the item and asset ids. No title, note, annotation, tag name or URL, ever (conventions « Logs »). `purge tombstones` logs counts per table and `purged_through` at info (at start-up and before each nightly backup), or the error at error level. The orphan scan logs `removed orphan images` (`count`) at info, `orphan scan skipped` (`reason`, `files`) and `orphan images not removed` (`count`, `error`) at warn, `orphan scan failed` (`error`) at error.

### D11b. An item's sequence moves with what its `Item` answers

The app's offline copy keeps an item as its last sync answered it. Every write that changes what an `Item` answers (its `tag_ids`, `category_id`, `content_type`, assets, reading state) advances that item's own `change_seq` in the same transaction. In this change: `EditItem` (tags, category, type), `UpdateReading`, `DeleteItem`. The purge only removes tombstones no row references, so it changes no live `Item`. The merges and moves of E4-07 and E4-08 (RG-72, RG-74) must do the same; a tag rename does not, `tag_ids` being unchanged. Written in conventions-backend « Stockage SQLite » (task 6.4).

### D12. Packages and files touched

- `internal/editing` (new): `edit.go`, `progress.go`, `delete.go`, tests.
- `internal/store`: `edit.go` (`EditItem`, `ItemEdit`), `progress.go` (`UpdateReading`, `Reading`; D5), `delete.go` (`DeleteItem`, `PurgeTombstones`, `AssetPaths`), `batches.go` (D7), `extraction.go` (D7), `sync.go` (`SyncPage.PurgedThrough`, D8), `items.go` and the list summary (`read_progress_at`), migration `00010_edit_and_delete.sql`.
- `internal/library/sync.go`: horizon check.
- `internal/capture`: exported title helpers.
- `internal/assetfs`: `Remove`, `AssetFiles`.
- `internal/httpapi`: `edit.go`, `progress.go`, `delete.go`, `body.go` registry, problem mapping; stubs removed.
- `cmd/hippo`: start-up purge and orphan scan (`maintenance.go`), `BeforeRun` of the backup.
- `.golangci.yml`: rule `editing-knows-no-http`.
- No prompt nor fiche schema change; no app change except the regenerated types.

### D13. Guarantees on the paths touched

- **RG-90**: every new store function filters `user_id` from the authenticated context, except `PurgeTombstones` and `AssetPaths`, maintenance across users with no answer to a client (D8, D9). `isolation_test.go` gains the three routes: another user's item answers `404` and is unchanged; another user's category is refused (`400 unknown-category`).
- **RG-12**: no new path to the AI. D7 closes the deleted-item window; the existing private-item tests are untouched; a test proves a deleted item's content never reaches the fake `Analyzer`.
- **RG-81**: no send, no budget check needed.
- **RG-61**: the store's `user_edited` is what the batch and the immediate analysis already honour (`lockItem` rereads it in the transaction); a test drives the correction through `PATCH` then a reanalysis.

## Risks / Trade-offs

- [Every progress save is a sync row] → `change_seq` is an int64; the app throttles (RG-76). A position equal to the stored one writes nothing.
- [A deletion during a backup leaves a backup item without its image] → counted in `ImagesGone`, accepted, documented.
- [The orphan scan relies on the file naming of `capture`] → the pattern is a constant shared with the capture path's test; a renamed scheme would leave files, never remove referenced ones.
- [`optimize` rewrites the whole FTS index each night something is purged] → V1 size (thousands of items), milliseconds; revisit with E4-12.
- [A token below the horizon after a purge forces a full sync] → only for a token issued before a deletion purged 30 days later, i.e. an app silent for about 30 days, which already resyncs.

## Migration Plan

- `00010_edit_and_delete.sql` is additive; the service starts on an existing database with `purged_through = 0`. Check on rebase that `00010` is still the next number on `main` (a gap stops the service on the NAS).
- Rollback: restore a backup (ADR-0039); the column is harmless to an older binary only if the older binary never sees it — goose refuses an unknown higher version, so rollback is by backup, as for every migration.

## Open Questions

- Resolved on 2 December 2026, after the merge: Ghislain keeps `secure_delete` off. `secure_delete` (Non-Goals): Ghislain to confirm that free pages and backups keeping deleted content until overwritten or expired is acceptable under RG-79. Answering « activate it » adds one pragma to the DSN and its test, without changing the specs or the tasks' order.
