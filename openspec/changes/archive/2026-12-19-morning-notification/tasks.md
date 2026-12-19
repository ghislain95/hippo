# Tasks

No contract, no migration, no generated code: the work starts with the dependencies and the fakes.

## 1. Dependencies and configuration

- [x] 1.1 `npx expo install expo-notifications expo-background-task expo-task-manager` (accepted by Ghislain on 2026-12-19); `app.config.ts` lists `['expo-notifications', { enableRemoteNotifications: false }]` and `'expo-background-task'` (design D11); a test of the configuration proves both plugins and the option
- [x] 1.2 ESLint: `features/notification/notifier.ts` alone imports `expo-notifications`, `features/notification/backgroundTask.ts` alone `expo-background-task` and `expo-task-manager` (design D4); `themeChoiceStore.ts` renamed `deviceSettings.ts`, still the only importer of `expo-sqlite/kv-store` (design D8); conventions-app « Dépendances », `app/CLAUDE.md`, testing.md updated
- [x] 1.3 `src/testing/fakeNotifications.ts`: the three modules in memory (planned notifications, permission and questions, registered task, its executor and its expiration, touches), mocked for every test by `src/testing/deviceMocks.ts` with the settings file (design D12); `src/testing/appState.ts` (design D12); proven through the tests of groups 3 and 4

## 2. The planner (tests first)

- [x] 2.1 `plan.test.ts`, failing: « A planning at 0:30 keeps the morning after yesterday's finished edition », « Seven mornings are planned at the chosen hour », « Today is planned while its hour is ahead », « A change of hour keeps the local hour », « An edition held gives its numbers », « An edition without reading time gives the events alone », « A calm day says so », « Sources that could not be read say so », « The next days promise nothing », « Today without its edition promises nothing », « A held edition gives no title »
- [x] 2.2 `features/notification/plan.ts` and `texts.ts` (design D2, D3): the tests of 2.1 pass

## 3. Planning, permission, background task (tests first)

- [x] 3.1 Tests through `renderApp`, failing: « A second planning leaves only its own notifications », « A notification iOS refuses does not stop the others », « A morning less than a minute ahead is not planned », « An app started in the background asks at its first opening », « A file that cannot be read keeps what was planned », « The end of the background task cancels its sync », « Two plannings at once end with the latest choice », « Finishing before the hour drops today's notification », « An edition that arrives updates today's notification », « Turning the notification off removes them all », « A permission refused in iOS plans nothing », « The first launch asks », « A later launch does not ask », « Without a kept choice the notification is on at 7:00 », « A kept choice survives a new copy », « The background task brings the numbers », « A background task without network keeps the notification », « Turning the notification off withdraws the task », « A touch from the Bibliothèque opens Aujourd'hui »
- [x] 3.2 `appEngine()` shared by `SyncProvider` and the task (design D5)
- [x] 3.3 `deviceSettings.ts#createMorningChoiceStore` and the memory fake (design D8)
- [x] 3.4 `notifier.ts`, `replan.ts`, `backgroundTask.ts`, `morningTask.ts` defined by the entry `app/index.ts`, `MorningNotifications.tsx` mounted in the root layout (design D4, D6, D7, D10): the tests of 3.1 pass
- [x] 3.5 `offline-cache` delta (adversarial pass): « An app started in the background syncs when it is opened » in `SyncProvider.test.tsx`, failing, then `SyncProvider` starts `inBackground` from `AppState.currentState` (design D5); « The end of the background task cancels its sync » (3.1)

## 4. Réglages (tests first)

- [x] 4.1 Tests of `SettingsScreen`, failing: « Sections are shown in order », « The switch turns the notification off », « The switch turns the notification on again », « The switch works offline », « Choosing an hour plans at that hour », « The sheet offers the half-hours », « Off hides the hour », « A refused permission is said with a way to the iOS Settings », « A permission given in iOS is seen on return »
- [x] 4.2 `NotificationSection.tsx`, `NotificationHourSheet.tsx`, route `src/app/notification-hour.tsx` (design D9): the tests of 4.1 pass
- [x] 4.3 Docs of this group: glossary (« notification du matin »), `docs/spec-v1.md` (the edition: the notification is no longer « reste à faire »; Réglages), runbook iOS, conventions-app and testing.md (doors, entry, fakes), `app/CLAUDE.md`, backlog V2 line

## 5. Integration checks

- [x] 5.1 `make check` green
- [x] 5.2 `code-reviewer` on the uncommitted diff, `/web-design-guidelines` on the Réglages files; no 🛑 nor 🔴 left
- [x] 5.3 Simulator iPhone 18 Pro: the question of iOS at the first launch, the section and the hour sheet (design, Risks: the delivery and the touch could not be shown there, the background task cannot run there; both proven in jest)
- [x] 5.4 `/opsx:verify`
- [ ] 5.5 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
