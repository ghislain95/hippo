# Tasks

No contract, server migration, prompt or fiche schema change in this change: the work starts with the dependency and the local schema. Every test runs on a real SQLite file (`node:sqlite`) in a temporary folder; the starting state is set by syncing fake pages, never by copied SQL (testing.md).

## 1. Dependency and database seam

- [x] 1.1 `cd app && npx expo install expo-sqlite` (accepted by Ghislain on 2026-12-02); check the installed version's FTS5 build flag, default folder and transaction API against the design's Context, and correct the design if they differ
- [x] 1.2 Tests first: « The copy goes to the caches folder », « An unexpected default folder is refused »; then `db/cacheFolder.ts` (D2)
- [x] 1.3 `db/CacheDb.ts`, and its `node:sqlite` implementation for tests (`testing/nodeCacheDb.ts`, `testing/node-sqlite.d.ts`) with the chained writer and a second connection for reads (D7); a test proves FTS5 with `unicode61 remove_diacritics 2` and `bm25` through it; the `ExperimentalWarning` silenced in jest only
- [x] 1.4 `db/expoCacheDb.ts` on `expo-sqlite`: caches folder, WAL, `write` on `withExclusiveTransactionAsync`, chained (D1, D2, D7)
- [x] 1.5 Fixtures `app/src/features/offline/__fixtures__/`: builders of `Item`, `Category`, `ContentType`, `Tag` and `SyncPage` typed by `schema.gen.ts`, fictitious data only; a fake server behind `createApiClient({ fetch })` (scripted pages, `400`, `401`, `410`, `500`, `502`–`504`, no answer, held answer, records each request)

## 2. Schema, opening, fingerprint

- [x] 2.1 Tests first: « A new copy is created at the current version », « A copy of an unknown version is dropped and refilled » (the refill part in 4.1), « A copy filled for another token is emptied » (the sync part in 4.1); next tables left by a killed app are dropped at opening
- [x] 2.2 `schema.ts`: version 1 (D3), `openCopy` with versions, leftovers and fingerprint (D4)

## 3. Search text and query words

- [x] 3.1 Tests first: `searchText` on the cases of `backend/internal/analysis/searchtext_test.go` and on every example of `docs/prompt/schemas/examples/`; the words and expression on the table of `TestSearchWords` (`backend/internal/library/list_internal_test.go`), `ᦰ` and `title:citron` included
- [x] 3.2 `searchText.ts` (D11) and `searchQuery.ts` (D12)

## 4. Sync

- [x] 4.1 Tests first, filling and keeping: « A first sync follows every page and keeps the last token », « A private item is kept in the copy », « A full sync drops the rows it does not answer », « A full sync cut between two pages keeps the current copy », « The copy stays readable during a full sync », « Changed and new rows are applied », « Tombstones remove their rows », « A tombstone of an unknown row changes nothing », « An incremental sync cut between two pages keeps the old token », « Nothing changed keeps the copy and stores the new token », « An item in a category not received yet is listed », « An interrupted full sync continues from its last page », « A refused resume cursor starts the full sync over », the refill of « A copy of an unknown version is dropped and refilled », the sync of « A copy filled for another token is emptied »
- [x] 4.2 Tests first, refusals and runner: « A 410 starts a full sync that replaces the copy », « A full sync after a 410 cut by the network is a full sync again next time », « An unreadable token is replaced by a full sync », « A 400 on a full sync fails without a loop », « Requests during a sync run one more sync after it », « A capture made during a sync is received by the sync that follows », « A sync cancelled by the background is not offline »
- [x] 4.3 Tests first, state: « A sync in progress counts the rows received », « A successful sync reports up to date with its time », « No answer reports offline and keeps the copy », « A gateway error reports offline », « A page without answer within 30 seconds reports offline », « A 401 reports a refused token and keeps the copy », « A server error reports a failed sync and keeps the copy », « A refused token reports a full resync while the copy is kept », « A sync logs neither token nor content »
- [x] 4.4 `apply.ts` (D5, D6) and `sync.ts` (D8 to D10)

## 5. Local queries

- [x] 5.1 Tests first: « Items captured in the same second keep their order », « Items are listed newest first without the network », the six filter scenarios, « Pinned items come first in a category », « Pinned items keep their place without a category », the five search-matching scenarios, the three query-syntax scenarios, « A title match ranks first », « A search combines with filters », « An analysed item is found by its new title », « A renamed tag is searched under its new name », « A deleted item is not found », « A removed tag no longer finds nor filters its items », « An item received before its renamed tag is searched under the new name », « An item whose category was removed is neither in À trier nor in a category »
- [x] 5.2 Tests first: the four count and tree scenarios, the three colour scenarios, the two item scenarios; the volume test of D13 (10 000 items)
- [x] 5.3 `queries.ts` (D13, D14)

## 6. React glue

- [x] 6.1 Tests first: « The app syncs when it starts and when it comes back to the foreground », « A screen can ask for a sync », and going to the background cancels the running sync
- [x] 6.2 `SyncProvider.tsx`, `useSyncState.ts`, mounted in `src/app/_layout.tsx` (D15); the home screen's tests still pass unchanged

## 7. Documentation

- [x] 7.1 doc-keeper: `docs/dev/conventions-app.md` « Données », `docs/dev/testing.md` « Appli », `docs/glossary.md`, `docs/spec-v1.md` « Hors ligne », `docs/metier.md` RG-92 and RG-98 (decisions of 2026-12-02, dated), `docs/backlog.md` (E5-09 split, palette constraint, item-sequence invariant for E4), `app/CLAUDE.md` if a rule changes (design « Paths touched »)

## 8. Device check

- [x] 8.1 `make build-ios-sim` (native dependency added, conventions-app « Configuration au build »), then run the build on the simulator against a local backend (`make dev`) holding a few fictitious items: the copy opens in `Library/Caches/SQLite`, a full sync runs, an accented search answers through the real `expo-sqlite` (a temporary check, nothing committed); record the result in the design's Risks

## 9. Checks

- [x] 9.1 `make check` green
- [x] 9.2 `code-reviewer` pass on the uncommitted diff, no 🛑 or 🔴 left
- [x] 9.3 `/opsx:verify`
- [x] 9.4 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
