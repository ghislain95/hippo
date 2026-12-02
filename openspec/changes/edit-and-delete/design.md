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
- `secure_delete`: SQLite frees the pages of deleted content without zeroing them, and FTS5 keeps the tokens of a deleted row until its segments merge. Backups keep deleted items 14 days anyway (RG-98). The purge runs the FTS5 `optimize` command; no `PRAGMA secure_delete` (to confirm with Ghislain, see Open Questions).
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
4. compare each member with the current value: type key, category id (nullable), tag id set, pin, annotations, note, privacy; build `user_edited` by adding `content_type`, `category_id` or `tags` when, and only when, its value changes (Q1); keep the existing order and never duplicate an entry;
5. when the note changes and `analyzed_at IS NULL`, the title is recomputed by `ItemEdit.ProvisionalTitle func(kind string, note *string, createdAt time.Time) string`, a value `editing` passes (built on the capture helpers, D3), so that the rule stays out of the store while the read and the write share one snapshot;
6. nothing changed: commit nothing, return the item; otherwise one `nextChangeSeq`, one `UPDATE items` with every changed column, `replaceItemTags` when the set changed, then `setPrivate`'s path (privacy and `cancelQueuedReanalysis`, D6 of analyze-and-retry) when `is_private` changes; return `itemByID`.

`ItemEdit` carries each member as « absent / value » (and « absent / null / value » for `category_id`, `annotations`, `user_note`). `UpdateItem` no longer calls `SetPrivate`; `SetPrivate` stays for the capture path and its tests. Writing the tags before `items` would reindex FTS twice; the `UPDATE` comes first, then `item_tags` (both triggers fire inside the transaction).

The tags read by the AI's référentiel (`ReferentielTags`) already exclude private items: a tag typed on a private item never reaches the AI (RG-12).

### D3. Capture's title helpers become exported

`capture.NoteTitle(text)` and `capture.ImageTitle(note, capturedAt, loc)` are exported (today `noteTitle`, `imageTitle`). `editing` builds `ProvisionalTitle`: `note` kind → `NoteTitle(text)`; `image` → `ImageTitle(note, created_at, Paris)` (the capture day, not now: adversarial pass, objection 9); `link` → the current title (the note never changes it). « Not analysed yet » is `analyzed_at IS NULL`: a queued reanalysis or a failed item that had a fiche keeps the AI's title.

### D4. Validation in `editing`, errors typed

`editing.ValidationError{Field, Reason}` for the shape (`about:blank`): malformed content type key (pattern of `ContentTypeKey`), `read_status` outside `read`/`to_read`, position outside `[0, 1]` or not finite, `{}`. Business errors are sentinels mapped to problem types: `ErrInvalidTag` → `invalid-tag`, `ErrTooManyTags` → `too-many-tags`, `ErrEmptyNote` → `empty-note`, `store.ErrUnknownCategory` → `unknown-category`, `store.ErrUnknownContentType` → `unknown-content-type`, `store.ErrNotFound` → `404`. Tags: each name goes through `naming.Tag`; an empty result, or one that does not match `^[a-z0-9]+(-[a-z0-9]+)*$` (the pattern of the envelope's tags, RG-58), is `ErrInvalidTag`; duplicates after normalisation are merged; more than `MaxManualTags = 5` distinct names is `ErrTooManyTags` (Q2). The count is after normalisation, so the contract does not declare `maxItems` (a body of 7 names that are 5 tags is valid). Whether a `note` item's text is emptied needs the kind: `editing` passes `RequireNote` semantics to the store as `ErrEmptyNote` checked in the transaction (the store knows the kind), so that no extra read is needed.

`null` for `is_private`, `is_pinned`, `content_type` or `tags` is refused by the strict body middleware, as `is_private` already is: these members are non-nullable in `ItemPatch`, and the registry entry of `updateItem` declares them so.

### D5. Reading progress: a pure function applied in the transaction

`editing.NextReading(current store.Reading, change Change, now time.Time) store.Reading` holds RG-75 (Q5):
- forced `to_read`: status `to_read`, progress 0, `read_at` null, whatever position;
- forced `read`: status `read`, `read_at` kept when already `read`, else now; progress = the sent one, else unchanged;
- position only: progress = sent; `to_read` → `in_progress`; `progress >= 0.95` → `read` with `read_at` now unless already `read`; `read` stays `read`.

`store.UpdateReading(ctx, userID, itemID, func(store.Reading) store.Reading) (Item, error)` reads `read_status`, `read_progress`, `read_at` of the live item in the transaction, calls the function, and writes only when the result differs (a new `change_seq` then). The comparison is on the resulting state, so `{"read_progress": 0}` on a `to_read` item at 0 does write (status changes; objection 8). The forced status uses a new contract schema `ForcedReadStatus` (`read`, `to_read`); `in_progress` is refused by the generated enum check in `editing` (`about:blank`).

### D6. Deletion: tombstone, then rows, then files

`store.DeleteItem(ctx, userID, itemID) (DeletedItem, error)`, one transaction:
1. read the row by `user_id` and `id`, deleted or not: unknown → `ErrNotFound`; already a tombstone → return `{AlreadyDeleted: true}` and write nothing (the handler answers `204`, adversarial pass objection 7);
2. read the asset paths of the item;
3. `UPDATE items` with `deleted_at = updated_at = now`, a new `change_seq`, and every content column cleared: `title = ''`, `search_text = ''`, `user_edited = '[]'`, `url`, `normalized_url`, `site_name`, `user_note`, `content_text`, `fiche_json`, `content_ok`, `content_issue`, `language`, `freshness`, `annotations`, `reading_minutes`, `type_id`, `category_id`, `model`, `prompt_version`, `schema_version`, `envelope_version`, `last_error` to null, `is_pinned = 0`. Kept: `id`, `user_id`, `kind`, `source`, `status`, `batch_id`, `is_private`, `created_at` and the counters, so that `lockItem` still sees a deleted row (`SettledDeleted`) and the NOT NULL and CHECK constraints of `00002_items.sql` hold. Clearing `normalized_url` frees the unique index: a new capture of the URL creates an item (spec item-capture);
4. `DELETE` the rows of `item_tags`, `assets`, `extraction_attempts` and `capture_ids` of the item (by `user_id` and `item_id`). The tombstone comes first, so that `items_fts_tag_ad` finds the item deleted and does not reindex it; `items_fts_au` already removed its index row. Deleting `capture_ids` makes a replay create a new item (Q7).

Then `editing.Delete` removes each file through `AssetRemover.Remove(rel)` (`assetfs.Dir.Remove`, through `os.Root`, a missing file being no error). A failure is logged (`item_id`, `asset_id`, error class) and the answer is still `204`; the file is an orphan, removed at the next start (D9). Order chosen with Ghislain (Q6): a crash can leave a file without row, never a row without file (conventions « Fichiers des images »).

A backup copies the database, then the images (`backup/run.go`): a deletion between the two gives a backup with a live item whose image is missing (`ImagesGone` counter). Accepted, written in the spec-v1 and runbook notes on backups.

### D7. Deleted items stay out of the batch

`DropPrivateFromBatch` takes out `is_private = 1 OR deleted_at IS NOT NULL` before the send. A dropped private item goes back to `extracted` without batch (today's behaviour); a dropped deleted item keeps its tombstone and gets `batch_id = NULL`, nothing else. `submittedItems`, which every put-back uses (`FailBatch`, refused send, reconciliation), filters `deleted_at IS NULL`, so a tombstone is never put back to `extracted`. The pass already removes from the requests the items `DropPrivateFromBatch` drops; the batch is `failed` when none remains (existing code path). Spec item-analysis « A deleted item is never sent to the AI ».

`StartExtractionAttempt` gets an `EXISTS (live item)` guard, so that an extraction selected before a deletion cannot recreate an attempt for a tombstone (objection 3); `WriteExtraction` already refuses a deleted item.

### D8. Purge of tombstones and the purge horizon

Migration `00010_purge_horizon.sql`: `ALTER TABLE sync_sequence ADD COLUMN purged_through INTEGER NOT NULL DEFAULT 0` (an added column with a constant default is allowed on a `STRICT` table). No other schema change; no backfill (nothing is purged yet).

`store.PurgeTombstones(ctx, before time.Time) (PurgeCounts, error)`, one transaction, across every user: the purge is maintenance of the database, like the migrations and the `name_key` backfill; it reads no content and answers nobody (documented exception to RG-90 in the code and in conventions-backend). In this order:
1. items deleted before `before`: delete their `items_fts_rowids` row through the existing `items_fts_ad` trigger (it removes the map row), and any remaining dependant row (none after D6, but the statements are kept for tombstones written by older fixtures); then the items;
2. tags deleted before `before` that no `item_tags` row references;
3. categories deleted before `before` that no item (live or tombstone) and no category references as parent;
4. content types deleted before `before` that no item references;
5. `purged_through = MAX(purged_through, max change_seq of the purged rows)`;
6. when items were purged, `INSERT INTO items_fts(items_fts) VALUES ('optimize')`.

Each step is one statement with `NOT EXISTS` guards, so a referenced tombstone is kept rather than failing a foreign key (objection 3). `before` is `now − 30 × 24 h`, the same retention as tokens.

`store.SyncState` returns `PurgedThrough` with the epoch and the sequence; `library` refuses (`ErrSyncExpired`) a token or cursor whose `bound < PurgedThrough`. A token whose bound is at or above the horizon has seen every purged tombstone's row before its deletion or after; one below may have missed one: `410`, the app syncs everything (spec offline-sync). This removes the race of objection 1 (a deletion committed after a token's `bound_at` but dated before it, or a clock that jumps) without any margin on dates.

Where it runs (Q8): `cmd/hippo` calls `PurgeTombstones` at start-up, after the migrations and before the server listens, and `startBackup` gets a `beforeRun func(ctx context.Context)` hook that runs it just before each nightly backup. A failure is logged at error level (`purge tombstones`, counts and error class) and never stops the start-up nor the backup. The manual `hippo backup` command does not purge (it runs beside the service).

### D9. Orphan image files at start-up

`assetfs.Dir.AssetFiles() ([]string, error)` lists, one level under each user folder, the files whose name matches `^[0-9A-HJKMNP-TV-Z]{26}\.(jpg|png|heic|webp)$` (the names `capture` writes), as `<user_id>/<name>`; everything else (`.DS_Store`, `@eaDir/`, unknown files, `.tmp-*` handled by `RemoveTemps`) is ignored. `store.AssetPaths(ctx) (map[string]bool, error)` returns every `assets.path` of every user (same maintenance exception). `cmd/hippo` (`openAssets`, then after the store is open) removes the listed files not in the map, logs `removed orphan images` with the count, and does nothing but a warning `orphan scan skipped` when the map is empty while files exist (a new or wrong database must never empty the folder, objection 5). It runs only at start-up, before the server accepts captures: a file renamed by a capture whose transaction is not committed yet is never seen (Q8).

### D10. Contract

`api/openapi.yaml`, `info.version` 0.4.0:
- problem catalogue: `invalid-tag`, `too-many-tags`, `unknown-category`, `unknown-content-type` (400); `empty-note` reads « The text of a note is empty (RG-02) », for a capture or an edit;
- `updateItem`: description rewritten (every member, corrections, all or nothing, `null` rules), `400` lists its problem types; the 501 sentence removed; `ItemPatch.tags` description (0 to 5 once normalised);
- `updateReadingProgress`: description (RG-75 rules), `ReadingProgress.read_status` → `ForcedReadStatus`;
- `deleteItem`: description (tombstone, 204 for an item already deleted, 404 unknown, purged or another user's; a 404 or a 400 replayed from the app's queue drops the entry);
- `createItem`: a replay after a deletion creates a new item;
- `syncChanges` and `sync-expired`: a token older than a purged tombstone answers 410.

`make generate` regenerates `api.gen.go`, `openapi.bundled.gen.json` and `app/src/api/schema.gen.ts`; the app's code does not use these routes yet. The strict body registry gets `PUT /api/items/{item_id}/progress` (`ReadingProgress`) and the non-nullable members of `ItemPatch`.

### D11. Logs

`edit item`, `update reading` and `delete item` log at debug the item id and the members changed (names only, never values); `delete item` logs at info the item id, the number of assets and of files not removed. No title, note, annotation, tag name or URL, ever (conventions « Logs »). `purge tombstones` logs counts per table and `purged_through`.

### D12. Packages and files touched

- `internal/editing` (new): `edit.go`, `progress.go`, `delete.go`, tests.
- `internal/store`: `edit.go` (`EditItem`, `ItemEdit`), `reading.go` (`UpdateReading`), `delete.go` (`DeleteItem`, `PurgeTombstones`, `AssetPaths`), `batches.go` (D7), `extraction.go` (D7), `sync.go` (`SyncState.PurgedThrough`), migration `00010_purge_horizon.sql`.
- `internal/library/sync.go`: horizon check.
- `internal/capture`: exported title helpers.
- `internal/assetfs`: `Remove`, `AssetFiles`.
- `internal/httpapi`: `edit.go`, `reading.go` or a new `progress.go`, `delete.go`, `body.go` registry, problem mapping; stubs removed.
- `cmd/hippo`: start-up purge and orphan scan, `beforeRun` of the backup.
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

- `00010_purge_horizon.sql` is additive; the service starts on an existing database with `purged_through = 0`. Check on rebase that `00010` is still the next number on `main` (a gap stops the service on the NAS).
- Rollback: restore a backup (ADR-0039); the column is harmless to an older binary only if the older binary never sees it — goose refuses an unknown higher version, so rollback is by backup, as for every migration.

## Open Questions

- `secure_delete` (Non-Goals): Ghislain to confirm that free pages and backups keeping deleted content until overwritten or expired is acceptable under RG-79. Answering « activate it » adds one pragma to the DSN and its test, without changing the specs or the tasks' order.
