# Design

## Context

The edition is made on the NAS from 5:00 (`backend/internal/edition/edition.go`, `opening`), the AI waited for until 6:00, the NAS asleep pushing it up to noon (RG-114, RG-116). The app pulls it with the rest of the copy (`features/offline/editions.ts#refreshEditions`, run by `SyncEngine.sync()` at launch and on each return to the foreground; `SyncProvider` cancels it when the app goes to the background). The app has no notification and no background work today. The free Apple account has no push (ADR-0013, runbook iOS, « Limites du compte gratuit »): « les rappels passent par des notifications locales ».

Framing (2026-12-19, Ghislain): a notification at a fixed hour, enriched by a background task when iOS runs it (option C); the hour set by the user; the permission asked at the first launch; a text that stays true on every morning.

Touched: `app/` only. No Go package, no `api/openapi.yaml` operation or schema, **no migration** (server or copy), no prompt and no fiche schema: the eval set is not concerned. `user_id` filtering, the private-item guarantee (RG-12) and the budget check (RG-81) are untouched: the change reads the copy, never the server beyond the existing sync, and sends nothing to the AI.

App folders: `src/features/notification/` (new), `src/features/settings/` (section, sheet, choice store), `src/features/offline/` (a shared engine), `src/app/_layout.tsx` and a sheet route `src/app/notification-hour.tsx`, `src/testing/` (fakes), `app.config.ts` (plugins), `eslint.config.js` (importers).

## Goals / Non-Goals

Goals: the scenarios of `morning-notification` and the delta of `settings-screen`. Non-goals: those of the proposal.

## Decisions

### D1 — No new ADR

ADR-0013 already says the reminders are local notifications. Nothing here is hard to undo: removing the three packages and the folder takes the notification away, with no data on the server and no version of the copy. The decisions live here.

### D2 — Seven one-shot notifications, not a repeating one

iOS repeats a calendar notification with the same content every day (`CalendarTriggerInput`, `repeats: true`: `node_modules/expo-notifications/build/Notifications.types.d.ts`), which cannot say « 9 événements » one day and promise nothing the next. Each planning therefore hands iOS **one date notification per morning** (`SchedulableTriggerInputTypes.DATE`), for today when its hour is ahead and the six following days: seven at most, far below the 64 pending notifications iOS keeps. Seven days is also the life of an app signed by a free account (ADR-0013): an app not opened for a week has expired anyway. The dates are built from the local calendar (`new Date(y, m, d + k, h, min)`), so a change of hour keeps 7:00 at 7:00.

Identifiers: `morning-<YYYY-MM-DD>`, the day of Paris of the morning. A planning hands iOS each notification under its identifier, which replaces the one planned before it (`UNUserNotificationCenter` keeps one request per identifier), then cancels every other notification iOS holds for the app (`getAllScheduledNotificationsAsync`, `cancelScheduledNotificationAsync`): the app plans no other one, and a planning cut in its middle (iOS ending the task, the app suspended) leaves the previous notifications rather than none (adversarial pass, 4). A notification less than a minute ahead is not handed: iOS rejects a date already passed (`node_modules/expo-notifications/ios/ExpoNotifications/Notifications/TriggerRecords.swift:102-108`). Each one is handed on its own: a refusal does not stop the others.

The trigger is an instant (`DATE`): after a change of time zone, the notifications keep the instant planned until the next planning, at the next return to the foreground. Hippo is read in Paris; a `CALENDAR` trigger without repeat would follow the zone, but its month numbering is unverified, and the planning runs at every opening anyway.

### D3 — A pure planner

`features/notification/plan.ts` is pure: `morningsAfter(nowMs, minutes)` answers the mornings to plan (instant and day), `notificationsOf(mornings, held)` their notifications, `held` being the editions the copy holds by day (`engine.shownEdition`). The day of a morning is the date of Paris at its instant, not `editionDay(now)`: at 4:30, `editionDay` is still yesterday, whose edition must not give its numbers to the notification of 7:00. A morning whose edition is finished (`read`) has none; one whose edition is held, its numbers; any other, the promise of nothing. A morning whose hour passed is not planned. The texts come from `features/edition/texts` (`eventCount`, `emptyText`, the reading time as `summaryOf` writes it), so the notification and the head of the edition never disagree; the planner's own texts are in `features/notification/texts.ts`. The planner never reads a title: only `eventsOf`, `reading_minutes` and `sources_failed` (RG-12, the scenario « A held edition gives no title »).

### D4 — One native seam each, held by ESLint

- `features/notification/notifier.ts` is the only importer of `expo-notifications`: read the permission (`getPermissionsAsync`, `ios.status`), ask it (`requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } })`), replace the planned notifications, listen to the touches (`addNotificationResponseReceivedListener`; a cold start opens on Aujourd'hui anyway, D10), and `setNotificationHandler` (banner and list, no sound, no badge while the app is open). Permission states: `granted` (AUTHORIZED, PROVISIONAL, EPHEMERAL), `denied`, `undetermined` (NOT_DETERMINED). Source: the Expo SDK 58 notifications page (https://docs.expo.dev/versions/v58.0.0/sdk/notifications/) and `node_modules/expo-notifications/build/*.d.ts`.
- `features/notification/backgroundTask.ts` is the only importer of `expo-background-task` and `expo-task-manager`: `TaskManager.defineTask` at module scope (the task-manager page: « the task must already be registered at module load time »), imported by the entry of the app, `app/index.ts` (`"main"` of `package.json`), before `expo-router/entry`: expo-router loads the root layout on demand, after the bundle, and a task iOS starts would otherwise find no definition and be unregistered (`node_modules/expo-task-manager/build/TaskManager.js`; adversarial pass, 8). `registerTaskAsync(name, { minimumInterval: 30 })` while the choice is on and iOS allows the notifications, `unregisterTaskAsync` otherwise; a task already asked is not asked again (`isTaskRegisteredAsync`). The task is asked after the notifications are handed, and a refusal (`BackgroundTasksNotConfigured`, a status `Restricted` that the library answers silently, `node_modules/expo-background-task/build/BackgroundTask.js`) never stops them: it is asked again at the next planning. `addExpirationListener` tells when iOS ends the task. iOS runs it as a `BGProcessingTaskRequest` that needs the network (`node_modules/expo-background-task/ios/BackgroundTaskScheduler.swift:92-95`); « Tasks won't run exactly on schedule » (https://docs.expo.dev/versions/v58.0.0/sdk/background-task/).
- `Linking.openSettings()` (React Native) opens the page of Hippo in the iOS Settings.

ESLint `no-restricted-imports` names these importers, as for `expo-file-system` (conventions-app, « Dépendances »).

### D5 — One engine for the app and its background task

The task must not open a second writer of the copy (conventions-app, « Copie locale »: one writer). `features/offline/appEngine.ts` keeps the engine of the running app in its module (`appEngine()`, created once); `SyncProvider` takes it when no engine is given (tests still give theirs), and the task takes the same one. The task runs `engine.sync()` then `engine.idle()` (the sync, the replay, the shopping list and the editions all settled), then plans; it answers `Success` whatever the network did: an unreachable server leaves the copy and the planned notifications as they were. Nothing is logged (ADR-0027).

When iOS launches a killed app for the task, the whole tree mounts in the background (one JavaScript runtime: no headless loader is registered, `node_modules/expo-task-manager/ios/EXTaskManager/EXTaskService.m`); the engine is created by whoever asks first. `SyncProvider` still cancels the sync when the app *goes* to the background; the task starts later, from the background, and is not cancelled by it. When iOS ends the task, `engine.cancel()` stops its sync, what it applied staying (`offline-cache` delta). An app started in the background is already there: `SyncProvider` starts with `inBackground = AppState.currentState !== 'active'`, so its first opening syncs (adversarial pass, 3). `idle()` has no bound of its own: the expiration is it.

### D6 — Planning is serialized and triggered by its inputs

`features/notification/replan.ts#createPlanner(deps)` gives `replan()`, which chains its runs (a run asked while one runs starts after it; only the latest pending one runs: « Two plannings at once end with the latest choice »). A run: read the choice, read the permission, read today's edition, plan. `MorningNotifications` (mounted under `SyncProvider` in the root layout) asks a run at its mount, on each `engine.onApplied` (the copy changed: an edition arrived, an edition finished), on each return to the foreground (the permission may have changed in iOS), and after each change of the choice; the task asks one at its end.

### D7 — The permission at the first launch

At its mount, `MorningNotifications` reads the permission; `undetermined` asks iOS once (alerts and sounds, no badge, D4), only while the app is shown (`AppState.currentState === 'active'`): an app started by iOS in the background asks at its first return to the foreground. iOS shows its question only the first time; the app never asks again on its own. After an update installed over an older version, the first launch is the first one that asks (RG-135). A switch turned on in Réglages while the permission is still `undetermined` (the question dismissed by a killed app) asks it too.

### D8 — The choice in the iPhone's settings file

The choice is `{ on: boolean, minutes: number }` (minutes since midnight), kept as JSON under the key `morningNotification` of `hippo-settings.db`, the file of the theme (settings design D2): outside the copy, so erasing the copy keeps it, never synced. The file's module becomes `features/settings/deviceSettings.ts` (was `themeChoiceStore.ts`), still the only importer of `expo-sqlite/kv-store`, with `createThemeChoiceStore` and `createMorningChoiceStore`. A missing value, unparsable JSON or an hour not among the choices count as `{ on: true, minutes: 420 }` (on, 7:00). A read that fails plans nothing and leaves the notifications planned as they were: a passing failure must not turn on a notification the user turned off, nor move it (adversarial pass, 5); Réglages then shows the default. The file has one `SQLiteStorage` for the whole app (`settingsFile()`), shared by the theme and the notification.

Hours offered: the half-hours from 5:30 to 11:00 (twelve). Before 5:30 the edition cannot exist; after 11:00 the morning is over. Ghislain asked for an hour he sets; a free time picker would need a new dependency (`@react-native-community/datetimepicker`), and the half-hours are the gesture sheet's pattern (`GestureSideSheet`).

### D9 — Réglages

`features/settings/NotificationSection.tsx`, between « Gestes de l'édition » and « Échecs »: a `Switch` (React Native) « Prévenir quand l'édition est prête », on when the choice is on and the permission `granted`; « Heure » (a row like the gesture sides) while on, opening `/notification-hour`, a sheet (`NotificationHourSheet`) listing the twelve hours, the kept one checked; the footnote of the mockup. Permission `denied`: the switch off and disabled, the refusal said, « Autoriser dans les Réglages d'iOS » opening them (D4). The section reads the choice and the permission through a context given by `MorningNotifications` (`useMorningNotification()`), so the section, the sheet and the planner share one state.

### D10 — Touching opens Aujourd'hui

A touch (`addNotificationResponseReceivedListener`) runs `router.dismissTo('/')`: Aujourd'hui, the first tab, a sheet on top closed. A cold start already opens on Aujourd'hui (app-shell).

### D11 — Configuration

`app.config.ts` lists `['expo-notifications', { enableRemoteNotifications: false }]` and `'expo-background-task'`. Without the first, Expo applies the notifications plugin on its own with `enableRemoteNotifications: true` and adds the APNs entitlement, which a free account cannot sign (`node_modules/expo-notifications/plugin/build/withNotificationsIOS.js:45-52`). The background task plugin adds `UIBackgroundModes: processing` and `BGTaskSchedulerPermittedIdentifiers` (`node_modules/expo-background-task/plugin/build/withBackgroundTask.js`); `expo-task-manager`'s adds `fetch` (`node_modules/expo-task-manager/plugin/build/withTaskManager.js:24`). `npx expo config --type introspect` gives `ios.entitlements: {}` and those two modes (checked on 2026-12-19). None is an entitlement: the free account signs them (unverified until Ghislain installs the `.ipa`; if SideStore refuses, he says so and a fix follows).

### D12 — Tests

The three native modules are replaced in jest by `src/testing/fakeNotifications.ts`: the planned notifications as iOS would hold them (a date passed or a refused identifier rejected), the permission and the questions asked, the registered task, a way to run the defined executor and to end it, a touch to send. They are mocked in a setup file, `src/testing/deviceMocks.ts`, with the settings file (`deviceSettings`, in memory): mocked in `renderApp`, a test file importing a notification module before it loaded the native ones. Jest's automock leaves `AppState.currentState` a function: `src/testing/appState.ts` sets it `active`, a test replaces it for a launch in the background. The planner is tested alone (`plan.test.ts`, the phone's time zone through `phoneInUtc` where a scenario needs it); the rest through `renderApp` on a real copy and the fake server.

## Adversarial pass (2026-12-19, `architect`)

Answered in the decisions above: the day of a morning is the day of Paris of its instant (D3, objection 1, blocking); the background sync is written in an `offline-cache` delta (objection 2); an app started in the background syncs and asks at its first opening (D5, D7, objections 3 and 7); the replacement keeps the previous notifications when cut, skips a date too close, and the expiration cancels the sync (D2, D5, objection 4); a read that fails keeps what was planned, one connection to the settings file (D8, objections 5 and 6); the task is defined in the entry of the app (D4, objection 8); the time zone (D2, objection 9); an edition finished on the other iPhone counts once this one synced (RG-135, objection 10); what jest cannot prove (Risks, objection 11).

## Risks / Trade-offs

- **The numbers are not promised**: iOS runs the task when it decides (battery, network, habits); Tailscale off means no NAS. The text then promises nothing, which RG-135 says.
- **Not provable in jest nor in the Simulator**: « The Background Tasks API is unavailable on iOS simulators » (Expo docs); the launch of a killed app by iOS, the order of `defineTask` at the entry, the expiration by iOS, the signature by SideStore. The task is proven in jest through its executor and its expiration; the configuration by its test and `expo config --type introspect`; the notification, the permission and Réglages in the Simulator; the rest by Ghislain's daily use.
- **A sync in the background** also replays the waiting writes and reads the items: the same work as an opening of the app, on the network iOS gave.
- **The text can be stale for a few hours**: a notification with numbers planned at 5:50 stays as planned even if the edition were made again before 7:00 (it is not, RG-114: one edition a day).
- **Checked in the Simulator (iPhone 18 Pro, 2026-12-19)**: the question of iOS at the first launch of this version, the section « Notification du matin » as in the mockup, the hour sheet and the hour kept (8:30). The background task is skipped there (« Background tasks are not supported on iOS simulators »). A notification sent by `simctl push` is not shown by this build, which has no push entitlement: the delivery and the touch are proven in jest. The unsigned simulator build also logs `getRegistrationInfoAsync … A required entitlement is not present`: `expo-notifications` reads, at its import, a push registration kept in the keychain, which an unsigned build cannot reach; nothing of it is used, and a signed build has its keychain.
