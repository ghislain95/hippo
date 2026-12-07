# Design

## Context

See proposal.md for why and what, and `mockups.md` for the validated screens (S1 to S5). Today Réglages is `features/settings/SettingsScreen` (server pill, last sync, item count, version, « Synchroniser maintenant ») behind the `settings` route, a `formSheet` of the root Stack. Everything the change shows already exists on the server (`getStats`, `retryItem`, `exportArchive`, contract 0.8.0) or in the copy (`items.status`, `items.item` holding `last_error`). The fiche (change `item-fiche`) already owns the « Relancer » network action (`features/fiche/useFicheActions`, `retry`).

Touched: `app/src/features/settings/` (screen, sections, `useStats`, `BudgetAlert`, theme choice, export), `app/src/features/today/TodayScreen.tsx`, `app/src/features/offline/queries.ts` (failed items), `app/src/ui/theme/` (theme choice applied), `app/src/ui/dates.ts` (next month), `app/src/api/download.ts` (new), `app/src/app/_layout.tsx`, `app/src/testing/renderApp.tsx`, `app/package.json`. No Go package, no `api/openapi.yaml` operation or schema, no migration (server or copy), no prompt or fiche schema.

## Goals / Non-Goals

**Goals:** every scenario of `settings-screen`, the modified `app-shell` theme requirement and the `today` budget alert, testable in jest with fakes at the native boundaries only (appearance, key-value store, file system, share sheet), and the real HTTP, copy and sync engine everywhere else.

**Non-Goals:** a shared « network action » abstraction beyond what `useFicheActions` already is; any change to the sync engine or the write queue.

## Decisions

### D1. Theme choice: a context over iOS, plus the native override

`ui/theme/themeChoice.tsx` holds `ThemeChoice = 'auto' | 'light' | 'dark'` in a React context (`ThemeChoiceProvider`, `useThemeChoice()` → `{ choice, setChoice }`). `useTheme()` becomes `themeFor(choice === 'auto' ? useColorScheme() : choice)`: every screen, the navigation theme and `categoryColour` follow at once, and jest sees the tokens change without a native module. `setChoice` also calls `Appearance.setColorScheme(choice === 'auto' ? 'unspecified' : choice)` so that what iOS draws (native bars, sheets, alerts, the share sheet, `StatusBar style="auto"`) follows too (`node_modules/react-native/Libraries/Utilities/Appearance.js:113`, RN 0.88.1: `'auto'` and `'unspecified'` both remove the override).

- Alternative: only `Appearance.setColorScheme` and keep `useColorScheme()`. Rejected: in jest `NativeAppearance` is absent and the call does nothing, so no scenario could be tested; and the context makes the choice synchronous for the first frame.
- `ThemeChoiceProvider` wraps everything in `_layout.tsx`, above `QueryClientProvider`. It reads the stored choice once at mount and renders `null` until then (a few milliseconds; the splash is still shown), so the first screen is drawn in the right theme. A read that fails or a value outside the three counts as `auto` (scenario « An unreadable choice is Automatique »).

### D2. Theme choice store: `expo-sqlite/kv-store`, behind an interface

`features/settings/themeChoiceStore.ts` exports `ThemeChoiceStore = { read(): Promise<string | null>; write(choice): Promise<void> }` and `createThemeChoiceStore()`, the only importer of `expo-sqlite/kv-store`: `new SQLiteStorage('hippo-settings.db')`, key `theme`, async API only (`getItem`, `setItem`; `node_modules/expo-sqlite/src/Storage.ts:29`, expo-sqlite 58.0.18). The file is in expo-sqlite's default folder (`Documents/SQLite`), so it is in the iPhone's backups: it holds one preference, no item data (RG-92 is about the copy). It is a separate file from the copy (`Library/Caches`), so erasing or replacing the copy never touches it.

- Alternatives: a row in the copy (erased with it, Q1 B); AsyncStorage (new dependency, Q1 C).
- Tests: `renderApp` mocks `@/features/settings/themeChoiceStore` with an in-memory store that outlives one `renderApp` call within a test (`relaunch()` keeps it), as the copy is mocked by `appEngine`. The ESLint rule that keeps `expo-sqlite` to `db/expoCacheDb.ts` gains this second file (`no-restricted-imports` override), documented in conventions-app « Dépendances ».
- `setChoice` writes then applies; a failed write still applies the choice for the session (it would be « Automatique » at the next launch), silently: nothing to tell the user that changes what they can do.

### D3. Statistics: one query shared by Réglages and Aujourd'hui

`features/settings/useStats.ts`: `useQuery({ queryKey: ['stats'], queryFn, retry: false, networkMode: 'always', gcTime: Infinity, refetchOnMount: 'always' })`, the request bounded to 10 s like `useHealth` (`HEALTH_TIMEOUT_MS`, reused). TanStack keeps `data` when a later fetch fails, and `dataUpdatedAt` dates it: the « last answer of the session » is the query cache itself, never written to disk (Q3). Hook result: `{ stats: Stats | null, answeredAt: number | null, stale: boolean }`, `stale` when the last fetch failed after a success (« Chiffres d'il y a N min. », `formatAgo`).

- Aujourd'hui calls the same hook (its mount, and each return to its tab through `TabFocusContext`, as `useCopyQuery`), so one answer serves both screens and the alert is coherent. Aujourd'hui shows nothing without an answer.
- Formatting is pure (`features/settings/statsText.ts`): `formatUsd(1.2391)` → « 1,24 $ » (two decimals, comma, non-breaking space before `$`); the budget without decimals when whole (« 5 $ »); queue « 1 élément » / « N éléments »; gauge ratio `min(1, cost / budget)`, `1` when the budget is 0; its accessibility label « Coût du mois : 1,24 $ sur 5 $, 25 % ».

### D4. Budget alert: one component, next month in Paris

`features/settings/BudgetAlert.tsx` draws the alert of S2 and S4 (`accessibilityRole="alert"`, danger tint at 12 % on `surface`, as conventions-app « Couleurs »); optional `onPress` (Aujourd'hui: `router.push('/settings')`). The text's month comes from `ui/dates.ts` `formatNextMonthStart(now)` → « 1er janvier », computed with `Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', … })` (the server's month is Paris time, statistics spec). Hermes' `Intl` with `timeZone` on iOS: **unverified**, checked on the simulator (task 7).

### D5. Failed items: a copy read, and the fiche's own « Relancer »

`queries.ts` gains `listFailed(db)` → `FailedEntry[]` (`id`, `title`, `isPrivate`, `categoryPath | null`, `lastError | null`), `WHERE status = 'failed' ORDER BY updated_ms DESC, id`, names resolved as `listItems` does, `last_error` read from the `item` JSON. Read by `useCopyQuery(['failed'], listFailed)`, so it is offline and follows each sync. Reason words come from the fiche (`features/fiche/texts.ts`), never duplicated; `null` or an unknown code → « Analyse en échec ».

Each row (`FailureRow`) uses `useFicheActions(item.id, () => undefined)` and calls `retry` only: the same mutation key `['fiche']`, bound, `busy` rule with the management writes, sync after, alerts (`actionAlertOf`) — conventions-app « Écritures d'un élément » holds as is. `pending === 'retry'` shows « Envoi… ». Offline (sync state `offline`) the button is replaced by the note; a private item never renders the button (RG-14). Pressing the row opens `/item/<id>` in Aujourd'hui's stack after closing the sheet (`router.dismiss()` then `router.push`), the path `+native-intent` already uses.

- Alternative: a `retry` mutation of Réglages' own. Rejected: two paths for one write (conventions: « aucun chemin d'écriture n'est dupliqué »).

### D6. Export: native download in `api/download.ts`, share sheet, temporary file

`api/download.ts` is the second HTTP entry point of the app, next to `client.ts`, for the one non-JSON body (contract 0.8.0: « downloaded natively »). It exports `downloadExport({ onProgress, signal })` and `clearExports()`, built on `expo-file-system` (`File.downloadFileAsync(url, directory, { headers, onProgress, signal, idempotent: true })`, `Paths.cache`, `Directory`; `node_modules/expo-file-system/build/File.d.ts:75`, `NetworkTasks.types.d.ts:14`). The URL and the `Authorization: Bearer` header come from `readConfig()`, as `client.ts` does. The destination is the folder `Paths.cache/export/` (`Library/Caches`, excluded from backups); the file name is the server's (`Content-Disposition`). A non-2xx status rejects without leaving a file (`node_modules/expo-file-system/ios/FileSystemDownload.swift:140`); a broken connection rejects (the server aborts on failure after the first byte, markdown-export spec), so a truncated archive is never shared.

`features/settings/useExport.ts` drives it: confirmation (`dialogs.confirm`, texts of S5) → `clearExports()` → download with progress in state (« Préparation de l'archive… 2,4 Mo », `bytesWritten / 1e6`, one decimal, comma) → `Share.share({ url: file.uri })` (react-native, iOS `url` accepts a file URL) → `clearExports()` in a `finally`, whatever the sheet answered. A failure: `tell` « L'export n'a pas abouti. » with « Réessayer » (asks the confirmation again). `clearExports()` also runs once at launch (`_layout.tsx`), for an export interrupted by a kill. One export at a time (state `running`); disabled offline.

- Alternative: `expo-sharing` (new dependency; RN `Share` suffices on iOS). The legacy `createDownloadResumable` (deprecated API).
- Tests: `renderApp` mocks `expo-file-system` with an in-memory folder: `downloadFileAsync` records the URL and headers, answers through `FakeWrites` (status, bytes, progress), and `Share.share` is a spy that resolves when the test closes the sheet. A test also reads that no file is left.

### D7. Réglages layout

`SettingsScreen` becomes a `ScrollView` of grouped sections (`SettingsSection`: muted caption title, `surface` group with radius `control`, rows separated by hairlines) in the order of the `settings-screen` spec. The server pill becomes a row with a dot (same texts, same `alert` role). `SettingsRow` is reused; new `ChoiceSegment` for the theme (three `Pressable` with `accessibilityRole="button"` and `selected` state, each ≥ 44 pt, wrapping under accessibility text sizes per `ui/textScale`). Texts of S1 to S5 as written in `mockups.md`.

### D8. Logs

No `console` call in `features/settings/` nor `api/download.ts`; a caught error keeps nothing but its kind. Review check: `git grep -n console app/src/features/settings app/src/api/download.ts` empty; the jest scenario « Réglages logs no content ».

### Private items, user_id, budget

No server path changes: `user_id` filtering and the budget guard stay the server's (statistics spec). « Relancer » is never rendered for a private item and the server refuses it anyway (`409 private-item`); jest proves no retry request leaves for one. « Relancer » is not blocked by the budget (it sends nothing to the AI, RG-35, RG-81). The export holds private items by design (RG-92 as made precise by E4-10); the confirmation says so.

## Risks / Trade-offs

- [The theme file is in the iPhone's backups] → one preference, no item data; accepted (Q1).
- [Rendering `null` until the choice is read delays the first frame] → a single key read on a local file; the splash covers it. If it ever fails, `auto`.
- [Statistics read at each opening of Aujourd'hui] → one small request; `refetchOnMount` only on mount and tab focus, never on a timer.
- [`Intl` time zone support in Hermes] → unverified; simulator check; fallback if unsupported: the phone's local month (the user lives in Paris), noted in this design if used.
- [A share sheet target that reads the file after the sheet closes] → iOS copies the file for « Enregistrer dans Fichiers » and AirDrop before completion; checked at the grouped QA.
- [Two importers of `expo-sqlite`] → the kv-store opens its own file and never the copy; the lint override names the one file.

## Migration Plan

No server change, no copy migration. At the first launch of the new build, `hippo-settings.db` is created on the first write of a choice; without it, « Automatique ». Rollback: an older build ignores the file. `expo-file-system` is installed with `npx expo install expo-file-system` (same version as the one `expo` already embeds); `make doctor-app-versions` runs on the PR since `package.json` changes; `make build-ios-sim` before the PR (native dependency declared).

## QA checklist (grouped QA, iPhone)

- Force Sombre and Clair: native bars, sheets, alerts and the share sheet follow; relaunch keeps the choice.
- Figures online, then in airplane mode (dated figures, « Disponible avec le réseau » after a cold start).
- « Relancer » a real failed item; it leaves the list after the sync.
- Export: confirmation, progress, share to Files and AirDrop, open in Files and Obsidian; the app keeps no file.
- Budget alert (set `MONTHLY_BUDGET_USD=0` on a test run): Réglages and Aujourd'hui.

Session texts to validate (not in a mockup): « Chiffres d'il y a N min. » without « Hors ligne. » (mockups.md, deviation), the alert « L'export n'a pas abouti. » / « Réessayer », « Envoi… », « Analyse en échec ».
