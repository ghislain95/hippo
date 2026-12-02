# Proposal

Backlog story: **E5-09 — Offline** (reading and search part; offline writes stay open, see Non-goals). First of two changes decided with Ghislain on 2026-12-02: `offline-cache` (this one, the foundation), then `library` (E5-03, the screen that reads it).

Rules: RG-11, RG-12, RG-51, RG-57, RG-58, RG-59, RG-77, RG-78, RG-79, RG-90, RG-95, RG-96, RG-97, RG-98 · ADRs: ADR-0004, ADR-0012, ADR-0016, ADR-0017, ADR-0018, ADR-0022, ADR-0024, ADR-0027, ADR-0031, ADR-0033, ADR-0035.

## Why

Since the read API (E4-01, E4-02, E4-09), the server can answer every item, but the app still shows none. ADR-0018 says the app reads a local copy in `expo-sqlite`, filled by `GET /api/sync`, so that reading and search work without the NAS (RG-97). That copy, the sync that fills it and the queries that read it are the foundation the library (E5-03) and the fiche (E5-04) stand on; they are built and tested on their own first, without any screen.

## What Changes

- **New dependency `expo-sqlite`** (SDK 58 version, installed by `npx expo install`), foreseen by ADR-0018 and accepted by Ghislain on 2026-12-02. FTS5 must be available in the SQLite it ships; the design checks it in the installed version's documentation and the config plugin options.
- **Local database** (`offline cache`), a disposable copy of the server, decided on 2026-12-02:
  - tables for items, the tags of each item, categories, content types and tags; an item keeps, as columns, every field a filter or an order needs (content type, category, pinned, read status, processing status, private, kind, creation date, update date) and the complete `Item` as JSON for everything else (the fiche included);
  - a local full-text index (FTS5) with the server's tokenizer, `unicode61 remove_diacritics 2`, on the title, the text of the fiche, the capture note, the annotations and the tag names;
  - the sync state: the last `sync_token`, when the last sync succeeded;
  - a schema version (`PRAGMA user_version`) with numbered migrations; a migration that cannot convert the copy drops it and syncs everything again;
  - **stored out of the iPhone's backup** (`Library/Caches`, never `Documents`, where `expo-sqlite` puts a database by default): the copy holds private items, and RG-92 lets data leave the NAS only towards the AI (decided by Ghislain on 2026-12-02). iOS may empty that folder when space runs out: the app then syncs everything again.
- **Sync** (`GET /api/sync`, ADR-0035), decided on 2026-12-02:
  - a full sync (no token, or no copy yet) writes into a separate copy and replaces the current one at once at its last page; an incremental sync applies its pages as they come, live rows by id, tombstones by deleting the row; the new token is kept only after the last page;
  - it starts when the app opens, each time it comes back to the foreground, and on demand (pull to refresh, used by the library); only one sync runs at a time, a second request joins the running one; no timer;
  - on `410 sync-expired` (another database epoch, a restored backup, a token older than 30 days), the app syncs everything again; the current copy stays readable until the new one replaces it at the last page, and if the network drops meanwhile the current copy stays and the next sync starts over (RG-98, decided on 2026-12-02);
  - a row that references a row not received yet (a category changed during the pages) is tolerated until the next sync;
  - an error of the network keeps the copy as it is and the app reports « offline »; a `401` reports a refused token; any other error keeps the copy and is reported as a failed sync.
- **Sync state for the screens**: never synced, syncing (with the number of rows received), up to date (and since when), offline (with the time of the last success), full resync in progress, token refused.
- **Local queries** (what the library and the fiche will read):
  - the library list: live items newest first; filters by content type, category (with its subcategories), tags (every one required), read status, pinned, À trier (no category), combinable with each other and with the search (RG-96); pinned items first within a category, never during a search nor in À trier (RG-77);
  - the search, always local even online (decided on 2026-12-02): every word required, as a whole word or the start of a word, ignoring case and accents; the query is never read as search syntax; ordered by relevance with the title weighing 10, then newest first (RG-95, as the server);
  - categories as a tree with their colour (RG-59, see « After the adversarial pass »), content types and tags, each with the number of the user's live items computed from the copy (ADR-0035);
  - one item by id, complete.
- **Tests on a real SQLite**: the cache talks to the database through a small interface; in jest, its implementation runs on Node's built-in SQLite (`node:sqlite`, FTS5 included, no npm package), so no test mocks SQLite (ADR-0033). The network is simulated at the generated client, as the conventions require.

## After the adversarial pass (2026-12-02)

Technical decisions (session, from the pass; none reopens a decision of Ghislain):

- **Colours**: the copy keeps each category's own `color` and computes the colour to show as the server does (RG-59): its own colour, else the colour its root shows, else the `display_color` received; a root recoloured or uncoloured therefore changes its subcategories without the server rewriting them. The default colour is a server constant: the change that sets the palette must rewrite every category whose shown colour changes (noted in the backlog).
- **Rows the server does not rewrite**: renaming or deleting a tag, or deleting a category or a content type, rewrites only that row on the server. The copy therefore derives everything from the rows it holds: an item's tag names, the index's tag column and the filters only use tags, categories and types still present; after each page (and at the replacement of a full sync) the items of the page and the items carrying a tag received or removed in it are reindexed. An item whose category was deleted is neither in À trier nor under any category filter, as on the server (`backend/internal/store/reading.go`). For the write API (E4-03 to E4-05, another session): any write that changes what an `Item` answers (a merge, a move, a reference removed) must advance the item's modification sequence; noted in the backlog and in the shared notes.
- **The copy is bound to its server and token**: a fingerprint of the server URL and the token (never the token itself) is kept; a copy filled for another fingerprint is dropped and synced again (RG-90).
- **Dates** are kept as milliseconds: the API answers `created_at` without trailing zeros (`10:00:05Z`, `10:00:05.5Z`), which do not sort as text.
- **Cards** read a summary kept beside the complete `Item`, never the fiche.
- **Sync requests during a sync**: one more sync runs right after the running one (a capture shared meanwhile is never missed), never more than one waiting. Going to the background cancels the running sync without reporting « offline »; coming back starts a new one.
- **Bounds and errors**: each page is bounded (no answer within 30 seconds → offline); `502`, `503` and `504` are « offline » like no answer (the extension's rule; the Tailscale sidecar answers `502` during the nightly update); `500` is « failed » and is not retried in a loop; a `400` on an incremental sync starts a full sync once; a `410` during a full sync restarts it once.
- **An interrupted full sync resumes** from its last applied page at the next sync (its cursor stays valid while its bound is younger than 30 days); a `400` or `410` on that cursor starts it over. The current copy stays readable until the replacement, as decided.
- **Device check**: the change ends with a run on the simulator (opening, accented search, full sync), not only a build.

After the adversarial pass, decided by Ghislain on 2026-12-02:

- **Backup**: the copy lives in `Library/Caches`, out of the iCloud and computer backups (RG-92).
- **« Reprendre la lecture »** shows the item « En cours » whose reading position moved most recently, from a date the server writes when the position or the read status changes: a contract change of E4-04, asked of the write API's session (`edit-and-delete`) on 2026-12-02. The query moves to the `library` change, which starts after that pull request is merged; `updated_at` is not used (it also moves on a pin, an annotation, a correction or a nightly reanalysis).

## Capabilities

### New Capabilities
- `offline-cache`: the app's local copy of the user's library: how it is filled and kept in step by `GET /api/sync`, what happens on `410`, an error or an interrupted sync, the sync state shown to the screens, and the local list, filters, search and counts that read it.

### Modified Capabilities
None. `offline-sync` describes what the server answers and stays unchanged; `app-shell` is unchanged (the home screen stays until the library replaces it).

## Non-goals

- Any screen: the library, its cards, search field and filters come with the `library` change (E5-03), after its mockups are validated; the home screen is unchanged.
- **Offline writes** (capture, pin, annotations, reading position replayed when the network comes back): out of scope while the write API (E4-03 to E4-05) is being built; they come with the fiche's actions (E5-04). E5-09 stays open for that part (decided on 2026-12-02).
- Images: cached on demand with the fiche (E5-04, ADR-0018), never synced in advance.
- A sync in the background or on a timer.
- The search index of the server (`search_text`) is not in the contract: the app builds the text of the fiche itself from the synced `Item`; small differences with the server's search are accepted (Risks of the design).
- The colour palette of the starting categories: a backend change proposed after the write API (decided on 2026-12-02).
- Any change to the backend or to `api/openapi.yaml`.

## Impact

- **AI cost**: none.
- **Private items**: synced to the iPhone like every item of the user (RG-11, the server already answers them); the copy stays in the app's own caches folder, out of the iPhone's backups (RG-92), nothing of it is logged or sent anywhere; nothing goes to the AI (RG-12).
- **Persisted data**: a new local database on the iPhone, disposable (dropped and synced again on any doubt); no change to the server's data.
- **API contract**: none (reads `GET /api/sync` as specified by `offline-sync`).
- **Prompt and fiche schemas**: none (the fiche is stored as received).
- **Dependencies**: `expo-sqlite` (accepted on 2026-12-02); a native module, so the change passes `make build-ios-sim` before its pull request.
- **Code**: `app/src/features/offline/` (database, migrations, sync, queries, state), the root layout (starts the sync), tests and fixtures; `docs/dev/conventions-app.md`, `docs/dev/testing.md`, `docs/glossary.md`, `docs/spec-v1.md`, `docs/backlog.md`.

User QA: no (nothing visible changes in the app; the library change carries the QA).
