# Tasks

No contract, server or local migration, prompt or fiche schema change: the work starts with the dependency and the queries. Every scenario has one jest test with its exact title; the copy in a test is a real SQLite filled by fake sync pages (testing.md).

## 1. Dependency and lint

- [x] 1.1 `npx expo install expo-symbols` (accepted by Ghislain on 2026-12-03); check its API in the installed package; `ui/Icon`
- [x] 1.2 `no-restricted-imports` for the transitive packages (D11)

## 2. Copy: queries and engine

- [x] 2.1 Tests first: the `offline-cache` delta scenarios; the volume test gains `hasFiche` and the count
- [x] 2.2 WHERE builder, `countItems`, `hasFiche`, `itemToResume`, `getEntry` (D3)
- [x] 2.3 Tests first, then `itemsReceived`, notifications of visible changes only, grouped invalidations (D4)

## 3. Shared pieces

- [x] 3.1 Tests first: dates and `useNow` (midnight, clock changes, forms), `highlight`, colour validation and tint; `TZ` in the jest configuration
- [x] 3.2 `dates.ts`, `useNow`, `highlight`, `colour.ts`, `useCopyQuery`

## 4. Navigation

- [x] 4.1 Tests first: the tab, Réglages button and cold-start scenarios of `app-shell`
- [x] 4.2 Routes and layouts (D1); `features/home/` removed (its files are listed for the main session to delete)

## 5. States and Réglages

- [x] 5.1 Tests first: sync line, full-screen states, resync, Réglages, theme, text sizes, token, logs (`app-shell`)
- [x] 5.2 `SyncLine`, `CopyGate`, `SettingsScreen`, bounded health check (D5, D10)

## 6. Library

- [x] 6.1 Tests first: the `library` scenarios of the list, card, search, filters, sheets, counts, empty states, pull
- [x] 6.2 `LibraryScreen`, `ItemCard`, `FilterChips`, `FilterSheet`, `LibraryFilters`, `openLibrary` (D2, D6, D7)
- [x] 6.3 Tests first, then `ItemScreen` (D9)

## 7. Aujourd'hui

- [x] 7.1 Tests first: the `today` scenarios
- [x] 7.2 `TodayScreen`, `ResumeCard`, `ReadingBlock`

## 8. Documentation

- [x] 8.1 doc-keeper: the docs of « Paths touched », with the decisions of 2026-12-03 dated

## 9. Device check

- [x] 9.1 `make build-ios-sim`, then the iPhone 18 Pro simulator with a local backend and fictitious items: tabs, large title, search, chips, sheets, card to item and back, « Tout voir » with an item opened, pull, offline, light and dark, maximum text size; record the result in the Risks; light and dark screenshots for the grouped QA

## 10. Checks

- [x] 10.1 `make check` green
- [x] 10.2 `code-reviewer` on the uncommitted diff, `/web-design-guidelines` on the screens, no 🛑 or 🔴 left
- [x] 10.3 `/opsx:verify`
- [x] 10.4 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
