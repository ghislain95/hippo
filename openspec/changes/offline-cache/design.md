# Design

See proposal.md for the motivation and the decisions taken with Ghislain on 2026-12-02, including those after the adversarial pass. This design settles how the copy is built, filled and read; `specs/offline-cache` gives the observable behaviour.

## Context

- The app has no local storage yet: `app/src/` holds the generated client (`api/client.ts`), the theme, the home screen and the health check. TanStack Query holds server state (conventions-app, « Données »).
- `GET /api/sync` is specified by `openspec/specs/offline-sync` and `docs/spec-v1.md` (« Synchronisation »): full and incremental syncs, pages in sequence order, token only on the last page, tombstones `{id, deleted_at}` (a content type by its key), `410 urn:hippo:problem:sync-expired`, counts the app recomputes (ADR-0035).
- What the server does **not** rewrite (read-api): renaming or deleting a tag rewrites only the tag row, and the server's own index follows by a trigger (`backend/internal/store/migrations/00008_reading.sql`, `items_fts_tags_au`); `tag_ids` drops deleted tags at read time (`backend/internal/store/reading.go:302`); the list joins only live categories, tags and types (`reading.go:160-190`); `display_color` is computed at read time from the category, its root and a default constant (read-api D12).
- The server's search (read-api D1, D4, D5): FTS5, tokenizer `unicode61 remove_diacritics 2`, columns `title, search_text, user_note, annotations, tags`, words from `searchWords` (`backend/internal/library/list.go:153`: `strings.Fields`, kept when holding a letter or a number), expression from `matchExpression` (`reading.go:229`), `bm25(items_fts, 10, 1, 1, 1, 1)` then newest first. The fiche is indexed through `search_text`, built by `analysis.SearchText` (`backend/internal/analysis/searchtext.go:17`), which the contract does not carry.
- Dates: the generated server types hold `time.Time` (`backend/internal/httpapi/api.gen.go:481`), serialised as RFC 3339 with trailing zeros of the fraction removed, so `10:00:05Z` and `10:00:05.5Z` both occur and do not sort as text.
- `expo-sqlite` 58.0.18, the version `npx expo install` picks for SDK 58 (`app/node_modules/expo/bundledNativeModules.json`), read from the package on 2026-12-02:
  - it vendors SQLite 3.53.3 (`vendor/sqlite3/sqlite3.h:149`) and builds it with `SQLITE_ENABLE_FTS5` unless the build property `expo.sqlite.enableFTS` is `false` (`ios/ExpoSQLite.podspec:42-43`); the config plugin writes that property only when asked (`plugin/build/withSQLite.js:51-55`);
  - the default folder of a database is `Documents/SQLite` of the app (`ios/SQLiteModule.swift:24-28`), which iOS backs up; `openDatabaseAsync(name, options, directory)` takes another folder (`src/SQLiteDatabase.ts:598-603`), created if missing (`ios/SQLiteModule.swift:189`);
  - `withTransactionAsync` runs `BEGIN`/`COMMIT` on the shared connection, so any other query of the app meanwhile runs inside it; `withExclusiveTransactionAsync(task)` runs the task on its own connection (`src/SQLiteDatabase.ts:140-200`). Doc: https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/.
- Node 22 (`app/.nvmrc`), used by jest and the CI, ships `node:sqlite` (SQLite 3.50.0 on 22.17, synchronous API; FTS5, `remove_diacritics 2` and `bm25` checked in jest-expo on 2026-12-02); it prints an `ExperimentalWarning`.

## Goals / Non-Goals

Goals: the copy, its folder, migrations, sync and state, and the local queries the library and the fiche need, all tested on a real SQLite. Non-goals: the proposal's (no screen, no offline write, no image, no timer, no contract change; the « Reprendre » query goes to `library`).

## Decisions

### D1. Layout and seams

`app/src/features/offline/` (conventions-app, « Organisation »):

| File | Role |
| --- | --- |
| `db/CacheDb.ts` | the interface the cache needs: async `exec(sql)`, `run(sql, params)`, `all<T>(sql, params)`, `first<T>(sql, params)`, and `write(task)`, which runs `task(executor)` as the only writer in one transaction (D7) |
| `db/expoCacheDb.ts` | the implementation on `expo-sqlite`, opened in the caches folder (D2); `write` on `withExclusiveTransactionAsync`, chained so that two writes never overlap |
| `db/cacheFolder.ts` | `cacheFolderFrom(defaultFolder)`: `…/Documents/SQLite` → `…/Library/Caches/SQLite`, `null` for any other shape (D2) |
| `testing/nodeCacheDb.ts`, `testing/node-sqlite.d.ts` | the implementation on `node:sqlite` for jest, on a file of a temporary folder, with the same chained writer; the `.d.ts` declares the few members of `node:sqlite`, `node:fs`, `node:os` and `node:path` used, so no `@types/node` dependency is added (`tsconfig.json` has `types: ["jest"]`) |
| `db/openCopyInCaches.ts` | `openCopyInCaches(defaultFolder, openAt, fingerprint)`: the caches folder (D2), the file opened there, `openCopy`; `null` (« copy unavailable ») for an unexpected folder, without opening anything, or when the schema cannot be created. `expoCacheDb.ts` exports `openOfflineCopy()`, which calls it with `defaultDatabaseDirectory` and the fingerprint of `readConfig()` |
| `sha256.ts` | the pure SHA-256 of the fingerprint (D4), tested on the FIPS vectors |
| `schema.ts` | migrations and `openCopy(db, fingerprint)` (D3, D4) |
| `apply.ts` | one page into the live or the next copy, reindexing (D5, D6) |
| `sync.ts` | `SyncEngine`: one runner and one follow-up, full, resumed and incremental syncs, errors, cancel, state (D7 to D10) |
| `searchText.ts`, `searchQuery.ts` | the text of a fiche, the words and FTS5 expression of a query (D11, D12) |
| `queries.ts` | list and search, tree with colours and counts, types, tags, one item (D13, D14) |
| `SyncProvider.tsx`, `useSyncState.ts` | React glue (D15) |

Only `expoCacheDb.ts` imports `expo-sqlite`; only `testing/` imports `node:sqlite`, and only tests import `testing/`. Test support (implementation, 2026-12-02): `__fixtures__/` holds the builders, the fake server and the harness; `app/jest.globalSetup.js` silences the `ExperimentalWarning` of `node:sqlite` in jest only: in the main process, where a run in band executes, only SQLite's, by a filter on `process.emitWarning`; in the workers, `--disable-warning=ExperimentalWarning` in `NODE_OPTIONS` silences every `ExperimentalWarning`, not only SQLite's (Node has no finer flag); an ESLint `no-restricted-imports` rule forbids `node:*` outside `src/features/offline/testing/`, `__fixtures__/`, `src/testing/` and the tests, since the ambient declarations of `node-sqlite.d.ts` would type them anywhere; `app/src/testing/captureConsole.ts` captures the console for the « logs nothing » test, outside `features/offline/` so that `git grep -n console app/src/features/offline` stays empty. Everything else is tested through `CacheDb` on `node:sqlite`: a real SQLite, never a mock (ADR-0033). `expoCacheDb.ts` holds no logic and is checked on the simulator (task 8). The cache never uses the synchronous API of `expo-sqlite` (it would block the JS thread).

### D2. Folder of the copy

- `hippo-cache.db` in `cacheFolderFrom(defaultDatabaseDirectory)`, i.e. `Library/Caches/SQLite` of the app container: never in `Documents`, so no iCloud or computer backup holds it (RG-92, decided on 2026-12-02); never in a shared App Group container (the extension has none, ADR-0014).
- Any other shape of the default folder gives `null`: the copy is not opened and the state is « copy unavailable » rather than a guess (spec « An unexpected default folder is refused »).
- iOS may empty `Library/Caches` under storage pressure: the next opening finds no copy and syncs fully.
- `expo-file-system` (which gives the caches folder directly) is not a direct dependency of the app; deriving the folder avoids a new one.

### D3. Schema, version 1

```sql
PRAGMA auto_vacuum = INCREMENTAL;            -- before any table, so a replaced copy frees its space
CREATE TABLE items (
  key INTEGER PRIMARY KEY,                   -- stable rowid, the index's rowid
  id TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL, status TEXT NOT NULL, is_private INTEGER NOT NULL,
  content_type TEXT, category_id INTEGER, is_pinned INTEGER NOT NULL, read_status TEXT NOT NULL,
  created_ms INTEGER NOT NULL, updated_ms INTEGER NOT NULL,
  summary TEXT NOT NULL,                     -- JSON of the ItemSummary fields: what a card reads
  item TEXT NOT NULL                         -- JSON of the complete Item: what the fiche reads
) STRICT;
CREATE INDEX items_created ON items (created_ms DESC, id DESC);
CREATE INDEX items_category ON items (category_id);
CREATE TABLE item_tags (item_id TEXT NOT NULL, tag_id INTEGER NOT NULL, PRIMARY KEY (item_id, tag_id)) STRICT, WITHOUT ROWID;
CREATE INDEX item_tags_tag ON item_tags (tag_id);
CREATE TABLE categories (id INTEGER PRIMARY KEY, parent_id INTEGER, name TEXT NOT NULL,
  color TEXT, display_color TEXT NOT NULL, row TEXT NOT NULL) STRICT;
CREATE TABLE content_types (key TEXT PRIMARY KEY, name TEXT NOT NULL, row TEXT NOT NULL) STRICT;
CREATE TABLE tags (id INTEGER PRIMARY KEY, name TEXT NOT NULL) STRICT;
CREATE TABLE sync_state (id INTEGER PRIMARY KEY CHECK (id = 1),
  fingerprint TEXT, sync_token TEXT, next_cursor TEXT, last_success_ms INTEGER) STRICT;
INSERT INTO sync_state (id) VALUES (1);
CREATE VIRTUAL TABLE items_fts USING fts5(title, fiche, user_note, annotations, tags,
  tokenize = 'unicode61 remove_diacritics 2');
```

- Columns are what a filter or an order reads (decided on 2026-12-02); dates in milliseconds since the Unix epoch (`Date.parse` of the contract's RFC 3339 strings), so `10:00:05.5Z` sorts after `10:00:05Z` (spec « Items captured in the same second keep their order »). The columns are the truth for filters and orders; `summary` and `item` are what the screens read.
- `key` is an explicit `INTEGER PRIMARY KEY`, so a `VACUUM` never renumbers it; `items_fts` rows use it as rowid. The index keeps its own copy of the text (no `content=`): at the V1 scale the size is small and a row is deleted by rowid without its old text.
- `sync_state.next_cursor` holds the cursor of an interrupted full sync (D8); `fingerprint` binds the copy to its server and token (D4).
- No `user_id` column: the copy is one user's, filled only by `GET /api/sync`, which the server filters by the authenticated user (RG-90).
- Implementation (2026-12-02): both adapters set WAL when they open the file, which writes its header, after which `auto_vacuum` no longer takes effect on its own: a new copy runs `PRAGMA auto_vacuum = INCREMENTAL` then `VACUUM` (cheap on an empty file), outside any transaction, before its tables. The three secondary indexes (`items_created`, `items_category`, `item_tags_tag`) exist on the live tables only: an index keeps its name through `ALTER TABLE … RENAME`, so the next copy has none and they are created at the replacement (D8).

### D4. Opening, versions, fingerprint

- `openCopy(db, fingerprint)` reads `PRAGMA user_version`: `0` → creates version 1 in one transaction (`auto_vacuum` first, outside it); the current version → nothing; lower → the missing migrations in one transaction, each rebuilding what it needs from the stored `item` JSON when it can (the copy stays readable offline); higher (an older build reinstalled through SideStore, ADR-0013), or a migration that throws → drops every table (`sqlite_master`, FTS5 shadow tables going with their virtual table) and creates the current version, empty. The copy is disposable; the expo-sqlite guidance « do not delete a database to work around a migration error » does not apply to it.
- Then the next copy's tables (`next_*`, D8) are kept only when `sync_state.next_cursor` is set (an interrupted full sync that the next sync resumes); otherwise they are leftovers of a killed app and are dropped. The cursor is written in the same transaction as the page it follows, so tables and cursor always match.
- Then `fingerprint` (the first 16 bytes of a SHA-256, in hex, of `<server URL>\n<token>`, computed with a small pure SHA-256 function of the module, no dependency) is compared with `sync_state.fingerprint`: different and not null → every row is deleted and the token, cursor and last success are cleared (spec « A copy filled for another token is emptied »); then the fingerprint is written. The token itself is never stored.
- The creation of `items_fts` failing (an SQLite without FTS5) makes the state « copy unavailable », not a crash.
- A later migration is a new entry of the list, never an edited one (same rule as the backend's, conventions-backend « Migrations »).

### D5. Applying a page

- An item: upsert by `id` of every column (`summary` built from the `ItemSummary` fields of the `Item`), then its `item_tags` replaced by `tag_ids`. A category, content type or tag: upsert by id or key; `item_count` is never stored (ADR-0035).
- A tombstone: the row deleted (an item also loses its `item_tags` and index row); a category's or a tag's tombstone leaves the items referencing it as they are, and the queries ignore the missing row (D13). A tombstone of a row the copy does not hold deletes nothing.
- **Reindexing**: in the page's transaction, every item of the page, and every item carrying a tag received or removed by the page, has its index row rewritten (D6). This is how a renamed or deleted tag reaches the search without the server rewriting the items (spec « A removed tag no longer finds nor filters its items »).
- No foreign key: dangling references are tolerated (spec).

### D6. The index row of an item

`title`; `fiche` = the fiche's text (D11), empty without fiche; `user_note`; `annotations`; `tags` = the names of its tags **present in `tags`**, joined by a space, as the server's `items_fts` (`docs/spec-v1.md`). Written by `DELETE FROM items_fts WHERE rowid = ?` then `INSERT`.

Implementation (2026-12-02): an item of the page has its whole row written so; an item that only carries a tag received or removed by the page has only its `tags` column rewritten, by one `UPDATE items_fts SET tags = (names of its present tags)` in SQL, without reading its JSON again. On the next copy (D8), no tag-driven rewrite happens per page: the replacement rewrites the `tags` column of every row the same way.

### D7. One writer, readers never see half a page

- Every write of the cache goes through `CacheDb.write`, chained on one promise: one writer at a time, on `withExclusiveTransactionAsync` (its own connection), in WAL mode. A screen reading meanwhile through the shared connection sees the last committed state, never half a page (spec « The copy stays readable during a full sync »).
- The `node:sqlite` adapter chains its writes the same way, and the reads go through a second connection on the same file, so a test can read between two pages.

### D8. Full sync: the next copy, then replace at once

- A full sync (no token) writes each page, one transaction per page, into the **next copy**: tables `next_items`, `next_item_tags`, `next_categories`, `next_content_types`, `next_tags`, `next_items_fts` with the same columns, created empty when a full sync starts from no cursor. After each page, the page's `next_cursor` is stored in `sync_state.next_cursor` in the same transaction.
- At the last page, **one transaction**: drop the live tables, rename the `next_*` tables to the live names (FTS5 supports `ALTER TABLE … RENAME`), rebuild the index rows of every item from the new tags (an item may have come before a tag renamed later, spec « An item received before its renamed tag is searched under the new name »), write the token and `last_success_ms`, clear `next_cursor`; then `PRAGMA incremental_vacuum` outside the transaction. A reader sees the old copy before the commit and the new one after.
- **Resume** (proposal, after the pass): a sync that finds `next_cursor` set sends it, without token, and continues writing the next copy; a `400` or `410` on it drops the next copy, clears the cursor and starts over without cursor (spec « A refused resume cursor starts the full sync over »).
- Space: about twice the copy at its peak; `SQLITE_FULL` drops the next copy and reports failed.
- Implementation (2026-12-02): the next copy is created in the transaction of the first page of a full sync without cursor (not before the first request), so a full sync that gets no answer leaves nothing. The replacement runs in the last page's transaction: the live tables dropped (the index first, its shadow tables going with it), the `next_*` renamed, the secondary indexes created (D3), the `tags` column of every index row rewritten from the tags now present (D6); the fiche text written page by page is kept. `PRAGMA incremental_vacuum` then runs in its own write transaction (it is allowed in one, and every write goes through `CacheDb.write`), and once more at each opening. Any page of a full sync that cannot be written (storage full, a row whose date is not RFC 3339) drops the next copy and its cursor and reports failed. A stored cursor is resumed only while `next_items` exists; otherwise the full sync starts without cursor.

### D9. Incremental sync

- Each page in one transaction on the live tables; the last page's also writes the token and `last_success_ms`.
- Cut after some pages: those stay applied and the token stays the old one; the next sync answers those rows again in their current state, applied as upserts (idempotent; a row deleted meanwhile comes as a tombstone).

### D10. Runner, triggers, errors, state

- **Runner**: `sync()` starts a run if none runs; during a run it marks one follow-up and returns the promise of that follow-up; a run that ends with a follow-up marked starts it at once (spec « Requests during a sync run one more sync after it »). At most one run and one follow-up.
- **Cancel**: `cancel()` aborts the running request (`AbortController`, passed to openapi-fetch's `signal`), drops the follow-up and ends the run without changing the state (spec « A sync cancelled by the background is not offline »).
- **Requests**: `apiClient.GET('/api/sync', { params: { query: { sync_token, cursor, limit: 100 } }, signal })`, so the bearer token and URL come from the build (app-shell). Each page is bounded at 30 seconds by its own timer aborting the request (the extension's bound for an answer).
- **Outcomes** of a page:
  | Answer | State | Copy, token, cursor |
  | --- | --- | --- |
  | last page applied | up to date, now | new token |
  | no answer, timeout, `502`, `503`, `504` | offline, with the last success | unchanged |
  | `401` | token refused | unchanged |
  | `410` `sync-expired` on an incremental | full resync, and the full sync starts at once | token cleared **before** it (an app killed then syncs fully next time) |
  | `400` on an incremental | the full sync starts at once, once per run | token cleared |
  | `400` or `410` on a resumed cursor | the full sync starts over, once per run | next copy dropped |
  | `410` on a cursor of a full sync started in this run | the full sync starts over, once per run; again → failed | next copy dropped |
  | `400` on a full sync, `500`, any other status, a body that is not a `SyncPage` | failed | unchanged |
  - No outcome is retried in a loop: the next trigger (foreground, pull to refresh) tries again.
- **State** (published to subscribers): `{ kind: 'never' | 'syncing' | 'upToDate' | 'offline' | 'resyncing' | 'tokenRefused' | 'failed' | 'unavailable', rowsReceived?: number, lastSuccessMs: number | null }`; `resyncing` while a full sync runs over an existing copy after a `410` or a `400`; `rowsReceived` counts rows and tombstones of the run's applied pages.
- **No log**: no `console` call in `features/offline/`; an error keeps only its category, never a URL (it holds the token as a query parameter), a body, a message or a query (spec « A sync logs neither token nor content »).
- **Clock** injected (`now: () => number`), for `last_success_ms` and the tests (testing.md, « Horloge »); the 30-second bound uses jest's fake timers.
- Implementation (2026-12-02): `SyncEngine` takes `openDb: () => Promise<CacheDb | null>` and opens the copy once, at its first `sync()` or `database()` call; `null` or a throw publishes `unavailable`. Before its first run the state is `never`, or `upToDate` with the stored `last_success_ms` once the copy is opened. A cancel puts back the state the run started from (what the run applied stays), and the cancelled run's follow-up resolves at once. `resyncing` is derived, not remembered: a full sync (no token) over a copy that already succeeded once (`lastSuccessMs !== null`), so the resumed run of a cut resync is `resyncing` too, while a first full sync is `syncing`. A `410` whose problem `type` is not `sync-expired` is « failed ». A `200` body that is not JSON is « failed »; any other thrown error of a request (network, the 30-second timer) is « offline ». The engine also exposes `database()` (the copy, for the queries) and `onApplied(listener)` (called after each applied page and each replacement).

### D11. The text of a fiche

`searchText.ts` mirrors `analysis.SearchText`: every string value of the fiche in document order, one per line, except the root member `template` and a member `language` of a nested object; keys, numbers, booleans and null left out. Run on the fiche of the synced `Item`. Tests: the cases of `backend/internal/analysis/searchtext_test.go`, and every example of `docs/prompt/schemas/examples/` gives a non-empty text. The API may answer the members in another order than the stored fiche: the words are the same, only adjacency across members could differ, accepted.

### D12. Words and FTS5 expression of a query

Mirrors `searchWords` and `matchExpression`: the query split on Unicode white space (the set of Go's `unicode.IsSpace`, written as an explicit set of code points, since JavaScript's `\s` differs on U+0085 and U+FEFF), each word kept when it holds a letter or a number (`/[\p{L}\p{N}]/u`); no word → an empty list without touching FTS5; each word becomes `"` + the word with every `"` doubled + `"*`, words joined by a space, bound as a parameter (`items_fts MATCH ?`). Tests: the table of `TestSearchWords` (`backend/internal/library/list_internal_test.go`) ported as is, `ᦰ` and `title:citron` included (`"ᦰ"* "citron"*` finds the item, `"ᦰ"*` alone finds nothing, checked on `node:sqlite`).

### D13. List and search

- `listItems({ q?, type?, categoryId?, tagIds?, readStatus?, pinned?, unsorted?, limit, offset })` answers the parsed `summary` of each row, plus the names of its category (with its root) and tags present in the copy, for the cards.
- Filters, each only on rows present: `content_type = ? AND EXISTS (SELECT 1 FROM content_types WHERE key = ?)`; `category_id IN (SELECT id FROM categories WHERE id = ? OR parent_id = ?)`; tags: `id IN (SELECT item_id FROM item_tags JOIN tags ON tags.id = item_tags.tag_id WHERE tag_id IN (…) GROUP BY item_id HAVING count(*) = ?)` with the number of distinct ids asked; `read_status = ?`; `is_pinned = 1`; À trier: `category_id IS NULL` (an item whose category was deleted is in neither, as on the server).
  - Implementation (2026-12-02), as the server's `listQuery` (`backend/internal/store/reading.go`): the category filter requires the asked category itself in the copy (`SELECT c.id FROM categories c JOIN categories r ON r.id = ? WHERE c.id = r.id OR c.parent_id = r.id`), so a deleted root no longer lists its subcategories' items; the tags filter is one `EXISTS` per distinct id asked (same result as the `GROUP BY … HAVING`); À trier with a category filter answers an empty list, and a `q` without any word answers an empty list without touching FTS5 (`listItems` with `q` absent does not search). `limit` defaults to 50, `offset` to 0.
- Order: with `q`, `JOIN items_fts ON items_fts.rowid = items.key WHERE items_fts MATCH ?` and `ORDER BY bm25(items_fts, 10.0, 1.0, 1.0, 1.0, 1.0), created_ms DESC, id DESC`; without `q` and with `categoryId`, `is_pinned DESC, created_ms DESC, id DESC`; otherwise `created_ms DESC, id DESC` (RG-77, RG-95).
- `limit`/`offset`: the library change decides the page size. A volume test fills 10 000 items (about 20 a day for over a year) through fake pages and bounds a list and a search read (a generous bound, against a regression of an order of magnitude, not a benchmark).

### D14. Tree, colours, counts, one item

- Categories: every row, roots by name, each followed by its subcategories by name; a subcategory whose root is absent is given without root (spec). Colour: `color ?? (root present ? root.display_color : display_color)` (RG-59: a subcategory inherits the colour its root shows; specs « A subcategory takes the new colour of its root », « A subcategory follows its root when the root loses its colour »; corrected after the review of 2026-12-02). `item_count`: its items plus its subcategories', one `GROUP BY` over `items`.
- Content types and tags: `item_count` from `items` and `item_tags`; the server's counts are ignored (ADR-0035).
- One item: `SELECT item FROM items WHERE id = ?`, parsed; the only read of the complete JSON.
- Implementation (2026-12-02): `listCategories` answers the contract's `Category` (from its stored `row`) with `display_color` and `item_count` computed and a `subcategories` array; `listContentTypes` and `listTags` answer `ContentType` and `Tag` with the computed `item_count`, all by name (`localeCompare` in French). A card (`LibraryEntry`) holds the `summary` as received, its category `{ id, name, color, root }` and type name when the copy holds them, and its present tags; `getItem` answers the `Item` as received (its `tag_ids` included).

### D15. React glue

- `SyncProvider`, mounted in `src/app/_layout.tsx` above the stack, opens the copy once (`expoCacheDb`, `openCopy` with the fingerprint of `readConfig()`), creates the engine with `apiClient`, calls `sync()` once mounted; on `AppState` `background` it calls `cancel()`; on `active` coming from `background`, `sync()` (spec « The app syncs when it starts and when it comes back to the foreground »).
- It exposes `useSyncState()` (`useSyncExternalStore`), `useRequestSync()` (pull to refresh) and the database for the queries; after each applied page and each replacement it invalidates the TanStack Query keys under `['offline']`, which the library's queries will use. This is the copy of server data conventions-app otherwise forbids in local state: documented there as the exception.
- The home screen is unchanged; nothing renders the state yet.
- Implementation (2026-12-02): `SyncProvider` takes an optional `engine` (the tests give one on `node:sqlite` and the fake server); by default it creates one with `openOfflineCopy` and `apiClient`. The context and the hooks are in `useSyncState.ts`: `useSyncState()`, `useRequestSync()`, `useOfflineDatabase()` (a function answering the copy or `null`), and `OFFLINE_QUERY_KEY` (`['offline']`). The return to the foreground is any `active` after a `background`, whatever came between (iOS may pass through `inactive`).

## Paths touched

- App: `app/src/features/offline/**` (new), `app/src/app/_layout.tsx`, `app/package.json` and `package-lock.json` (`expo-sqlite`), `app/jest.config.js` and `app/jest.globalSetup.js` (the `node:sqlite` warning, D1), `app/eslint.config.js` (`node:*` imports, D1), `app/src/testing/captureConsole.ts` (D1). `app.config.ts` unchanged: no plugin option is set, FTS5 is on by default.
- No Go package, no `api/openapi.yaml` operation or schema, no server migration, no prompt or fiche schema, no eval run.
- Docs: `docs/dev/conventions-app.md` (« Données »: the copy, `CacheDb`, one writer, caches folder, no log, the exception to « no copy of server data »), `docs/dev/testing.md` (« Appli »: `node:sqlite`), `docs/glossary.md` (« Copie locale », « Copie suivante », « Synchronisation complète / incrémentale », « État de la synchronisation »; « Index de recherche » stays the server's, the copy's is « index local »), `docs/spec-v1.md` (« Hors ligne »), `docs/metier.md` (RG-98: the copy stays readable until the full sync replaces it; RG-92: the copy is out of the iPhone's backups, both dated 2026-12-02), `docs/backlog.md` (E5-09 split: reading and search done, offline writes open; palette constraint on the future colour change; the item-sequence invariant for E4 writes).

## Guarantees

- **user_id (RG-90)**: rows come only from `GET /api/sync`, filtered by the server; the fingerprint empties a copy filled through another token or server. Content types are shared by design (ADR-0022).
- **Private items (RG-12, RG-92)**: in the copy, out of the iPhone's backups, never logged; this change sends nothing but `GET /api/sync` to the user's server.
- **Budget (RG-81)**: not applicable.
- **Logs**: none in the offline module; reviewed (`git grep -n console app/src/features/offline` empty).

## Risks / Trade-offs

- **The fiche's text is built by the app**: a later change of `SearchText` is not followed until `searchText.ts` changes; both reference each other in comments.
- **Writes the server does not propagate**: a merge of tags or categories (E4) that rewrote only `item_tags` on the server would leave the copy stale until a full sync; the write API must advance the item's sequence (sent to its session and noted in the backlog on 2026-12-02).
- **Default colour**: a change of the server's default colour reaches the copy only through rewritten categories; the palette change must rewrite them (backlog).
- **SQLite versions differ** (3.53.3 on the iPhone, 3.50 in jest); the simulator run (task 8) checks the real `expo-sqlite`.
- **Checked on the simulator on 2026-12-02** (iOS 27.1, `make build-ios-sim` with a throwaway token, local backend holding four fictitious notes, task 8.1): the copy is created in `Library/Caches/SQLite/hippo-cache.db` and nothing in `Documents`; schema version 1, `auto_vacuum` 2; a first run with a bundle lacking the token got `401` and left the copy empty; with the token, the fingerprint changed and the copy was emptied, then the full sync filled it through the next copy (no `next_*` table left, the three secondary indexes present on the live tables, token and last success written); coming back to the foreground sent an incremental sync that added a note captured meanwhile. The index built by the device's SQLite answered `"CREME"* "brulee"*` with « Crème brûlée à la vanille de Madagascar » (read with the host's `sqlite3` on a copy of the file; no screen of this change runs a search). Ligatures are not folded (`oeufs` does not find « Œufs »), as on the server (read-api, Risks).
- **Synchronous tests, asynchronous device**: `node:sqlite` does not interleave like `expo-sqlite`; the chained writer is the same code in both adapters, and a test reads between two pages.
- **`node:sqlite` is experimental in Node 22**: its warning is silenced in jest; a later Node major could change its API; the adapter is a few lines.
- **A `410` after a restore shows, for the time of a full sync, items the restore lost** (decided on 2026-12-02).
- **iOS may empty the caches folder**: the next opening syncs fully; offline reading is empty until then (decided on 2026-12-02).

## Migration Plan

New local database at first launch; nothing to migrate. Rollback: an older build ignores `hippo-cache.db`.

## Open Questions

None. The field the « Reprendre » query needs is asked of the write API's session and lands in the `library` change.
