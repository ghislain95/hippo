# Proposal

## Why

The app shell and the share extension ship (E5-01, E5-02), and the nightly analysis writes fiches (E3), but the app still shows nothing: `GET /api/items`, `GET /api/items/{item_id}` and `GET /api/sync` answer `501`. The library (E5-03) and the fiche screen (E5-04) read the offline cache that `/api/sync` fills (ADR-0018), and the server-side search is the online way to find an item. This change implements backlog stories **E4-01 — Lister, filtrer et chercher**, **E4-02 — Détail d'un élément** and **E4-09 — Synchronisation pour le hors ligne**.

## What Changes

- **Full-text index.** A migration creates `items_fts`, an FTS5 table over each item's title, flattened fiche (`search_text`, filled by the analysis since E3-05), capture note, annotations and tag names, tokenizer `unicode61 remove_diacritics 2` (ADR-0024, spec-v1 « Modèle de données »). It is kept current by triggers on `items`, `item_tags` and `tags`, and filled once from the existing rows. Deleted items are not searchable.
- **`GET /api/items` (`listItems`)** is implemented (E4-01, RG-95, RG-96):
  - filters `type` (key), `category` (id, its subcategories included), `tag` (id, repeated = every tag required), `status`, `read_status`, `pinned`, `unsorted` (À trier: no category), combinable with each other and with `q`; private items are listed and searchable like the others (RG-11);
  - `q` (decided with Ghislain on 2026-11-30): every word of the query must match, as a whole word or as the start of a word (`kube` finds « Kubernetes »), ignoring case and accents; the query is never passed to FTS5 as syntax, so quotes, `*`, `-`, `OR` or `NEAR` in it are plain characters;
  - order: without `q`, newest first (`created_at`, then `id`); with a `category` filter and no `q`, pinned items first (RG-77); with `q`, by relevance only, a match in the title weighing more than elsewhere, then newest first, a `category` filter included; `unsorted` (À trier) is not a category and never puts pinned items first (decided with Ghislain on 2026-11-30, RG-77 and RG-95 made precise);
  - a duplicate capture (RG-04) keeps the item's first `created_at`: a re-shared link does not move to the top;
  - cursor pagination (`cursor`, `limit` 1 to 100, default 50, `next_cursor` null on the last page); the cursor is bound to the filters and `q` it was issued for; a malformed cursor, or one reused with other filters, answers `400`; with `q`, pages are not guaranteed stable when the library changes between two pages (relevance depends on the whole library);
  - the bounds the generated code does not check (`limit`, `q`, `type`, repeated `tag`) are checked by the handler and answer `400`; a `q` with no searchable word answers an empty page;
  - each entry is an `ItemSummary`.
- **`GET /api/items/{item_id}` (`getItem`)** is implemented (E4-02): `200` with the complete `Item` (fiche, content type key, category id, tag ids, assets), never `content_text`; an unknown, deleted or another user's item answers `404` (RG-90). The response is the one capture and `PATCH` already build.
- **`GET /api/sync` (`syncChanges`)** is implemented (E4-09, ADR-0018, ADR-0035):
  - without `sync_token`, every live item, category, content type and tag of the user; with it, every row whose modification sequence is above the token's, deleted rows as tombstones `{id, deleted_at}` (a content type by its key);
  - rows in modification-sequence order across the four tables, page by page; the first page fixes the upper bound of the sequence so the pages form one consistent cut, and a row changed while paging comes back in the next sync; only the last page carries the new `sync_token`;
  - items never carry `content_text`; content types are shared by every user (ADR-0022), their `item_count` counts the user's items only;
  - each page is read in one read-only transaction; a row changed while paging rises above the page bound and comes in the next sync, which relies on the single writer committing in sequence order;
  - the token is opaque, versioned, and carries the sequence, the date the bound was fixed and the **database epoch**; the sync cursor carries the same and is checked the same way. A token or cursor older than 30 days, from another epoch, ahead of the current sequence or of an unknown version answers `410 sync-expired`, so that the app drops its cache and syncs everything; an unreadable token or cursor answers `400`.
- **Database epoch** (decided with Ghislain on 2026-11-30, RG-98 made precise): a random value stored in the database by the new migration. Every backup writes a new epoch into its own copy of the database, never into the live database; a restored backup therefore refuses every token issued by the live database (`410`) and the app resyncs everything by itself, instead of silently missing the items the restore brought back and keeping the captures it lost.
- **Shared content types** (decided with Ghislain on 2026-11-30): content types are shared by every user (ADR-0022), so the sync of one user carries every content type, a proposed type's `proposal_reason` written for another user's item included. Accepted as a V1 limit (a single user); the design states it and the isolation test names it as the only exception.
- **Contract** (`api/openapi.yaml`, contract first): descriptions of `listItems`, `getItem` and `syncChanges` made precise (search matching, order, `400` on a malformed cursor or token, `404` on a deleted item); no schema change; `info.version` bumped.
- **`docs/metier.md`**: RG-95 made precise with the matching rule and the order of search results (decided with Ghislain on 2026-11-30).

## Non-goals

- Lists of categories, content types and tags (`GET /api/categories`, `/api/content-types`, `/api/tags`): E4-07 and E4-08; the app gets them through the sync.
- Reading progress (`PUT /api/items/{item_id}/progress`, E4-04), corrections (E4-03), deletion and the 30-day purge of tombstones (E4-05), merges that leave tombstones (E4-07, E4-08). Until they exist, no tombstone is ever written, and the purge comes with the first story that writes one.
- The two-user isolation test over every route (E4-12); this change tests isolation for its own three routes (search, filters, detail, sync, a token used by another user), shared content types excepted.
- A purge-horizon expiry of tokens instead of the 30-day date: studied with E4-05, which writes the first tombstones.
- Semantic search (V1.5, ADR-0024); a `sort` parameter.
- The app's use of these routes (E5-03, E5-04).

## Capabilities

### New Capabilities

- `item-reading`: reading the user's items through the API — list, filters, full-text search, order, pagination and the detail of one item.
- `offline-sync`: the changes the app pulls into its offline cache through `GET /api/sync` — full and incremental sync, tombstones, paging, token and expiry.

### Modified Capabilities

- `backup`: a backup writes a new database epoch into its copy of the database, so that a restored database refuses the sync tokens of the live one.

`api-conventions` already covers `400` for a request that breaks the contract and `404` for another user's resource; `item-editing` already requires every `Item` answered to carry its type, category, tags and fiche.

## Impact

- **Stories**: E4-01, E4-02, E4-09; inherited point of E2-05 (the index reads the title written by the extraction, RG-26).
- **Business rules**: RG-04 (first capture date kept), RG-11, RG-13 (À trier), RG-77 (made precise), RG-79 (tombstones without content), RG-90, RG-95 (made precise), RG-96, RG-97, RG-98 (made precise: resync after a restore).
- **ADRs**: ADR-0038 (384 MB memory limit: the index stays small at V1 scale), ADR-0039 (backups on the NAS: the copy gets a new epoch), ADR-0004 (SQLite FTS5), ADR-0018 (offline cache), ADR-0022 (shared content types; the `proposal_reason` of a proposed type is visible to every user, accepted V1 limit), ADR-0024 (full-text search in V1), ADR-0035 (identifiers, modification sequence, sync token, `410`), ADR-0032 (goose migration).
- **AI cost**: none. Reading only; nothing is sent to the AI.
- **Private items**: listed, searchable and synced like the others (RG-11), only to their owner; nothing leaves the NAS; request logs keep route and status, never `q`, a token or item content.
- **Persisted data**: one new migration (`items_fts` and its triggers, filled from the existing rows; the database epoch; read indexes on `items`); no existing column changes, no data removed. The index adds roughly the size of the indexed text to the database. Backups: each copy gets a new epoch, the live database is never written by a backup.
- **API contract**: descriptions of three operations made precise, `info.version` bumped; no schema change; `make generate` refreshes the bundled contract and the generated code.
- **Prompt and fiche schemas**: none.
- **Dependencies**: none (FTS5 is built into `modernc.org/sqlite`).
- **User QA: no** (no visible change in the app until E5-03).
