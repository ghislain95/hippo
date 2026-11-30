# Design

## Context

See proposal.md for the motivation and the decisions taken with Ghislain on 2026-11-30 (search matching and order, pinned items, database epoch, shared content types). This design settles how they are built, including the points of the adversarial pass; the specs (`specs/item-reading`, `specs/offline-sync`, `specs/backup`, `specs/api-conventions`) give the observable behaviour.

Current state that shapes the approach:

- `GET /api/items`, `GET /api/items/{item_id}` and `GET /api/sync` answer `501` from the stubs of `backend/internal/httpapi/stubs.go`; `operations_test.go` sweeps every operation outside `implementedOperations`, and the api-conventions scenario « Declared route not implemented yet » uses `GET /api/items`.
- `store.Open` opens one pool with `_txlock=immediate` (`backend/internal/store/store.go`, `dsn`): every `BeginTx` without options is a `BEGIN IMMEDIATE`, which takes the write lock. The driver begins a plain deferred `begin` when `TxOptions.ReadOnly` is set (`modernc.org/sqlite@v1.62.0/tx.go:26-29`).
- Every write of a synced row calls `nextChangeSeq` inside its `BEGIN IMMEDIATE` transaction (`backend/internal/store/sequence.go`); `storetest.writeSynced` and migration `00006` advance `sync_sequence` the same way, by SQL. `change_seq` is not declared unique.
- `store.Item` / `itemByID` read one item, then its assets and tags in two more queries (`withAssetsAndTags`); `httpapi.itemFromStore` maps it to the contract and fails with `errStoredItem` on an unreadable fiche (`items.go`, apply-batch-results D13); `UpdateItem` answers `404` for any `item_id` the store does not find, a malformed one included (the generated code does not check `pattern`, `docs/dev/conventions-backend.md` « Contrat d'API »).
- `items` is a rowid table with a `TEXT` primary key (`00002_items.sql`); `items.category_id` references `categories (id)` only, without `user_id` (`00006_analysis.sql`). Tags: `tags`, `item_tags` (`00007_results.sql`), tag names normalised (RG-58). Content types are shared, read without `user_id` (ADR-0022). Categories have a nullable `color` and the 24 starting ones have none.
- `search_text` is written by the analysis since E3-05; nothing indexes it yet (`docs/spec-v1.md` announces `items_fts`).
- `store.Snapshot` copies the database by `VACUUM INTO` on a read-only connection, syncs the copy, then reads its migration version (`backend/internal/store/snapshot.go`); `backup.Run` then measures the copy (`backend/internal/backup/run.go:212-224`). It is the only caller (`graphify`, `rg`).
- No writer sets `deleted_at` yet (E4-05, E4-07, E4-08); `storetest` has `DeleteItem`, `DeleteCategory`, `DeleteTag`.
- Bundled SQLite: 3.54.1 (`modernc.org/sqlite@v1.62.0/lib/sqlite.go:4562`), built with `SQLITE_ENABLE_FTS5` (header of `lib/sqlite_linux_amd64.go`); `contentless_delete` is present (`lib/sqlite_g_0000000000000280.go:4028`).

## Goals / Non-Goals

**Goals:**

- Reads never take the write lock: the nightly batch, a capture and the follow-up never wait for a list or a sync.
- One query per table and per page, whatever the page size (no query per item).
- The search index stays exact by construction (triggers in the database), survives every backup and restore, and never touches the modification sequence.
- No user text ever reaches FTS5 as syntax, a log line or a problem body.

**Non-Goals:**

- The app's cache and screens (E5-03, E5-04): the contract tells the app what to do with `410` and with the last page.
- A purge of tombstones and a purge-horizon expiry (E4-05): no tombstone is written by the service today.
- Snippets or highlights of search results: `ItemSummary` has no member for them.
- A per-user content type (ADR-0022) and per-user search statistics (Risks).

## Vocabulary

Terms this change introduces or makes precise; `doc-keeper` adds them to `docs/glossary.md` in the group that first uses them.

| Term | Code | Meaning |
| --- | --- | --- |
| **Époque de la base** | table `database_epoch`, `epoch` in a sync token | A random value that names one life of the database. Written by the migration; every backup writes a new one into its copy, never into the live database. A sync token or cursor of another epoch is refused (`410`): after a restore, the app resyncs everything (RG-98). Not to be confused with the Unix epoch. |
| **Index de recherche** | `items_fts`, `items_fts_rowids` | The FTS5 index of the full-text search (« Recherche plein texte »): title, search text, capture note, annotations and tag names of each live item, kept current by triggers. |
| **Borne de synchronisation** | `bound` in a sync cursor and token | The value of the modification sequence fixed by the first page of a sync: its pages answer rows up to it only; the next sync starts after it. |
| **Curseur** | `cursor`, `next_cursor` | Already in the contract; made precise: a list cursor is bound to the filters and `q` of its request, a sync cursor to its `sync_token`. Both are opaque and versioned. |

## Packages, contracts and artefacts touched

| Where | Change |
| --- | --- |
| `api/openapi.yaml` | descriptions of `listItems` (its parameters included), `getItem`, `syncChanges`, `ItemPage.next_cursor`, `SyncPage`, the `sync-expired` row of the problem catalogue; `info.version` 0.2.0 → 0.3.0; no operation, parameter or component schema added or removed (D18); `make generate` |
| `internal/store` | migration `00008_reading.sql` (D1–D3, D14); new `reading.go` (list, search, bulk item loading, D4–D9), `sync.go` (sync state and pages, D11–D12), `epoch.go` (D14); `snapshot.go` stamps the copy (D14); `items.go`: `Item` reads in a read-only transaction (D9) |
| `internal/store/storetest` | helpers for states no store function writes yet: pin, annotations, category of an item, content type of an item, reading status, category colour, title, search text, tag renamed, tag detached, content type deleted, proposed type for an item, `created_at` of an item, search index dropped; a read of `items_fts` rowids and of the epoch of a database file; an SQL write that does not advance the sequence, for the trigger tests only; a database stopped at migration 7 with its rows (`SeedBeforeSearch`, shared by the store and the HTTP test of « Items captured before the search existed are found ») and a store opened on an existing file (`OpenAt`: a service started on that database, or restarted) |
| `internal/library` (new domain package, planned by `docs/dev/conventions-backend.md` « Organisation ») | `List`, `Item`, `Sync`: validation of what the generated code does not check, words of `q`, list cursor, sync token and cursor, expiry rules, default category colour (D4, D6, D8, D13, D17) |
| `internal/httpapi` | `ListItems`, `GetItem`, `SyncChanges` in `reading.go` and `sync.go`; the three stubs removed; `itemSummaryFromStore`; `Options.Library`; `operations_test.go` `implementedOperations` |
| `internal/backup` | none in code: `store.Snapshot` stamps the copy before `Run` measures it; new tests only |
| `cmd/hippo` | builds `library.Service` with the store and `time.Now`, passes it to `httpapi` |
| `backend/.golangci.yml` | depguard `library-knows-no-http`: `internal/library` imports neither `net/http` nor `internal/httpapi` (conventions « Dépendances entre couches ») |
| app | none (generated TS types only: descriptions) |

- **API contract**: descriptions only (D18). `make generate` refreshes `api/openapi.bundled.gen.json`, `api.gen.go` and `schema.gen.ts`.
- **Migration**: yes, one new file `00008_reading.sql`; no existing migration is edited.
- **Prompt and fiche schemas**: unchanged; no `/eval-prompt` run. The index reads `search_text` as the analysis already writes it.
- **New dependency**: none (FTS5 is in the driver).
- **New ADR**: none. ADR-0035 already makes the token opaque and `410 sync-expired` the resync signal; this change adds when it fires (epoch, sequence ahead, unknown version), which a token version can change again. ADR-0039 keeps « a backup never writes the live database »: only the copy is written.

## Decisions

### D1. `items_fts`: a contentless FTS5 table with its own rowid map

```sql
-- One row per item, live or deleted, created with the item and removed with it. Its INTEGER
-- PRIMARY KEY is the rowid of the item's row in items_fts: VACUUM, VACUUM INTO and a table
-- rebuild keep it, unlike the implicit rowid of items.
CREATE TABLE items_fts_rowids (
    fts_rowid INTEGER PRIMARY KEY,
    item_id   TEXT NOT NULL UNIQUE
) STRICT;

CREATE VIRTUAL TABLE items_fts USING fts5(
    title, search_text, user_note, annotations, tags,
    content = '', contentless_delete = 1,
    tokenize = 'unicode61 remove_diacritics 2'
);
```

- **Contentless** (`content = ''`) with `contentless_delete = 1`: the index keeps the tokens and the column sizes bm25 needs, not a second copy of the text; rows can be deleted by rowid (SQLite ≥ 3.43; https://sqlite.org/fts5.html § 4.4.3 « Contentless-Delete Tables »). Nothing reads the text back from the index: the API answers from `items`. An `items_fts` row exists **exactly** for each live item, under the `fts_rowid` of its map row (invariant tested, D2).
- **Rowid map** instead of `items.rowid`: `items` has a `TEXT` primary key, so its rowid is implicit, and « VACUUM may change the ROWIDs of entries in any tables that do not have an explicit INTEGER PRIMARY KEY » (https://sqlite.org/lang_vacuum.html; `VACUUM INTO` builds the copy the same way). Every backup is a `VACUUM INTO`: an index keyed on `items.rowid` could point to the wrong items after a restore. `items_fts_rowids.fts_rowid` is an explicit `INTEGER PRIMARY KEY`, kept by every copy. Test: « A restored backup is searchable as before » plus a store test that searches a `VACUUM INTO` copy.
- **No `user_id`** in either table: they are index structures of `items`, never read alone; every search joins `items` and filters `items.user_id` (D7).
- Tokenizer `unicode61 remove_diacritics 2`: case folding and accent removal for the index and the query alike (ADR-0024, spec-v1; https://sqlite.org/fts5.html § 4.3.1). Ligatures are not folded (`oe` does not find « œuf », Risks).
- **No `prefix` option** (`prefix = '2 3'` considered): a prefix query without a prefix index scans the term range of the b-tree, which at V1 scale (a few thousand items) is a few milliseconds; a prefix index would add one index entry per token and per prefix length (roughly doubling the index for two lengths) for a gain no one can see. A later migration can add it, rebuilding the table from the same fill query (D3).
- Rejected: an external-content table (`content = 'items'`): the `tags` column comes from a join, and a view as external content needs the old values on every delete, which the tag triggers would have to rebuild before the change; a normal FTS5 table: a second copy of every searched text, for nothing read back.

### D2. Triggers keep the index exact, never the sequence

Every trigger body is SQL only, in `-- +goose StatementBegin` / `StatementEnd` (goose splits on `;` otherwise: `pressly/goose/v3@v3.29.0/internal/sqlparser/parser.go:101`). A **refresh** of item X is: delete X's `items_fts` row if X was live; insert it again, from `items` and its live tags, if X is live now. The tags column is `(SELECT group_concat(t.name, ' ') FROM item_tags it JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id WHERE it.item_id = X AND it.user_id = items.user_id AND t.deleted_at IS NULL)`; `NULL` columns are indexed as empty.

| Trigger | Fires | Does |
| --- | --- | --- |
| `items_fts_ai` | `AFTER INSERT ON items` | insert the map row; index the item if live |
| `items_fts_au` | `AFTER UPDATE OF title, search_text, user_note, annotations, deleted_at ON items` `WHEN OLD.title IS NOT NEW.title OR OLD.search_text IS NOT NEW.search_text OR OLD.user_note IS NOT NEW.user_note OR OLD.annotations IS NOT NEW.annotations OR (OLD.deleted_at IS NULL) <> (NEW.deleted_at IS NULL)` | delete the row when `OLD.deleted_at IS NULL`; insert it when `NEW.deleted_at IS NULL` |
| `items_fts_ad` | `AFTER DELETE ON items` | delete the row when `OLD.deleted_at IS NULL`; delete the map row (E4-05's purge) |
| `items_fts_tag_ai`, `items_fts_tag_ad` | `AFTER INSERT` / `AFTER DELETE ON item_tags` | refresh the item, if live |
| `items_fts_tag_au` | `AFTER UPDATE ON item_tags` | refresh the old and the new item (no writer updates `item_tags` today; cheap insurance) |
| `items_fts_tags_au` | `AFTER UPDATE OF name, deleted_at ON tags` `WHEN OLD.name IS NOT NEW.name OR (OLD.deleted_at IS NULL) <> (NEW.deleted_at IS NULL)` | refresh every live item carrying the tag, set-based (`rowid IN (SELECT … FROM item_tags JOIN items_fts_rowids …)`) |

- The `WHEN` clauses keep a write that changes nothing searched (status, privacy, read progress, `updated_at`) from touching the index: the nightly batch and the follow-up write `items` often.
- **No trigger reads or writes `sync_sequence` or `change_seq`**: the index is not synced, and `nextChangeSeq` stays the only writer of the sequence (`docs/dev/conventions-backend.md` « Stockage SQLite », updated to say the index triggers are the only triggers and why they are allowed). Store test: SQL writes of each kind (title, search text, note, annotations, deletion, tag attached, detached, renamed, deleted), done without advancing the sequence, leave `sync_sequence.value` and every `change_seq` unchanged.
- **Invariant test** (store): after a scripted series of writes, `SELECT rowid FROM items_fts` (rowids are readable from a contentless table) equals the `fts_rowid` of the live items, and `INSERT INTO items_fts(items_fts) VALUES ('integrity-check')` passes.
- Cost: a refresh is a delete and an insert in the index, inside the writer's own transaction; a tag replacement of N tags refreshes N + 1 times (≤ 10 tags per item). Negligible next to the network time of a batch.

### D3. Migration `00008_reading.sql`

In order, in goose's transaction:

1. `items_fts_rowids` and `items_fts` (D1).
2. Fill: one map row per item (deleted ones included, ordered by `id`), then one `items_fts` row per live item with its live tags, by the same projection as the triggers.
3. The triggers (D2), after the fill, so the fill is not indexed twice.
4. `database_epoch` and its random value (D14).
5. Read indexes (D7): `CREATE INDEX items_user_created ON items (user_id, created_at, id) WHERE deleted_at IS NULL;` and `CREATE INDEX items_user_category ON items (user_id, category_id);`.

No `change_seq` is advanced: nothing synced changes. Test « Items captured before the search existed are found »: `storetest.CreateAtVersion(7)`, rows written by SQL at that version, then `store.Open`.

### D4. Words of `q` and the FTS5 expression

- `library` trims `q` and splits it on Unicode white space (`strings.Fields`). A word is **searchable** when it holds at least one letter or digit (`unicode.IsLetter`, `unicode.IsNumber`), the characters `unicode61` keeps as tokens; other words are dropped. No searchable word → empty page, `next_cursor` null, without querying the store (spec « A query without searchable word answers an empty page »). `q` empty before trimming → `400` (`minLength: 1`).
- `store` alone writes FTS5 syntax: each word becomes a string `"` + word with every `"` doubled + `"`, followed by `*`; words are joined by a space, FTS5's implicit `AND` (https://sqlite.org/fts5.html § 3.1 « strings », § 3.3 « prefix queries », § 3.6 implicit AND). The expression is bound as a parameter: `items_fts MATCH ?`. Consequences, all in the specs: `OR`, `NEAR`, `NOT`, `AND`, `*`, `:`, `(`, `-`, `+` are characters of a string; a word that splits into several tokens (`spring-boot`, `title:citron`) is a phrase whose last token is a prefix: its parts must follow each other, which is how a hyphenated tag is found; `c++` is the prefix `c`.
- Rejected: stripping punctuation in Go (it would duplicate the tokenizer, and miss its rules); FTS5's own query syntax (the user would have to learn it, and a stray quote would error).
- Verified during implementation (store test `TestSearchWordWithoutToken`, HTTP sub-test « a word the tokenizer keeps nothing of is ignored, and alone finds nothing »): a word `library` keeps but `unicode61` keeps nothing of (U+19B0 or U+1CF2: letters for Go, separators for the tokenizer; private-use characters and letters newer than the tokenizer's tables are kept by both) becomes an empty phrase, which FTS5 accepts without error: ignored next to other words, and alone it matches nothing (`200`, empty page). No `500`, so `library` does not need to drop such words; the test pins the behaviour should a driver update change it.

### D5. Relevance

`ORDER BY bm25(items_fts, 10.0, 1.0, 1.0, 1.0, 1.0), i.created_at DESC, i.id DESC` (bm25 is lower for better matches; weights in column order: title 10, the others 1; https://sqlite.org/fts5.html § 5.1.1). The weight 10 is a constant of `store` (`titleWeight`), the value of the FTS5 documentation's own example; the scenario « A title match ranks first » pins the behaviour, not the number. A `category` filter does not put pinned items first during a search (RG-77, RG-95).

### D6. Order and list cursor

| Request | Order | Cursor position |
| --- | --- | --- |
| no `q`, no `category` (`unsorted` included) | `created_at DESC, id DESC` | keyset `(created_at, id)` |
| no `q`, `category` | `is_pinned DESC, created_at DESC, id DESC` | keyset `(is_pinned, created_at, id)` |
| `q` (any filter) | D5 | offset |

- **Keyset** without `q`: the next page is `WHERE (…) < (?, ?[, ?])` (row values, SQLite ≥ 3.15), every column descending, so an item captured or deleted between two pages shifts nothing (spec « An item captured between two pages does not shift the next page »). `created_at` is compared as its stored text (`TimeLayout`, fixed width, UTC).
- **Offset** with `q`: bm25 depends on the whole index (term frequencies across every item), so a score is not a stable position; the cursor carries the number of entries already answered. A change of the library between two pages can repeat or skip an entry: documented in the contract, accepted (proposal).
- **Binding**: the cursor carries a fingerprint, the first 12 bytes of SHA-256 over the canonical request: `q` as sent, `type`, `category`, the sorted distinct `tag` ids, `status`, `read_status`, `pinned` and `unsorted` read as « true or not » (so `pinned=false` equals absent). `limit` is not in it (spec « The limit may change between pages »). A different fingerprint → `400`. The fingerprint is a hash: the cursor never carries `q` in clear.
- **Format**: `l1.` + base64url (no padding) of a compact JSON `{"f": fingerprint, "k": [pinned, created_at, id]}` or `{"f": fingerprint, "o": offset}`. Any other text, another prefix (a sync cursor `s1.`, a token `t1.`), a wrong shape → `400`. The user is not in the cursor: used by another user, it positions in that user's own items (D7 filters by `user_id`).
- `library` asks `store` for `limit + 1` entries; the extra one tells whether there is a next page and is not answered.

### D7. Filters and `user_id`

Every list query is `FROM items i [JOIN items_fts_rowids m ON m.item_id = i.id JOIN items_fts f ON f.rowid = m.fts_rowid AND items_fts MATCH ?] WHERE i.user_id = ? AND i.deleted_at IS NULL` plus:

| Filter | SQL |
| --- | --- |
| `type` | `i.type_id = (SELECT id FROM content_types WHERE key = ? AND deleted_at IS NULL)` (shared table, ADR-0022) |
| `category` | `i.category_id IN (SELECT c.id FROM categories c JOIN categories r ON r.id = ? AND r.user_id = c.user_id AND r.deleted_at IS NULL WHERE c.user_id = ? AND c.deleted_at IS NULL AND (c.id = r.id OR c.parent_id = r.id))`: the user's live category and its live subcategories (two levels, RG-51); a deleted category lists nothing, its live subcategories included (the join on `r`, made precise during implementation). `items.category_id` has no composite foreign key: an item pointing at another user's category id is never matched, because the set is the user's (spec « Another user's category answers an empty page ») |
| `tag` (each) | `EXISTS (SELECT 1 FROM item_tags it JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id WHERE it.user_id = ? AND it.item_id = i.id AND it.tag_id = ? AND t.deleted_at IS NULL)` |
| `status`, `read_status` | `i.status = ?`, `i.read_status = ?` |
| `pinned=true` | `i.is_pinned = 1` |
| `unsorted=true` | `i.category_id IS NULL`; with `category` too, `library` answers an empty page without querying |

- Private items are neither filtered nor marked: listed and found like the others (RG-11); nothing of this change reaches the AI (no `Analyzer` is reachable from `library`, `httpapi` read handlers or `store` reads).
- Unknown, deleted or another user's `type`, `category`, `tag` give an empty set, hence an empty page: no lookup error, no `404`, no difference between « not yours » and « does not exist » (RG-90).
- Indexes: `items_user_created` (partial, `deleted_at IS NULL`, literally in every list query) serves the default order and its keyset; `items_user_category` the category filter (a category holds few items, sorted in memory). The search starts from the FTS5 match and joins `items` by primary key.

### D8. What the handler path checks, in `library`

The generated code binds types only (`docs/dev/conventions-backend.md` « Contrat d'API »; it does not check `pattern`, `enum`, `minimum`/`maximum` nor `minLength`, unverified for the last three at oapi-codegen v2.8.1, the tests prove the `400` either way). `library` refuses with a `ValidationError` (→ `400 about:blank`):

- `limit` outside 1–100 (absent → 50), for the list and the sync;
- `q` present and empty;
- `type` not matching `^[a-z][a-z0-9_]{1,30}$`;
- `status` outside `ProcessingStatus`, `read_status` outside `ReadStatus`;
- more than 20 distinct `tag` ids after deduplication (a bound on the `EXISTS` clauses; written in the parameter's description, D18).

`q` has no length bound in the contract: the request line is bounded by the server (`http.Server` default header limit) and a long query only costs time to its single user. The problem `detail` is a fixed French sentence and `instance` the path without query string: neither quotes `q`.

### D9. Read-only transactions, one query per table

- Every page (list, search, sync) and every detail is read in one `BeginTx(ctx, &sql.TxOptions{ReadOnly: true})`: a deferred `begin` (`modernc.org/sqlite@v1.62.0/tx.go:26-29`), a WAL snapshot from its first read, no write lock, so a reader never blocks the batch and sees one consistent state across its queries. Store test: a read transaction held open does not delay a `CaptureItem` (it commits while the reader is still open), and the reader does not see it.
- **Bulk loading**: a page's items are read by one `SELECT … WHERE i.user_id = ? AND i.id IN (…)` (or straight from the list query), then their assets by one `… WHERE user_id = ? AND item_id IN (…)`, their live tags by one join, at most 100 ids per query (far below SQLite's 32766 parameters). `withAssetsAndTags` keeps serving single-item reads; a shared `scanItem` serves both.
- `content_text` is never selected by any read of this change (it is not in `itemColumns`).

### D10. `getItem`

`library.Item` → `store.Item` in a read-only transaction (D9) → `itemFromStore`, the mapping capture and `PATCH` already use (spec « The detail is the item the capture answered »). `store.ErrNotFound` → `404 about:blank`, the same answer for unknown, deleted (`deleted_at IS NULL` in `itemByID`), another user's, and malformed (the store simply finds nothing, as `PATCH` does). No `400` for a malformed id: aligned on `PATCH`, the contract says so (D18).

### D11. Sync pages: one ordered union under a fixed bound

- **State** (`store.SyncState`): the epoch and the current sequence value, read before the page. **Page** (`store.ReadSync`), in one read-only transaction: on the first page, the bound is the sequence value read **in that transaction**; on the next pages, the cursor's.
- **Order**: the union of the four tables projected to `(change_seq, table_rank, id_text, deleted)`, ordered by `change_seq, table_rank, id`, filtered by `change_seq > from AND change_seq <= bound` and, on the next pages, by the position after the cursor's. `table_rank`: content types 0, categories 1, tags 2, items 3, so that at an equal sequence a referenced row comes before the item referencing it. `change_seq` is not unique (the schema does not declare it so), hence the full key. Then each table's rows of the page are read in bulk by id (D9); tombstones are only `id` (the key for a content type) and `deleted_at`, never another column (RG-79).
- **Full sync** (no token): `from = 0`, live rows only (`deleted_at IS NULL` in each branch). **Incremental**: `from` = the token's bound, live rows and tombstones.
- **`limit`** counts every entry of the page, rows and tombstones of every table; `limit + 1` entries are read to know whether a next page exists.
- **Single-writer invariant** (documented in `sync.go` and `docs/spec-v1.md`): writers run in `BEGIN IMMEDIATE` and draw their sequence inside the transaction (`nextChangeSeq`), so transactions commit in sequence order; a reader whose snapshot holds sequence value B therefore sees every row with `change_seq <= B`, and no row can later appear at or under B. A row written after the bound rises above it: the following pages skip it, the next sync answers it (specs « A write between two pages arrives at the next sync », « A row deleted during the pages of a full sync comes as a tombstone next time »). A row may therefore reference a row the app has not received yet (an item in a category renamed during the pages): the contract tells the app to tolerate it until the next sync.
- **Last page**: `next_cursor` null and `sync_token` = `{epoch, bound, bound_at}` of this sync; for a full sync, the contract tells the app to replace its cache with what the sync answered at the last page.
- Indexes: `items_user_change_seq`, `categories_user_change_seq`, `tags_user_change_seq` exist; `content_types` is a handful of rows.

### D12. What a sync row carries

- **Items**: the complete `Item` of `itemFromStore` (fiche, type key, category, tag ids, assets), never `content_text`.
- **Content types**: every live one (shared, ADR-0022), `proposal_reason` included, also when written for another user's item: the accepted V1 limit, named as the only exception in the isolation test (spec « A type proposed for another user is synced with its reason »). `item_count` = the user's live items of that type, private included.
- **Categories**: `item_count` = the user's live items in the category or its live subcategories; `display_color` = `color`, else the root's `color` (RG-59), else `library.DefaultCategoryColor` (Open Questions). `store` returns the colour and the root's colour; `library` applies the default.
- **Tags**: `item_count` = the user's live items carrying the tag.
- Counts are computed when the page is read, by one grouped query per table for the page's ids; the contract already says the app recomputes them from its cache.

### D13. Sync token and cursor

- **Token**: `t1.` + base64url (no padding) of compact JSON `{"e": epoch, "s": bound, "t": bound_at in Unix milliseconds}`.
- **Cursor**: `s1.` + base64url of `{"e": epoch, "f": from, "full": bool, "s": bound, "t": bound_at, "p": [change_seq, table_rank, id]}`.
- **Checks**, in this order, the same for a token and a cursor:
  1. not in the form `<letter><digits>.<base64url>` with the expected letter (`t` for a token, `s` for a sync cursor), or not decodable, or a wrong shape → `400 about:blank` (a list cursor `l1.` is refused here);
  2. the expected letter with a version other than `1` → `410 sync-expired`, so that a future format makes old apps resync instead of failing;
  3. `epoch` ≠ the database's → `410`;
  4. `bound` > the current sequence value → `410` (a database put back by hand keeps its epoch: the runbook's manual copy before `hippo backup` existed);
  5. `now − bound_at` > 30 × 24 h → `410` (ADR-0035). A `bound_at` in the future is accepted (a clock set back must not lock the app out).
- **A cursor ages like its token**: a cursor carries the `bound_at` of the first page of its sync, the date the contract gives its bound, so check 5 applies to every page and a sync still paging 30 days after its first page ends in `410`.
- **Cursor and token together**: a cursor carries `full` and `from`. With `full`, the request MUST NOT carry `sync_token`; otherwise it MUST carry a token whose `bound` equals the cursor's `from` and whose epoch is the cursor's. Mismatch → `400` (spec « A cursor sent with another sync token is refused »).
- **No signature**: a token or cursor carries no user and gives no right. Every query filters by the authenticated `user_id` (content types aside, shared by design): a token of the user used by another user, or a hand-made one, can only choose which slice of the caller's own rows is answered (spec « A token used by another user returns only that user's rows »). A forged epoch or date only produces a `410`. An HMAC would need a server secret and its rotation, for no protection gained.
- `now` comes from the clock given to `library.Service` (`time.Now` in `cmd/hippo`, a fake in tests).

### D14. Database epoch

- Migration: `CREATE TABLE database_epoch (id INTEGER PRIMARY KEY CHECK (id = 1), value TEXT NOT NULL) STRICT; INSERT INTO database_epoch VALUES (1, lower(hex(randomblob(16))));` — 128 random bits, never written again by the service. Database-wide like `sync_sequence`: no `user_id`.
- **Backup**: `store.Snapshot` becomes `vacuumInto` → **`stampEpoch(copy)`** → `syncFile` → `copyMigrationVersion`. `stampEpoch` opens the **copy** on its own read-write connection (no `store.Open`, no migration, no WAL: the copy is in rollback-journal mode), and, if `database_epoch` exists in it, writes a new value from `crypto/rand` (16 bytes, lower hex), then closes. A copy without the table (a database behind the binary, spec « A database behind the binary is copied without an epoch ») is left as is: the migration gives it an epoch when a service opens it. `backup.Run` then measures the copy, so the manifest's size is the stamped copy's (spec « The manifest counts the copy with its new epoch »). The live database is never opened for writing: the source connection stays `mode=ro` (snapshot test « the snapshot connection cannot write » unchanged).
- Every restore (`hippo.db` of a backup) is therefore another epoch: tokens and cursors of the live database answer `410`, and the app resyncs by itself (RG-98, decision of 2026-11-30). A database copied by hand keeps its epoch: D13 check 4 catches it when it is behind, not when later writes overtook the token (Risks).
- Errors of `stampEpoch` name no file (`withoutPaths`, like the rest of `snapshot.go`); a failure fails the backup (`failed`, partial folder removed), as any other copy error.

### D15. An unreadable stored fiche fails the request with 500

A stored fiche that does not decode (`ficheOf` → `errStoredItem`) answers `500` on `getItem` and on the sync page that holds it, logged by the existing `handler failed` line with the item id only (`itemFromStore` already words it so). The list is not concerned (`ItemSummary` carries no fiche).

- Why not skip the item, or send it without fiche: the token would move past it, and the app would keep, for good, an item without its fiche or no item at all, silently. Every stored fiche was validated against the same bundled schemas when written; an incompatible schema change requires a reanalysis or a versioned component (ADR-0035). A `500` that names the item is the honest signal of a broken invariant, and the sync resumes as soon as the fiche is repaired. Same choice as capture and `PATCH` (apply-batch-results D13).

### D16. Logs and errors never carry `q`, a token or a cursor

- `logRequests` already logs the route pattern, never the query string (`middleware.go`). The only other line of these routes is `handler failed`, which logs `err.Error()`: no error of `library` or `store` may hold `q`, a token or a cursor.
- Token, cursor and validation errors become `400` or `410` answers and are not logged.
- A failure of the search query is wrapped by `store` as `search items: sqlite error <code>` with the driver's result code only (`(*sqlite.Error).Code()`, `modernc.org/sqlite@v1.62.0/error.go:21`): FTS5 messages can quote the expression (« fts5: syntax error near … », unverified wording). Internal test: a driver error whose message holds the query loses it. Spec test: « A failed search logs no query » (a database whose `items_fts` is dropped by a `storetest` helper, a real SQLite that fails).
- `docs/dev/conventions-backend.md` « Logs » already lists « la chaîne de requête de recherche »; it gains « un jeton ou un curseur de synchronisation ».

### D17. Package `library`

```go
// internal/library
type Store interface {
    ListItems(ctx context.Context, userID string, q store.ListQuery) ([]store.Item, error)
    Item(ctx context.Context, userID, id string) (store.Item, error)
    SyncState(ctx context.Context) (store.SyncState, error)
    ReadSync(ctx context.Context, userID string, w store.SyncWindow) (store.SyncPage, error)
}

func NewService(st Store, now func() time.Time) *Service

type ListRequest struct {
    Q          *string
    TypeKey    *string
    CategoryID *int64
    TagIDs     []int64
    Status     *string
    ReadStatus *string
    Pinned     *bool
    Unsorted   *bool
    Cursor     *string
    Limit      *int
}
type ListPage struct { Items []store.Item; NextCursor *string }
func (s *Service) List(ctx context.Context, userID string, req ListRequest) (ListPage, error)
func (s *Service) Item(ctx context.Context, userID, id string) (store.Item, error)

type SyncRequest struct { Token, Cursor *string; Limit *int }
type SyncResult struct {
    store.SyncPage            // items, categories, content types, tags, tombstones
    NextCursor *string
    Token      *string        // last page only
}
func (s *Service) Sync(ctx context.Context, userID string, req SyncRequest) (SyncResult, error)

var (
    ErrBadCursor   = errors.New("cursor is not readable or not for this request") // → 400
    ErrBadToken    = errors.New("sync token is not readable")                   // → 400
    ErrSyncExpired = errors.New("sync token or cursor expired")                 // → 410
)
type ValidationError struct{ Field, Reason string } // → 400, never the value

const DefaultCategoryColor = "#3A5BC7" // Open Questions
```

```go
// internal/store
type ListQuery struct {
    TypeKey    *string
    CategoryID *int64
    TagIDs     []int64    // distinct, at most 20
    Status     *string
    ReadStatus *string
    Pinned     bool
    Unsorted   bool
    Words      []string   // searchable words; empty = no search (store builds the MATCH, D4)
    After      *ListPosition // keyset, no search
    Offset     int        // search only
    Limit      int        // entries to read (library asks limit + 1)
}
type ListPosition struct { Pinned bool; CreatedAt string; ID string }
func PositionOf(item Item) ListPosition // the position of a listed item, for the next cursor
const MaxListTags = 20                  // ListItems refuses more, as it refuses Limit < 1,
                                        // a keyset with words, an offset without, an empty word

type SyncState struct { Epoch string; Sequence int64 }
type SyncWindow struct {
    From  int64
    Full  bool
    Bound int64          // 0 on the first page: fixed in the read transaction
    After *SyncPosition
    Limit int
}
type SyncPosition struct { Seq int64; Rank int; ID string }
type SyncPage struct {
    Bound        int64
    Items        []Item
    Categories   []SyncCategory   // with ItemCount, Color, RootColor
    ContentTypes []SyncContentType // with ProposalReason, ItemCount
    Tags         []SyncTag         // with ItemCount
    Tombstones   []Tombstone       // {Rank, ID, DeletedAt}
    Last         *SyncPosition     // position of the last entry answered
    More         bool
}
```

- `httpapi` decodes, calls `library`, maps errors (`ValidationError`, `ErrBadCursor`, `ErrBadToken` → `400 about:blank`; `ErrSyncExpired` → `410 urn:hippo:problem:sync-expired`; `store.ErrNotFound` → `404`) and maps rows (`itemFromStore`, new `itemSummaryFromStore`, category, type, tag, tombstones). No rule in the handlers (conventions « Dépendances entre couches »).
- Bodies are not written here; signatures may move during implementation, with this section updated in the same move (`openspec/config.yaml`, apply guidance).
- **Made precise during implementation (list and detail):**
  - `library.Store` holds `ListItems` and `Item` only until the sync is implemented; `SyncState` and `ReadSync` join it with `Sync`.
  - `List` checks in this order: the bounds of D8 (`*ValidationError`, field named, value never quoted), then the cursor (`ErrBadCursor` when it is not an `l1.` cursor, when its fingerprint is not the request's, or when its position is not of the request's order: a keyset without search, an offset with), then answers an empty page without reading the store for `unsorted` with `category` and for a `q` without searchable word. A bad cursor is therefore a `400` even on a request that would answer an empty page.
  - The fingerprint hashes a length-prefixed canonical text of the filters (`q`, `type`, `category`, distinct sorted `tag` ids, `status`, `read_status`, `pinned` and `unsorted` as « true or not »), not their JSON: no encoding error path. A keyset cursor is refused unless its `created_at` parses with `store.TimeLayout` and its id is not empty; an offset cursor unless its offset is at least 0. The cursor JSON is read strictly (no unknown member, nothing after the value, `k` or `o` but not both).
  - `httpapi.Library` is the interface the handlers consume (`List`, `Item`); `cmd/hippo` passes `library.NewService(st, time.Now)`.
- **Made precise during implementation (sync):**
  - `library.Store` gains `SyncState` and `ReadSync`, `httpapi.Library` gains `Sync`.
  - `store`: the table rank is a type, `SyncRank`, with `RankContentType`, `RankCategory`, `RankTag`, `RankItem` (0 to 3); `SyncPosition.Rank` and `Tombstone.Rank` use it; `Tombstone.ID` is the item id, the content type's key, or the decimal id of a category or tag (the union projects every id as text; `httpapi` maps it back to an integer). `SyncCategory` embeds `Category` with `ProposalReason`, `Color`, `RootColor`, `CreatedAt`, `UpdatedAt`, `ItemCount`; `SyncContentType` embeds `ContentType` with `ProposalReason`, `ItemCount`; `SyncTag` is `{ID, Name, ItemCount}`.
  - `ReadSync` reads `Limit + 1` entries itself and sets `More` and `Last`; it refuses a window it cannot read (limit below 1, a full sync not from 0, a position without bound or outside `(From, Bound]`): programming errors of `library`.
  - Counts are a correlated subquery of each table's bulk read (still one query per table and per page), not a separate grouped query (D12). The root's colour is the parent's `color`, read without its `deleted_at` (a live subcategory of a deleted root keeps the colour it showed).
  - `library.SyncResult` lists its members instead of embedding `store.SyncPage`: `Items`, `Categories []library.SyncCategory` (`store.SyncCategory` plus `DisplayColor`, where `library` applies `DefaultCategoryColor`), `ContentTypes`, `Tags`, `Tombstones`, `NextCursor`, `Token`.
  - Order of the checks of `Sync`: `limit` (`*ValidationError`); the token, then the cursor, checks 1 and 2 of D13 (`ErrBadToken`/`ErrBadCursor` 400, then `ErrSyncExpired` 410 for another version); then the consistency of cursor and token (`ErrBadCursor`, so a mismatch is a `400` even when one of them would expire); then `SyncState` and checks 3 to 5 for the token, then the cursor. Check 1 wants the expected letter, one or more digits, a dot and a non-empty base64url text (no padding); the JSON is read strictly (every member present, no unknown one, nothing after it). A cursor is also refused (`400`) when its `from` is above its bound, a full one does not start at 0, or its position is not inside `(from, bound]` with a known rank and an id. Check 5 refuses strictly more than 30 × 24 h: a token exactly 30 days old is accepted. The epoch put in a new token or cursor is the `SyncState` one, read before the page (the service is stopped for any change of epoch); the bound is the page's own (D11).
  - The `410` problem: title `Sync expired`, `detail` « La synchronisation a expiré : videz le cache et synchronisez tout de nouveau. », `instance` `/api/sync` without the query string.
  - `stampEpoch` opens the copy with `mode=rw` (never creates a file), checks `sqlite_master` for `database_epoch`, writes 16 bytes of `crypto/rand` as lower hex; its errors go through `withoutPaths`.
  - Tests: `storetest.HasDatabaseEpoch` (a copy behind the binary has no table); in `httpapi` tests, `serve` is split out of `newFixtureAt` so that a test stops the service (server and store closed) and starts it again on the same file with the same users (restart, hand copy put back). The backup scenarios that need a sync run in `cmd/hippo` (`restore_sync_test.go`; `hippo backup` as a process, the restore of the runbook); « Each backup gets its own epoch » waits for the next second, backups being named to the second. The others are in `internal/backup/epoch_test.go`, whose depguard rule forbids `internal/httpapi`.

### D18. Contract edits (first task, contract first)

- `listItems`: matching rule (every word, whole or start of a word, case and accents ignored, plain text never syntax, a word cut by punctuation matches its parts in sequence), order (newest first; pinned first with `category` and no `q`; relevance then newest with `q`; `unsorted` never pins first), filters (`pinned=false`/`unsorted=false` filter nothing; unknown or another user's `type`, `category`, `tag` → empty page; `tag` repeated counts once, at most 20 distinct), cursor bound to filters and `q`, search pages not guaranteed stable when the library changes, `400` cases; `q` without searchable word → empty page.
- `getItem`: `404` for unknown, deleted, another user's or malformed id; never `content_text`.
- `syncChanges`: full vs incremental; order and bound; `limit` counts rows and tombstones of every table; only the last page carries the token; a sent cursor goes with the same `sync_token` (or none for a full sync); rows may reference rows not received yet during the pages; a full sync replaces the cache at its last page; `410` cases (30 days, another database epoch, ahead of the database, unknown version) and `400` cases.
- Problem catalogue: `sync-expired` reads « The sync token or cursor is no longer valid (older than 30 days, from another database or a restored backup): drop the cache and sync again without a token (ADR-0035) ».
- `SyncPage.description`: counts are computed when the page is read. `ItemPage.next_cursor`: bound to the request's filters and `q`.
- `info.version` 0.2.0 → 0.3.0. `make lint-api`, `make generate`, `make check-generated`.

### D19. Size and memory (ADR-0038)

At V1 scale (assumed 5,000 items × ~4 KB of searched text ≈ 20 MB), a contentless index is of the order of the text itself on disk, about 10 to 20 MB (estimate, unverified; `dbstat` is compiled in to measure it on the NAS), plus 5,000 map rows (~200 KB). Memory is not proportional: each SQLite connection keeps its default page cache (about 2 MB, `cache_size` −2000), the index is read page by page. Nothing changes the 384 MB budget of ADR-0038.

### D20. Tombstones in tests

No service path writes a tombstone yet (E4-05 deletes, E4-07/E4-08 merge). Tests write them through `storetest` (`DeleteItem`, `DeleteCategory`, `DeleteTag`, and a new `DeleteContentType`), which advance the sequence by SQL like a store write (`writeSynced`). The 30-day purge comes with E4-05 (proposal Non-goals).

## Guarantees on the paths touched

- **`user_id` (RG-90)**: every list, search, detail and sync query filters `items`, `categories`, `tags`, `item_tags`, `assets` by the authenticated `user_id`, passed explicitly from `auth.UserID`; the category set and the tag `EXISTS` filter by it too (D7). `content_types` is the one shared table (ADR-0022), with per-user counts. `items_fts`, `items_fts_rowids`, `database_epoch` are index or database-wide tables, never answered alone. Tokens and cursors carry no user (D13). Two-user tests on the three routes (tasks group 9).
- **Private items (RG-11, RG-12)**: listed, found, detailed and synced to their owner only; nothing of this change reaches the AI (no `Analyzer` reachable; depguard `library-knows-no-http` and the existing `anthropic-only-in-analysis`).
- **Budget (RG-81)**: not concerned, nothing is sent to the AI.
- **Logs (ADR-0027)**: D16.

## Risks / Trade-offs

- [bm25 statistics are global to the index, all users together] → the order of one user's results can depend on another user's items, never their content. V1 has one user; a per-user index is a V2 question (ADR-0022).
- [Search pages may repeat or skip an entry when the library changes between two pages] → documented in the contract; the app re-runs a search on change, the library list (no `q`) uses a stable keyset.
- [A row may reference a row not received yet during the pages of a sync] → the next sync brings it; the contract says the app tolerates it.
- [A database put back by hand keeps its epoch; once later writes overtake an old token's bound, check 4 no longer fires] → backups are made by `hippo backup` (new epoch); the runbook's restore names the copy of a backup only, and says the app resyncs by itself.
- [`unicode61` does not fold ligatures nor split camelCase: « oeuf » does not find « œuf », « kube » finds « Kubernetes » but « netes » never does] → RG-95's rule is « whole word or start of a word »; ligatures are rare in French titles, accepted.
- [The index triggers add work to every write of a searched field] → `WHEN` clauses skip writes that change nothing searched; a refresh is a few index pages.
- [A `500` on one unreadable fiche blocks the whole sync] → chosen on purpose (D15); the log names the item, a repair unblocks it.
- [The default category colour is a design value without a business rule] → Open Questions; changing it later changes one constant and no spec.
- [The empty-phrase edge of D4] → verified: FTS5 ignores an empty phrase, no `500`; `TestSearchWordWithoutToken` fails if a driver update changes that.

## Migration Plan

- Deploy as usual (`docs/runbook-nas.md` § 7, nightly update): the backup before the update keeps the database at migration 7; the new binary applies `00008_reading.sql` at start-up, which fills the index from every existing row (a few seconds at V1 scale) and gives the live database its epoch.
- Rollback: restore the backup made before the update (no down migration, ADR-0039); the app had no token yet (E5-03 ships later), nothing to resync.
- First app sync (E5-03): a full sync; every restore afterwards forces one by `410`.

## Open Questions

- **Default category colour** (deferrable, changes one constant): `display_color` is required by the contract, RG-59 covers inheritance only, and the 24 starting categories have no colour. Provisional value `#3A5BC7`, the light accent of the app (`app/src/ui/theme/tokens.json`), until Ghislain chooses the category palette with the library mockups (E5-03, backlog « Couleur d'accent par catégorie »). The specs say « the default category colour » and do not pin the value.
