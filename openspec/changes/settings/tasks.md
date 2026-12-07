# Tasks

No contract, migration or schema change (design, Context): the work starts with the dependency and the test seams.

## 1. Dependency and test seams

- [ ] 1.1 `cd app && npx expo install expo-file-system` (accepted by Ghislain, Q6); verify `app/package.json` declares it at the version `expo` already embeds and `npm ls expo-file-system` shows one copy.
- [ ] 1.2 ESLint: allow `expo-sqlite/kv-store` in `src/features/settings/themeChoiceStore.ts` only, and `expo-file-system` in `src/api/download.ts` only (`no-restricted-imports` overrides, design D2, D6); verify a probe import elsewhere fails `npx eslint`.
- [ ] 1.3 `src/testing/renderApp.tsx`: mock `@/features/settings/themeChoiceStore` with an in-memory store kept across `renderApp` calls of one test (option `themeChoice`, `relaunch` keeps it), `expo-file-system` with an in-memory export folder whose download answers through `FakeWrites` (status, bytes, progress events), a recorded `Share.share` that resolves when the test closes the sheet, and a recorded `Appearance.setColorScheme`; helpers `statsAnswer(...)` and `exportFiles()`; verify `fakeWrites.test.ts` and the existing suites still pass (`make test-app`).

## 2. Réglages layout

- [ ] 2.1 Tests first (`SettingsScreen.test.tsx`): « Sections are shown in order », « Réglages says the text size follows iOS »; keep the `app-shell` Réglages scenarios passing with the server state as a row; verify they fail.
- [ ] 2.2 `SettingsSection`, `ChoiceSegment` (D7) and `SettingsScreen` as a scroll view of sections in spec order, texts of `mockups.md`; verify 2.1 passes and the app-shell « Texts of the home screen scale » scenario covers Réglages.

## 3. Theme choice

- [ ] 3.1 Tests first: `settings-screen` « Forcing the dark theme over a light iOS », « Forcing the light theme over a dark iOS », « Automatique follows iOS again », « The choice survives a relaunch », « The choice survives an erased copy », « An unreadable choice is Automatique »; `app-shell` « A forced theme wins over iOS »; verify they fail.
- [ ] 3.2 `ui/theme/themeChoice.tsx` (context, `setChoice` with `Appearance.setColorScheme`), `useTheme` reading the choice, `features/settings/themeChoiceStore.ts` (kv-store, D2), `ThemeChoiceProvider` in `_layout.tsx` rendering nothing until read; verify 3.1 passes and `ui/theme/appearance.test.tsx` still passes.
- [ ] 3.3 Docs: `docs/dev/conventions-app.md` « Interface » (forced theme, context over iOS, native override) and « Dépendances » (second importer of `expo-sqlite`, `hippo-settings.db` in the backups, why); `docs/spec-v1.md` « Thème »; verify `make check-docs` (links).

## 4. Statistics and budget alert

- [ ] 4.1 Tests first: pure `statsText.test.ts` (cost to the cent with a comma, whole budget without decimals, singular queue, gauge capped, budget 0 full) and `dates.test.ts` (`formatNextMonthStart`: 7 December → « 1er janvier », 31 January 23:30 UTC → « 1er mars »); screen scenarios « Queue and cost are shown », « One item in the queue », « The statistics are read at each opening », « A cost over the budget fills the gauge », « Offline after an answer shows it dated », « Offline without an answer since launch », « A statistics request without answer is cancelled », « The budget reached is alerted », « No alert under the budget », « The next month follows Paris time », « A budget of zero is alerted »; verify they fail.
- [ ] 4.2 `useStats` (D3), `statsText.ts`, `ui/dates.ts` `formatNextMonthStart`, `BudgetAlert` (D4), the « Analyse » section and the alert in Réglages; verify 4.1 passes.
- [ ] 4.3 Tests first for `today`: « The budget reached heads Aujourd'hui », « No alert under the budget », « No alert without an answer », « The alert opens Réglages », and « Aujourd'hui offline shows the copy » still passing; then the alert in `TodayScreen`; verify they pass.
- [ ] 4.4 Docs: `docs/spec-v1.md` « Application mobile » (Réglages content, the alert in Aujourd'hui, statistics read each opening and kept for the session); `docs/glossary.md` « Alerte de budget » (RG-81) if absent; verify `make check-docs`.

## 5. Failures and « Relancer »

- [ ] 5.1 Tests first: `queries` test for `listFailed` on a real copy (order, category path, `last_error`, private flag, analysed items excluded); screen scenarios « Failed items are listed with their reason », « Each reason has its words », « No failure is said », « A failed item opens », « Failures are listed offline », « Relancer queues the item and syncs », « Relancer waits for its answer », « A refused retry is said », « Offline, Relancer is not offered », « A private failed item offers no Relancer »; verify they fail.
- [ ] 5.2 `listFailed` in `queries.ts`, `FailureRow` with `useFicheActions` (D5), the « Échecs » section; verify 5.1 passes and the fiche suites still pass.

## 6. Export

- [ ] 6.1 Tests first: « The export asks for a confirmation », « Cancelling sends nothing », « The archive is downloaded then shared », « The download shows its progress », « The archive is deleted after the share sheet », « A leftover archive is deleted at launch », « A failed download is said », « Offline, the export is disabled »; verify they fail.
- [ ] 6.2 `api/download.ts` (D6), `useExport`, the « Export » section, `clearExports()` at launch in `_layout.tsx`; verify 6.1 passes.
- [ ] 6.3 Test « Réglages logs no content » (failed item, refused retry, failed export, `captureConsole`); verify it passes and `git grep -n console app/src/features/settings app/src/api/download.ts` is empty.
- [ ] 6.4 Docs: `docs/dev/conventions-app.md` « Données » (`api/download.ts`, the one HTTP path outside `client.ts`, export folder in caches, deleted after the share sheet and at launch), `app/CLAUDE.md` rule « Tout HTTP passe par client.ts » made precise, `docs/dev/testing.md` (the new fakes of `renderApp`); verify `make check-docs`.

## 7. Integration

- [ ] 7.1 `make check` green (with `npm ci` in `api/` and `app/`), and `make doctor-app-versions` green (package.json changed).
- [ ] 7.2 `make build-ios-sim`, then on the iPhone 18 Pro simulator: each theme forced and relaunched (native bars and alerts follow), the figures and the budget alert with a local backend, « Relancer », the export and its share sheet, the month name under Hermes (design D4); fix what differs and note it in `design.md`.
- [ ] 7.3 `code-reviewer` on the uncommitted diff, then `/web-design-guidelines` on the settings and today files; no 🛑 nor 🔴 left open.
- [ ] 7.4 `/opsx:verify settings` passes.
- [ ] 7.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md).
