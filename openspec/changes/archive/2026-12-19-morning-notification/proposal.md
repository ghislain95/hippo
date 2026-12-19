# Proposal

Backlog story: **V2 — Notification locale du matin** (« Après la V1 »; the edition itself is E8). Framed with Ghislain on 2026-12-19 from three options and mockups: he chose a notification at a fixed hour enriched by a background task (option C), an hour he sets himself, the permission asked at the first launch « comme pour d'autres applis », and a text that stays true on every morning (empty edition, edition not yet on the iPhone).

Rules: RG-12, RG-92, RG-114, RG-122, RG-123; **RG-117 (one sentence)**; **RG-135 (new)** · ADRs: ADR-0012, ADR-0013 (« les rappels passent par des notifications locales »), ADR-0018, ADR-0027, ADR-0028. No new ADR (design.md, D1: removing the notification undoes everything; no contract, no data on the server).

## Why

The morning edition is made from 5:00, but nothing says it is there: Ghislain has to think of opening Hippo. A notification at the hour he reads, saying « Ton édition est prête · 9 événements · 5 min », brings him to it, without any push service (the free Apple account has none, ADR-0013).

## What Changes

- **A local notification at a chosen hour** (RG-135): each iPhone plans, for today and the next six days, one notification at the chosen hour (7:00 by default, 5:30 to 11:00 by half-hour). Today's is dropped once the edition of the day is finished (RG-123).
- **Its text tells what the iPhone knows** (RG-135): when the copy already holds today's edition, « Ton édition est prête » with « N événements · M min », or what an empty edition says (« Un jour calme : rien à raconter. », « Les sources n'ont pas pu être lues. »); otherwise « L'édition du matin » · « Ouvre Hippo pour la recevoir. », which promises nothing. Never a title, a medium or a topic: only numbers on the lock screen.
- **A background task** (`expo-background-task`): when iOS lets it run, the app syncs (the edition with the rest) and plans the notifications again, so that the text has the numbers when the edition arrived before the hour. iOS decides when it runs: never promised.
- **The permission at the first launch** (RG-135): the app asks iOS once, at its first launch after this version; accepted, the notification is on, at 7:00.
- **Réglages, « Notification du matin »**: a switch « Prévenir quand l'édition est prête » and « Heure », which opens a sheet of the half-hours; when iOS refuses the notifications, the switch is off and a line opens the page of Hippo in the iOS Settings.
- **Touching the notification** opens Aujourd'hui.
- **RG-117** says « Aucune alerte n'est envoyée pour un événement » and points to RG-135.
- **Three new dependencies**, accepted by Ghislain on 2026-12-19: `expo-notifications` (its plugin with `enableRemoteNotifications: false`: no APNs entitlement, which the free account refuses), `expo-background-task` and `expo-task-manager` (`defineTask`, imported directly: no transitive import).

## Non-goals

- Any push notification, any service outside the iPhone, any change to the server, the contract or the making of the edition.
- A notification per event, per followed news or for anything but the edition (RG-117).
- A notification at the exact arrival of the edition (iOS does not allow it without push).
- Choosing the text, the sound or a badge; an hour outside 5:30–11:00 or not on a half-hour.
- The same setting on both iPhones: each iPhone keeps its own (a notification is the iPhone's).

## Capabilities

### New Capabilities

- `morning-notification`: the planning of the notification of each morning from the copy and the choice of the iPhone, its texts, the permission at the first launch, the background task, the touch that opens Aujourd'hui.

### Modified Capabilities

- `settings-screen`: the section « Notification du matin » (switch, hour sheet, refused permission) and its place in the order of the sections.
- `offline-cache`: the sync asked by the background task, and the first opening of an app started in the background.

## Impact

- **AI cost**: none.
- **Private items**: none read or sent (RG-12); the notification holds no item and no title of the edition.
- **Data leaving the NAS**: none; the notification is made by the iPhone. Its text (numbers only) is seen on the lock screen.
- **Persisted data**: on the iPhone only, the choice (on or off, the hour) in `hippo-settings.db`, beside the theme, outside the copy. Nothing on the server, no migration, no new version of the copy or of the queue.
- **API contract**: none.
- **Prompts and fiche schemas**: none.
- **Dependencies**: `expo-notifications`, `expo-background-task`, `expo-task-manager` (accepted). The native build changes: Ghislain reinstalls the app (new `.ipa` through SideStore). `UIBackgroundModes: processing` and `BGTaskSchedulerPermittedIdentifiers` are added by prebuild; no entitlement is added.
- **Modified capability `offline-cache`**: a sync asked by the background task runs in the background, cancelled only when iOS ends the task; an app started by iOS in the background syncs at its first opening (adversarial pass).
- **Entry of the app**: `app/index.ts` defines the background task before `expo-router/entry` (`"main"` of `package.json`).
- **Verification limit**: the background task does not run in the iOS Simulator (Expo documentation), nor the launch of a killed app by iOS, its expiration or the signature by SideStore; they are proven by tests of the executor and of the configuration, and by Ghislain's daily use.
- **User QA: no** (Ghislain checks by daily use, then sends his feedback).
