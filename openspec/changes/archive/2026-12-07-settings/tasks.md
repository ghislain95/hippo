# Tasks

No contract, migration or schema change (design, Context): the work starts with the dependency and the test seams.

## 1. Dependency and test seams

- [x] 1.1 `cd app && npx expo install expo-file-system` (accepted by Ghislain, Q6); verify `app/package.json` declares it at the version `expo` already embeds and `npm ls expo-file-system` shows one copy.
- [x] 1.2 ESLint: restrict `expo-sqlite` and `expo-sqlite/*` in every `no-restricted-imports` block, except `src/features/offline/db/expoCacheDb.ts` and `src/features/settings/themeChoiceStore.ts`, and `expo-file-system` except `src/api/download.ts` (design D2, D6); verify a probe import elsewhere fails `npx eslint` and the three files pass.
- [x] 1.3 `src/testing/renderApp.tsx`: route `/api/stats` to a `FakeStats` (default: budget not reached, empty queue) apart from `FakeWrites`; mock `@/features/settings/themeChoiceStore` with an in-memory store reset by `tearDown` (options `themeChoice` to preset a raw value, `keepThemeChoice` for a relaunch); mock `expo-file-system` with an in-memory export folder answered by a `FakeExport` (status, file name, progress events); record `Share.share` (resolves when the test closes the sheet) and `Appearance.setColorScheme`; verify the existing suites pass unchanged (`make test-app`), `writes.requests` included.

## 2. Réglages layout

- [x] 2.1 Tests first (`SettingsScreen.test.tsx`): « Sections are shown in order », « Réglages says the text size follows iOS »; keep the `app-shell` Réglages scenarios passing with the server state as a row; verify they fail.
- [x] 2.2 `SettingsSection`, `ChoiceSegment` (D7) and `SettingsScreen` as a scroll view of sections in spec order, texts of `mockups.md`; verify 2.1 passes and the app-shell « Texts of the home screen scale » scenario covers Réglages.

## 3. Theme choice

- [x] 3.1 Tests first: `settings-screen` « Forcing the dark theme over a light iOS », « Forcing the light theme over a dark iOS », « Automatique follows iOS again », « The choice survives a relaunch », « An unreadable choice is Automatique »; `app-shell` « A forced theme wins over iOS »; verify they fail.
- [x] 3.2 `ui/theme/themeChoice.tsx` (context, `setChoice` with `Appearance.setColorScheme`), `useTheme` reading the choice (no conditional hook), `features/settings/themeChoiceStore.ts` (kv-store, D2), `_layout.tsx` split into `RootLayout` (provider, nothing until read, choice applied) and `RootStack`; verify 3.1 passes and `ui/theme/appearance.test.tsx` still passes.
- [x] 3.3 Docs: `docs/dev/conventions-app.md` « Interface » (forced theme, context over iOS, native override) and « Dépendances » (second importer of `expo-sqlite`, `hippo-settings.db` in the backups, why); `docs/spec-v1.md` « Thème »; verify `make check-docs` (links).

## 4. Statistics and budget alert

- [x] 4.1 Tests first: pure `statsText.test.ts` (cost to the cent with a comma, whole budget without decimals, singular queue, gauge capped, budget 0 full) and `dates.test.ts` under `TZ=UTC` (`formatNextMonthStart`: 7 December → « 1er janvier », 31 January 23:30 UTC → « 1er mars »); screen scenarios « Queue and cost are shown », « One item in the queue », « The statistics are read at each opening », « A cost over the budget fills the gauge », « Offline after an answer shows it dated », « Offline without an answer since launch », « A statistics request without answer is cancelled », « The budget reached is alerted », « No alert under the budget », « The next month follows Paris time », « A budget of zero is alerted »; verify they fail.
- [x] 4.2 `useStats` (D3), `statsText.ts`, `ui/dates.ts` `formatNextMonthStart`, `BudgetAlert` (D4), the « Analyse » section and the alert in Réglages; verify 4.1 passes.
- [x] 4.3 Tests first for `today`: « The budget reached heads Aujourd'hui », « No alert under the budget », « No alert without an answer », « The alert opens Réglages », and « Aujourd'hui offline shows the copy » still passing; then the alert in `TodayScreen`; verify they pass.
- [x] 4.4 Docs: `docs/spec-v1.md` « Application mobile » (Réglages content, the alert in Aujourd'hui, statistics read each opening and kept for the session); `docs/glossary.md` « Alerte de budget » (RG-81) if absent; verify `make check-docs`.

## 5. Failures and « Relancer »

- [x] 5.1 Tests first: `queries` test for `listFailed` on a real copy (order, category path, `last_error`, private flag, analysed items excluded); screen scenarios « Failed items are listed with their reason », « Each reason has its words », « No failure is said », « A failed item opens », « Failures are listed offline », « Relancer queues the item and syncs », « Relancer waits for its answer », « A refused retry is said », « Offline, Relancer is not offered », « A private failed item offers no Relancer »; verify they fail.
- [x] 5.2 `listFailed` in `queries.ts`, `FailureRow` with `useFicheActions` (D5), the « Échecs » section; verify 5.1 passes and the fiche suites still pass.

## 6. Export

- [x] 6.1 Tests first: « The export asks for a confirmation », « Cancelling sends nothing », « The archive is downloaded then shared », « The download shows its progress », « The archive is deleted after the share sheet », « A leftover archive is deleted at launch », « A failed download is said », « Offline, the export is disabled »; verify they fail.
- [x] 6.2 `api/download.ts` (D6), `useExport`, the « Export » section, `clearExports()` at launch in `_layout.tsx`; verify 6.1 passes.
- [x] 6.3 Test « Réglages logs no content » (failed item, refused retry, failed export, `captureConsole`); verify it passes and `git grep -n console app/src/features/settings app/src/api/download.ts` is empty.
- [x] 6.4 Docs: `docs/dev/conventions-app.md` « Données » (`api/download.ts`, the one HTTP path outside `client.ts`, export folder in caches, deleted after the share sheet and at launch), `app/CLAUDE.md` rule « Tout HTTP passe par client.ts » made precise, `docs/dev/testing.md` (the new fakes of `renderApp`); verify `make check-docs`.

## 6b. Complete archive check (backlog E4-10, found at post-archive)

- [x] 6b.1 Tests first: pure `zipCheck.test.ts` (complete zip, empty zip with only its record, a comment after the record, cut before the record, record whose central directory does not end at it, Zip64 marker refused, tail shorter than the record); screen scenarios « A truncated archive is not shared » and « An archive of no item is complete »; the fake file system answers `readBytes` on what the fake download wrote; verify they fail.
- [x] 6b.2 `api/zipCheck.ts` and the check in `api/download.ts` (design D6), the file deleted when it fails; verify 6b.1 passes and the export suites still pass.

## 7. Integration

- [x] 7.1 `make check` green (with `npm ci` in `api/` and `app/`), and `make doctor-app-versions` green (package.json changed).
- [x] 7.2 `make build-ios-sim`, then on the iPhone 18 Pro simulator: each theme forced and relaunched (native bars and alerts follow), the figures and the budget alert with a local backend, « Relancer », the export and its share sheet, the month name under Hermes (design D4); fix what differs and note it in `design.md`.
- [x] 7.3 `code-reviewer` on the uncommitted diff, then `/web-design-guidelines` on the settings and today files; no 🛑 nor 🔴 left open.
- [x] 7.4 `/opsx:verify settings` passes.
- [ ] 7.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md).
