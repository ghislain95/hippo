# Design

## Context

See proposal.md for why and what, and `mockups.md` for the validated screens (S1 to S5). Today Réglages is `features/settings/SettingsScreen` (server pill, last sync, item count, version, « Synchroniser maintenant ») behind the `settings` route, a `formSheet` of the root Stack. Everything the change shows already exists on the server (`getStats`, `retryItem`, `exportArchive`, contract 0.8.0) or in the copy (`items.status`, `items.item` holding `last_error`). The fiche (change `item-fiche`) already owns the « Relancer » network action (`features/fiche/useFicheActions`, `retry`).

Touched: `app/src/features/settings/` (screen, sections, `useStats`, `BudgetAlert`, theme choice, export), `app/src/features/today/TodayScreen.tsx`, `app/src/features/offline/queries.ts` (failed items), `app/src/ui/theme/` (theme choice applied), `app/src/ui/dates.ts` (next month), `app/src/api/download.ts` (new), `app/src/app/_layout.tsx`, `app/src/testing/renderApp.tsx`, `app/package.json`. No Go package, no `api/openapi.yaml` operation or schema, no migration (server or copy), no prompt or fiche schema.

## Goals / Non-Goals

**Goals:** every scenario of `settings-screen`, the modified `app-shell` theme requirement and the `today` budget alert, testable in jest with fakes at the native boundaries only (appearance, key-value store, file system, share sheet), and the real HTTP, copy and sync engine everywhere else.

**Non-Goals:** a shared « network action » abstraction beyond what `useFicheActions` already is; any change to the sync engine or the write queue.

## Decisions

### D1. Theme choice: a context over iOS, plus the native override

`ui/theme/themeChoice.tsx` holds `ThemeChoice = 'auto' | 'light' | 'dark'` in a React context (`ThemeChoiceProvider`, `useThemeChoice()` → `{ choice, setChoice }`). `useTheme()` always calls `useColorScheme()`, then returns `themeFor(choice === 'auto' ? scheme : choice)` (no conditional hook): every screen, the navigation theme and `categoryColour` follow at once, and jest sees the tokens change without a native module. `setChoice` also calls `Appearance.setColorScheme(choice === 'auto' ? 'unspecified' : choice)` so that what iOS draws (native bars, sheets, alerts, the share sheet, `StatusBar style="auto"`) follows too (`node_modules/react-native/Libraries/Utilities/Appearance.js:113`, RN 0.88.1: `'auto'` and `'unspecified'` both remove the override).

- Alternative: only `Appearance.setColorScheme` and keep `useColorScheme()`. Rejected: in jest `NativeAppearance` is absent and the call does nothing, so no scenario could be tested; and the context makes the choice synchronous for the first frame.
- `_layout.tsx` is split: `RootLayout` renders `ThemeChoiceProvider` around `RootStack`, which holds today's body (`useTheme`, navigation theme, `contentStyle`, `StatusBar`), so that the stack reads the choice. The provider reads the stored choice once at mount, calls `Appearance.setColorScheme` with it, and renders `null` until then, so the first screen is drawn in the right theme. A read that fails or a value outside the three counts as `auto` (scenario « An unreadable choice is Automatique »). The context's default value is `auto` with a no-op `setChoice` (components rendered outside the provider in tests).
- There is no splash to cover that wait: `expo-splash-screen` is not installed, and expo-router hides the native splash once its root mounts (`node_modules/expo-router/build/ExpoRoot.js:195`, `build/utils/splash.js:54`). The wait is one key read on a local file: an empty frame in the window's background colour, accepted and measured on the simulator (task 7.2). Alternative rejected: the synchronous `getItemSync` (blocks the JS thread; conventions-app forbid expo-sqlite's synchronous API).

### D2. Theme choice store: `expo-sqlite/kv-store`, behind an interface

`features/settings/themeChoiceStore.ts` exports `ThemeChoiceStore = { read(): Promise<string | null>; write(choice): Promise<void> }` and `createThemeChoiceStore()`, the only importer of `expo-sqlite/kv-store`: `new SQLiteStorage('hippo-settings.db')`, key `theme`, async API only (`getItem`, `setItem`; `node_modules/expo-sqlite/src/Storage.ts:29`, expo-sqlite 58.0.18). The file is in expo-sqlite's default folder (`Documents/SQLite`), so it is in the iPhone's backups: it holds one preference, no item data (RG-92 is about the copy). It is a separate file from the copy (`Library/Caches`), so erasing or replacing the copy never touches it.

- Alternatives: a row in the copy (erased with it, Q1 B); AsyncStorage (new dependency, Q1 C).
- Tests: `renderApp` mocks `@/features/settings/themeChoiceStore` with an in-memory store, reset by `tearDown` unless the test passes `keepThemeChoice: true` to the next `renderApp` (a relaunch); `themeChoice: <raw value>` presets what is stored (an unreadable value included). Today no lint rule keeps `expo-sqlite` to `db/expoCacheDb.ts` (only a comment, `expoCacheDb.ts:14`): this change adds `expo-sqlite` and `expo-sqlite/*` to the `no-restricted-imports` patterns of **every** block of `eslint.config.js` (each block replaces the previous one's), with exceptions for `features/offline/db/expoCacheDb.ts`, `features/settings/themeChoiceStore.ts`; and `expo-file-system` with an exception for `api/download.ts`. Documented in conventions-app « Dépendances ».
- `setChoice` writes then applies; a failed write still applies the choice for the session (it would be « Automatique » at the next launch), silently: nothing to tell the user that changes what they can do.

### D3. Statistics: one query shared by Réglages and Aujourd'hui

`features/settings/useStats.ts`: `useQuery({ queryKey: ['stats'], queryFn, retry: false, networkMode: 'always', gcTime: Infinity, refetchOnMount: 'always' })`, the request bounded to 10 s like `useHealth` (`HEALTH_TIMEOUT_MS`, reused). TanStack keeps `data` when a later fetch fails, and `dataUpdatedAt` dates it: the « last answer of the session » is the query cache itself, never written to disk (Q3). Hook result: `{ stats: Stats | null, answeredAt: number | null, stale: boolean }`, `stale` when the last fetch failed after a success. Its footnote is « Chiffres lus » + `formatAgo(answeredAt, now)` + « . »: « Chiffres lus il y a 12 min. », « Chiffres lus à l'instant. », and from one hour « Chiffres lus à 10:05. » or « Chiffres lus hier à 10:05. » (`formatAgo` hands over to `formatSyncedAt`, `ui/dates.ts:67`).

- Aujourd'hui calls the same hook (its mount, and each return to its tab through `TabFocusContext`, as `useCopyQuery`), so one answer serves both screens and the alert is coherent. Aujourd'hui shows nothing without an answer. The alert is a child of Aujourd'hui's scroll view (`Screen`), never a sibling (conventions-app: the first child of a screen is its scroll view).
- Tests (objection 1 of the adversarial pass): `FakeWrites` records every `/api/…` request and consumes the next scripted answer whatever its path, and Aujourd'hui is mounted by every `renderApp`. `renderApp` therefore routes `/api/stats` to a `FakeStats` of its own, as `FakeHealth`, with a default answer (budget not reached, empty queue); `writes.requests` of the existing suites stay unchanged.
- Formatting is pure (`features/settings/statsText.ts`): `formatUsd(1.2391)` → « 1,24 $ » (two decimals, comma, non-breaking space before `$`); the budget without decimals when whole (« 5 $ »); queue by `ui/itemCount` (« 1 élément » / « N éléments »); gauge ratio `min(1, cost / budget)`, `1` when the budget is 0, drawn by the library's `ProgressBar` (visible rail) moved to `ui/` if it is not there; its accessibility label « Coût du mois : 1,24 $ sur 5 $, 25 % ».

### D4. Budget alert: one component, next month in Paris

`features/settings/BudgetAlert.tsx` draws the alert of S2 and S4 (`accessibilityRole="alert"`, danger tint at 12 % on `surface`, as conventions-app « Couleurs »); optional `onPress` (Aujourd'hui: `router.push('/settings')`). The text's month comes from `ui/dates.ts` `formatNextMonthStart(now)` → « 1er janvier », computed with `Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', … })` (the server's month is Paris time, statistics spec). Hermes' `Intl` with `timeZone` on iOS: **unverified**, checked on the simulator (task 7.2). `dates.test.ts` sets `process.env.TZ = 'UTC'` for these cases, since `jest.config.js` runs every test in Paris time and a phone-local fallback would pass there.

### D5. Failed items: a copy read, and the fiche's own « Relancer »

`queries.ts` gains `listFailed(db)` → `FailedEntry[]` (`id`, `title`, `isPrivate`, `categoryPath | null`, `lastError | null`), `WHERE status = 'failed' ORDER BY updated_ms DESC, id`, names resolved as `listItems` does, `last_error` read from the `item` JSON. Read by `useCopyQuery(['failed'], listFailed)`, so it is offline and follows each sync. Reason words come from the fiche (`features/fiche/texts.ts`), never duplicated; `null` or an unknown code → « Analyse en échec ».

Each row (`FailureRow`) uses `useFicheActions(item.id, () => undefined)` and calls `retry` only: the same mutation key `['fiche']`, bound, `busy` rule with the management writes, sync after, alerts (`actionAlertOf`) — conventions-app « Écritures d'un élément » holds as is. `pending === 'retry'` shows « Envoi… ». Offline (sync state `offline`) the button is replaced by the note; a private item never renders the button (RG-14). Pressing the row opens the item in Aujourd'hui's stack by `router.navigate('/(tabs)/(today)/item/<id>')`, which leaves the sheet.

- Alternative: a `retry` mutation of Réglages' own. Rejected: two paths for one write (conventions: « aucun chemin d'écriture n'est dupliqué »).

### D6. Export: native download in `api/download.ts`, share sheet, temporary file

`api/download.ts` is the second HTTP entry point of the app, next to `client.ts`, for the one non-JSON body (contract 0.8.0: « downloaded natively »). It exports `downloadExport({ onProgress, signal })` and `clearExports()`, built on `expo-file-system` (`File.downloadFileAsync(url, directory, { headers, onProgress, signal, idempotent: true })`, `Paths.cache`, `Directory`; `node_modules/expo-file-system/build/File.d.ts:75`, `NetworkTasks.types.d.ts:14`). The URL and the `Authorization: Bearer` header come from `readConfig()`, as `client.ts` does. The destination is the folder `Paths.cache/export/` (`Library/Caches`, excluded from backups), created before each download (`new Directory(Paths.cache, 'export').create({ intermediates: true, idempotent: true })`: the native move needs it to exist, `FileSystemDownload.swift`, `didFinishDownloadingTo`); the file name is the server's (`Content-Disposition`). A non-2xx status rejects without leaving a file (`node_modules/expo-file-system/ios/FileSystemDownload.swift:140`); a broken connection rejects (the server aborts on failure after the first byte, markdown-export spec), so a truncated archive is never shared.

`features/settings/useExport.ts` drives it: confirmation (`dialogs.confirm`, texts of S5) → `clearExports()` → download with progress in state (« Préparation de l'archive… 2,4 Mo », `bytesWritten / 1e6`, one decimal, comma) → `Share.share({ url: file.uri })` (react-native, iOS `url` accepts a file URL) → `clearExports()` in a `finally`, whatever the sheet answered. A failure: `tell` « L'export n'a pas abouti. » with « Réessayer » (asks the confirmation again). `clearExports()` also runs once at launch (`_layout.tsx`), for an export interrupted by a kill. One export at a time (state `running`); disabled offline. Closing Réglages during the download aborts it (`signal`, at unmount) and clears the folder: the share sheet never opens over another screen.

- **Complete archive check** (backlog E4-10, « Succès seulement si l'archive s'ouvre »: whether `tailscale serve` turns the server's abort into a clean end is unverified). Before `Share.share`, `api/download.ts` opens the file read-only (`File.open`, `FileHandle.size`, `offset`, async `readBytes`; `node_modules/expo-file-system/build/File.types.d.ts:150`), reads its last 65 557 bytes at most (22-byte end-of-central-directory record plus the largest comment), and a pure `isCompleteZip(tail, fileSize)` (`api/zipCheck.ts`) looks backwards for the signature `0x06054b50` whose comment length reaches the end of the file, then requires `central directory offset + size` to equal the record's position in the file; a candidate that fails moves on to the next one before it (data or a comment may hold a plausible record). **Zip64 is accepted**: Go's `archive/zip` writes the Zip64 end record (`0x06064b50`, 56 bytes) and its locator (`0x07064b50`, 20 bytes) before the end record past 65 535 entries, a directory or offset of 4 GiB, or when an entry used Zip64 (the export's images are stored, `backend/internal/export/export.go`); when a locator sits right before the record, the Zip64 end record it points to (u64 at +8) must be in the tail right before the locator, and its directory offset (u64 at +48) plus size (+40) must equal its position. A Zip64 marker (`0xFFFF`, `0xFFFFFFFF`) without a locator is refused. The server writes the central directory only on success (markdown-export design D1), so a cut archive has none. No unzip, no new dependency; the whole file never enters JavaScript memory. A file that fails the check is deleted and the export is said failed.
- Alternative: `expo-sharing` (new dependency; RN `Share` suffices on iOS). The legacy `createDownloadResumable` (deprecated API).
- Tests: `renderApp` mocks `expo-file-system` with an in-memory folder whose `downloadFileAsync` records the URL and headers and answers from a `FakeExport` of its own (status, file name, progress events), never through `FakeWrites` (objection 1); `Share.share` is a spy that resolves when the test closes the sheet. A test also reads that no file is left. `/api/export` sends no `Content-Length`: `totalBytes` is `-1`, the megabytes shown only read `bytesWritten`.

### D7. Réglages layout

`SettingsScreen` becomes a `ScrollView` of grouped sections (`SettingsSection`: muted caption title, `surface` group with radius `control`, rows separated by hairlines) in the order of the `settings-screen` spec. The server pill becomes a row with a dot (same texts, same `alert` role). `SettingsRow` is reused; new `ChoiceSegment` for the theme (three `Pressable` with `accessibilityRole="button"` and `selected` state, each ≥ 44 pt, wrapping under accessibility text sizes per `ui/textScale`). Texts of S1 to S5 as written in `mockups.md`.

### D8. Logs

No `console` call in `features/settings/` nor `api/download.ts`; a caught error keeps nothing but its kind. Review check: `git grep -n console app/src/features/settings app/src/api/download.ts` empty; the jest scenario « Réglages logs no content ».

### Private items, user_id, budget

No server path changes: `user_id` filtering and the budget guard stay the server's (statistics spec). « Relancer » is never rendered for a private item and the server refuses it anyway (`409 private-item`); jest proves no retry request leaves for one. « Relancer » is not blocked by the budget (it sends nothing to the AI, RG-35, RG-81). The export holds private items by design (RG-92 as made precise by E4-10); the confirmation says so.

## Risks / Trade-offs

- [The theme file is in the iPhone's backups] → one preference, no item data; accepted (Q1).
- [Rendering `null` until the choice is read delays the first frame] → a single key read on a local file: an empty frame, measured on the simulator (task 7.2). If it ever fails, `auto`.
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

Session texts to validate (not in a mockup): « Chiffres lus il y a N min. » without « Hors ligne. » (mockups.md, deviation), the alert « L'export n'a pas abouti. » / « Réessayer », « Envoi… », « Analyse en échec ».

## Adversarial pass (2026-12-07)

The `architect` pass of 7 December 2026 raised 1 blocking, 7 to fix and 4 minor objections, all resolved above: stats and export fakes routed apart from `FakeWrites` (D3, D6); `RootLayout` / `RootStack` split and the choice applied at mount (D1); no splash, an empty frame accepted (D1); the `expo-sqlite` lint restriction created (D2); the theme store reset in `tearDown` (D2); the export folder created and the download aborted at unmount (D6); the age footnote built on `formatAgo` (D3); `TZ=UTC` in the month test (D4); no conditional hook (D1); scenarios rewritten to be testable (statistics counted after each opening, progress, the erased-copy scenario dropped since `renderApp` always builds a new copy); the proposal no longer claims an `app-shell` change for Réglages' first section; `ProgressBar`, `itemCount` and `router.navigate` reused (D3, D5).

## Implementation notes (groups 1 to 3)

Deviations from the decisions above, found while coding:

- D1: `setChoice` applies the choice (context and `Appearance.setColorScheme`) then writes it, instead of writing first: the theme changes on the press, never after a disk write; a failed write is still silent and the choice holds for the session. At mount the provider calls `Appearance.setColorScheme` with `unspecified` for « Automatique » too, so that no override is left from an earlier run of the same process (a development reload).
- D1: `ThemeChoiceStore` (the type) lives in `ui/theme/themeChoice.tsx`, re-exported by `features/settings/themeChoiceStore.ts`: `ui/` never imports a feature, so the provider receives the store as a prop from `RootLayout`.
- D2: `themeChoiceStore.ts` is allowed `expo-sqlite/kv-store` only, not `expo-sqlite` itself (`no-restricted-imports`: the root as a path, `expo-sqlite/*` with `!expo-sqlite/kv-store` as a pattern; a negated pattern cannot re-include a path under an excluded folder).
- D7: the server row is `features/health/ServerStatus`, turned from a pill into a row (dot, body text, « Serveur injoignable » in `danger`); it has no other user. Until groups 4 to 6, « Analyse », « Échecs » and « Export » are titles without a group, so that « Sections are shown in order » reads the six titles of the spec.
- Test seams (task 1.3): beside the options of the design, `renderApp` takes `stats` (the answer to every statistics request from launch), `holdThemeChoice` (the read held until `app.themeStore.release()`, to prove nothing is drawn before the choice is read), `themeChoice` as an `Error` (a file that cannot be read) and `cacheFiles` (files left in the caches at launch). The app gains `stats`, `export` and `themeStore`; the helpers `colorSchemesSet()`, `shareSheetsShown()` and `closeShareSheet(shared?)`. `fakeFileSystem.test.ts` pins the fake's behaviour (destination folder required, no file on an error status, a broken connection or an abort).

## Implementation notes (groups 4 to 6)

- D3: `useStats` returns `pending` too (no answer yet, the first read running): Réglages shows « – » for the queue and the cost meanwhile, as it does for the item count, and « Disponible avec le réseau » only once the read failed. The 10 s bound is `api/bounded.ts`, shared with `useHealth` (moved out of it, behaviour unchanged). Over budget or with the budget reached, the cost and its gauge are drawn in `danger` (S2).
- D3: the gauge is read in jest through the cost row's accessibility label (« Coût du mois : 1,24 $ sur 5 $, 25 % ») and the width of the bar's fill. The 10 s bound is `READ_TIMEOUT_MS` in `api/bounded.ts`, `HEALTH_TIMEOUT_MS` its alias in `useHealth`.
- D4: `process.env.TZ = 'UTC'` set in a jest test never reaches the clock (jest sandboxes `process.env`); the tests move the phone to UTC instead (`testing/phoneInUtc`: `Intl.DateTimeFormat`'s default zone and `Date`'s local getters), in `dates.test.ts` and in the screen scenario « The next month follows Paris time ». A phone-local implementation fails it (checked by swapping one in). Hermes' `Intl` with `timeZone` and `formatToParts` stays to check on the simulator (task 7.2); no fallback written.
- D4: in Aujourd'hui the alert is a `Pressable` with `accessibilityRole="button"` (on iOS the alert role carries no trait, `RCTViewManager.m`) and the session hint « Ouvre Réglages »; in Réglages it is a plain view with the alert role. It sits under the sync line whatever the copy's state (a copy unavailable still shows it).
- D5: `FailedEntry` carries the category itself (`LibraryEntry['category']`) instead of its path, so the row draws its dot; the path comes from `categoryPath`. The reason words come from the new `failureReasonOf` in `features/fiche/texts.ts`. « Relancer » is a button beside the row's own button (the row opens the item), so that VoiceOver reaches both; its label names the item (« Relancer <titre> »); while it waits it stays, disabled, reading « Envoi… ». The private note and the network note take its place. Every row's « Relancer » is disabled while any fiche or management write waits (`useIsMutating` on both keys); at the accessibility text sizes the row stacks, « Relancer » or its note under the item.
- D6: `downloadExport` resolves with the file's URI; `clearExports` swallows a native failure (the caches are iOS's to empty). A share sheet that rejects counts as a failed export. « Réessayer » runs the confirmation loop again; the failure alert also offers « Annuler » (session text, as `askRetryMerge`).
- D7 (review of groups 1 to 3): `ChoiceSegment` stacks as soon as a label reports two lines (`onTextLayout`), until the text size changes; its container padding went from `md` to `sm` and the segments' horizontal padding from `sm` to `xs`, targets still 44 pt.
- Test seams: `FakeExport.progress()` and `release()` throw « No download is running » without one. The review grep is `git grep -n --untracked console …`: without `--untracked`, new files are skipped.
- Accessibility (interface guidelines review): « Synchroniser maintenant » says `busy` with a spinner while it runs; the export row, offline, has the hint « Disponible avec le réseau »; the theme choice is a `tablist` « Apparence » of `tab`s. Session texts to validate at the grouped QA: a value still awaited, drawn « – », is read « en attente » (`PENDING_LABEL`, `features/settings/texts.ts`: rows of Réglages, « Analyse », « Échecs »); a failure row has the hint « Ouvre l'élément ».

## Simulator check (task 7.2, iPhone 18 Pro, 2026-12-07)

Development build (`make build-ios-sim`) against a local backend on `127.0.0.1:18080` with a scratch database (five notes, three set `failed` by hand, one private; `MONTHLY_BUDGET_USD=0`):

- Aujourd'hui headed by the budget alert, « Plus aucune analyse jusqu'au 1er janvier. » — Hermes' `Intl` with `timeZone` and `formatToParts` gives the right month (D4 verified); pressing it opens Réglages.
- Réglages: the alert, « Serveur joignable », « 2 éléments », « 0,00 $ sur 0 $ » with a full red gauge, « Échecs · 3 » with the private item's « Privé · jamais relancé ». « Relancer » on one item: the sync takes it out, « Échecs · 2 ». The queue line keeps the figure read at the opening until Réglages opens again (statistics read at each opening, D3): to look at during the grouped QA.
- « Sombre » applies at once to the sheet, its native bar, the status bar and the confirmation alert, and survives a relaunch (tab bar dark); `hippo-settings.db` sits in `Documents/SQLite`.
- Export: confirmation, « Préparation de l'archive… 0,0 Mo », then the share sheet with `hippo-export-2026-12-07` (zip, 2 kB); once it closed, `Library/Caches/export` no longer exists.
- No empty frame was visible at launch.
- Complete archive check (6b): `download.ts` reads the tail in a loop (`readBytes` may answer fewer bytes than asked, and 0 before the end counts as incomplete), treats a file it cannot open or read as incomplete, deletes it itself and always closes its handle (`download.test.ts` calls `downloadExport` directly, apart from the screen's clearing). Go writes the Zip64 records also when only an entry used Zip64, the end record then keeping its real values: the plain rule and the Zip64 rule are each tried. The zip builder of the tests is `testing/zipBytes.ts` (`aZip` with `zip64` and `zip64RealValues`, `aTruncatedZip`, `anEndRecord`), shared by `zipCheck.test.ts` and the fake download; layout checked against Go 1.27's `archive/zip/writer.go`.
