# Design

## Context

See `proposal.md` for the why, and RG-137 (`docs/metier.md`) for the rule, which wins. Today (`main` at 046c74f, after `edition-redesign`):

- The editions already have the whole mechanism (archive `2026-12-19-edition-redesign`, spec `edition-gestures`): table `edition_gestures` (migration 00028), `GET`/`PUT /api/news/gestures` (`EditionGestures`, `EditionGestureAction`), `store/edition_gestures.go`, `httpapi/gestures.go` through the `Editions` interface; in the app, the copy's table `gesture_setting` (one row, `id = 1`, copy version 7), `features/offline/gestures.ts` (`heldGestures`, `storeGestures`, `refreshGestures`), `useGestures.ts`, `engine.keepGestures` with its supersede counter, the follow-up `editionRefresh`; Réglages' `GesturesSection`, `GestureSideSheet`, `useGestureWrite`, `useShownGestures`, `texts.ts`, route `gesture-side.tsx`; the swipe `features/edition/useSwipe.ts` and `SwipeRow.tsx`, the list of actions `storyActions.ts` / `useStoryActions.ts`, `ui/Toast`, `ui/ContextMenu`, `ui/menuAccessibility`, and `features/edition/useLineFocus.ts` (VoiceOver's focus after a line leaves).
- « À lire » is `features/today/ReadingBlock.tsx` drawing at most five `ItemCard` (a rounded card, `radius.card`, hairline border) inside Aujourd'hui's `Screen`; its list is `listItems(db, { readStatus: 'to_read', hasFiche: true, limit: 5 })` (`useToday`). Every item it shows is therefore « À lire ».
- The item writes of RG-102 already exist: `useItemWrites()` → `setPinned`, `forceReadStatus` (queue, overlay, replay); the fiche's menu is `features/fiche/menu.ts` (`ficheActions`, titles in `menuTexts`); the sheets are root-stack routes `annotations/[id]` (`annotationsHref`) and `correct/[id]` (`correctionHref`).
- `graphify affected`: `useSwipe` → `SwipeRow`, `StoryRow`; `SwipeRow` → `StoryRow`, `EditionSection`, `FollowedSection`; `useGestures` → `EditionView`, `MorningEdition`, `PastEditionScreen`, `useShownGestures`, `GesturesSection`, `GestureSideSheet`; `ItemCard` → `ReadingBlock`, `TodayScreen` only. Everything stays inside `app/src`; the backend change is additive.

## Goals / Non-Goals

**Goals:** RG-137 with no new mechanism: the same contract shape, the same table shape, the same swipe, the same toast; the setting stack of the app taking « which setting » instead of being copied.

**Non-Goals:** swipes in the Bibliothèque or on « Reprendre la lecture »; any change to the swipe of the editions or its setting; a generic per-user settings table on the server; a haptic tick of its own: the cards inherit the one `ui/useSwipe` gives at the third (`app-display-touch-ups`, proven by its test on the lines of the edition, same module), without a scenario of their own.

## What it touches

- **Contract** (`api/openapi.yaml`, 0.19.0 → 0.20.0): path `/api/item-gestures`, operations `getItemGestures` and `setItemGestures` (tag `items`, `Cache-Control: no-store`, `400 about:blank`, `401`), schemas `ItemGestures` `{right, left}` (`additionalProperties: false`, both required) and `ItemGestureAction` (`read`, `pin`, `annotate`, `correct`, `none`). No other operation or schema changes.
- **Migration**: a new file `00029_reading_gestures.sql` (D2); no migration edited.
- **Backend**: `internal/store` (new `item_gestures.go`), `internal/httpapi` (`gestures.go` gains two handlers, `server.go` an interface and an option, `stubs.go` the 501 stubs between generation and implementation, `operations_test.go`, `isolation_sweep_test.go`), `cmd/hippo/main.go` (one option: the store). Nothing in `internal/edition`, `internal/library`, `internal/editing`.
- **App**:
  - `src/ui/`: `useSwipe.ts` and `SwipeRow.tsx` moved from `features/edition/` (D6), `useLineFocus.ts` moved from `features/edition/` (D8).
  - `src/features/offline/`: `gestures.ts`, `useGestures.ts`, `schema.ts` (copy version 8), `sync.ts` (`keepGestures`, `refreshEditions`).
  - `src/features/settings/`: `GesturesSection.tsx`, `GestureSideSheet.tsx`, `useGestureWrite.ts`, `useShownGestures.ts`, `texts.ts`, `SettingsScreen.tsx` (D5); route `src/app/gesture-side.tsx`.
  - `src/features/edition/`: `StoryRow.tsx`, `storyActions.ts` (the generic action shape), `EditionSection.tsx`, `FollowedSection.tsx` (imports), `EditionView.tsx`, `MorningEdition.tsx`, `PastEditionScreen.tsx` (`useGestures('edition')`), `__fixtures__/edition.ts` (swipe helpers moved to `src/testing/swipe.ts`).
  - `src/features/today/`: `ItemCard.tsx`, `ReadingBlock.tsx`, new `itemActions.ts` (pure) and `useItemActions.ts` (D7).
- **Prompt and fiche schemas**: none. No eval run.

## Decisions

### D1. The path is `/api/item-gestures`, not under `/api/items/`

`/api/items/gestures` would work today: Go 1.27's `ServeMux` gives a literal segment precedence over a wildcard (`net/http` doc, « Precedence », https://pkg.go.dev/net/http@go1.27.3#hdr-Precedence), and OpenAPI 3.1 matches concrete paths before templated ones (§4.8.8.2). Not taken: it makes `gestures` a reserved value of `item_id`, a server older than the app answers `GET /api/items/gestures` as `getItem` with a malformed id (a `404` that reads as « no such item »), and every rule written for `/api/items/{item_id}` (the sweep, the 404 of a malformed id, logs) would have to remember the exception. A top-level kebab-case resource has precedents (`/api/shopping-list`, `/api/content-types`), is unambiguous for Redocly and the generators, and an older server answers it with the plain `404` of an unknown route (`api-conventions`). Not `/api/news/gestures`-style `/api/library/gestures`: there is no `/api/library` resource. Tag `items`.

### D2. A table of its own, as the editions

```sql
CREATE TABLE item_gestures (
    user_id      TEXT PRIMARY KEY REFERENCES users (id),
    right_action TEXT NOT NULL CHECK (right_action IN ('read', 'pin', 'annotate', 'correct', 'none')),
    left_action  TEXT NOT NULL CHECK (left_action  IN ('read', 'pin', 'annotate', 'correct', 'none'))
) STRICT, WITHOUT ROWID;
```

Goose (ADR-0032), new file, no `Down` section, like every migration here. No row means the defaults (`read`, `pin`); written only when the user changes it, by one `INSERT … ON CONFLICT (user_id) DO UPDATE … RETURNING`. Not synced: no `change_seq`, no tombstone. `store.ItemGestures` / `store.SetItemGestures` / `store.DefaultItemGestures()` mirror `edition_gestures.go`; the handlers reach them through a new interface `ItemGestureSettings` in `httpapi/server.go`, implemented by `*store.Store` and wired in `cmd/hippo/main.go` as `Shopping` is (no service: no rule beyond the defaults and the `CHECK`). Rejected: one generic table `gesture_settings(user_id, kind, …)`: the actions differ per kind, so the `CHECK` would become a disjunction, and the edition's table would need a data migration on the NAS for no gain; ~50 lines of parallel Go are the price, accepted.

### D3. The contract mirrors `EditionGestures`

`ItemGestures` and `ItemGestureAction` as `EditionGestures`; the handler refuses a body whose sides are not `Valid()` with `400 about:blank` and instance `/api/item-gestures`; members missing, `null`, undeclared or doubled are refused before by `strictJSONBodies` (`httpapi/body.go`), as for the editions. oapi-codegen v2.8.1 already prefixes the enum constants of the clashing values (`EditionGestureActionRead`, `ReadStatusRead`, `ExtractionModeNone`, `backend/internal/httpapi/api.gen.go:408-412, 495-497, 846-848`); the new `ItemGestureActionRead`/`…None` follow the same rule, and whether another enum's constants get renamed by the new values is unverified until `make generate` (task 1.2 says so if it happens, as edition-redesign's notes did for `ExtractionMode`). The minor version goes up: one path, two schemas, nothing removed.

### D4. One table and one module for both settings in the copy

Copy version 8 (a new entry of `MIGRATIONS`, conventions-app « Copie locale », « Ajouter une table qu'une complète ne remplace pas »):

```sql
CREATE TABLE gesture_settings (kind TEXT PRIMARY KEY, body TEXT NOT NULL) STRICT;
INSERT INTO gesture_settings (kind, body) SELECT 'edition', body FROM gesture_setting;
DROP TABLE gesture_setting;
```

`openCopy` empties `gesture_settings` for another fingerprint (in place of `gesture_setting`); not in `tablesOf` nor `createNextCopy`, so a full resync keeps it. No `CHECK` on `kind`: a later kind adds no migration. Why not a second one-row table: `gestures.ts` would have to choose a table name by string, and every new setting would add a migration and a line to `openCopy`.

`gestures.ts` takes the kind (signatures only):

```ts
type GestureSettings = { edition: EditionGestures; item: ItemGestures };
export type GestureKind = keyof GestureSettings;
export const DEFAULT_GESTURES: { [K in GestureKind]: GestureSettings[K] }; // read/dismiss, read/pin
export function heldGestures<K extends GestureKind>(db: CacheExecutor, kind: K): Promise<GestureSettings[K]>;
export function storeGestures<K extends GestureKind>(db: CacheDb, kind: K, gestures: GestureSettings[K], stale?: () => boolean): Promise<boolean>;
export function refreshGestures(refresh: GestureRefresh & { kind: GestureKind }): Promise<void>;
```

A table `KINDS: { [K in GestureKind]: { actions: readonly GestureSettings[K]['right'][]; read: (client, signal) => …; write: Send<…> } }` keeps each `client.GET('/api/news/gestures')` / `client.GET('/api/item-gestures')` a literal path, so openapi-fetch 0.17 keeps its types (no union of paths). `SyncEngine.keepGestures(kind, gestures)` counts the changes per kind (`gestureWrites: Record<GestureKind, number>`); `refreshEditions` asks the edition's setting, then the item's, each in its own `.catch` (offline-cache: a failure of one does not keep the other from being asked). It stays in the `editionRefresh` follow-up: it is « what follows a sync », and a second follow-up would add a cancellation path for one request.

### D5. Réglages: the section and the sheet take the kind

`useGestures(kind)` (query key `['gestures', kind]`), `useShownGestures(kind)`, `useGestureWrite(kind)` (one mutation key `['gestures']` for both: one setting write at a time, `useGestureSending` greys both sheets, which never show together), `GesturesSection({ kind })` rendered twice in `SettingsScreen` (« Gestes de l'édition », then « Gestes de « À lire » »), `GestureSideSheet({ kind, side })`. Route `gesture-side?kind=edition|item&side=right|left`; any other value of either goes back to Réglages, as today. `texts.ts`: `gestureTexts` keeps the shared texts (`side`, `unsaved`, `unknown`) and gains `title` and `note` per kind; `gestureNames[kind]` and `GESTURE_CHOICES[kind]`. Item names, in Ghislain's order: « Lu ou non lu », « Épingler », « Annoter… », « Corriger… », « Aucune » (from `itemActionTexts`, D7). The item note: « Vaut pour tes iPhone. Toutes les actions restent dans l'appui long et dans la fiche. » (the edition's wording, « la fiche » for « l'écran de chaque événement »). Why generalise rather than duplicate: five files and their tests would be copied with one word changed, against « rien n'est dupliqué entre deux features » (conventions-app « Organisation »); the cost is a mapped type and a `kind` argument, and the edition's tests stay as they are but for that argument.

### D6. The swipe moves to `ui/`, its hook unchanged

`git mv features/edition/useSwipe.ts ui/useSwipe.ts`: its signature, `Options` and `Swipe` do not change (the session `ui-touch-ups` adds a haptic inside it and merges first; this branch is rebased on it before the move, task 4.1). `SwipeRow` moves to `ui/SwipeRow.tsx` and becomes generic:

```ts
export type SwipeAction = {
  word: string;
  icon: IconName;
  colour: 'accent' | 'warning' | 'success' | 'textMuted';
  /** The action takes the row out of its list: it slides out first, and comes back if not done. */
  leaves: boolean;
};
type Props<A extends SwipeAction> = {
  actions: Record<SwipeSide, A | null>;
  reducedMotion: boolean;
  onSwiped: (action: A) => Promise<boolean>;
  children: ReactNode;
  /** `line`: a line of a grouped list, hairline above unless `first`; `card`: a rounded card. */
  shape: { kind: 'line'; first: boolean } | { kind: 'card' };
};
```

`StoryAction` gains `leaves` (`key === 'dismiss'`), which `SwipeRow` no longer computes. Shape `card`: the outer view gets `borderRadius: radius.card` and `overflow: 'hidden'`, no hairline; the moving view gets the same radius and no background of its own, so that no square corner of `surface` shows over the coloured background while the card moves (the card draws its own surface and border). Shape `line` is today's. The swipe helpers of the tests (`swipeHostOf`, the swipe driver of `features/edition/__fixtures__/edition.ts`) move to `src/testing/swipe.ts`.

### D7. The actions of an item: one pure list, three entries

`features/today/itemActions.ts` (pure):

```ts
export type ItemActionKey = 'read' | 'unread' | 'pin' | 'unpin' | 'annotate' | 'correct';
export type ItemAction = SwipeAction & {
  key: ItemActionKey;
  gesture: Exclude<ItemGestureAction, 'none'>;
  title: string; // the menu's, from ficheActions
};
export function itemActions(item: Pick<ItemSummary, 'status' | 'is_private' | 'is_pinned' | 'read_status'>): ItemAction[];
export function actionFor(actions: readonly ItemAction[], gesture: ItemGestureAction): ItemAction | null;
export const itemActionTexts: { readWord; unreadWord; pinWord; unpinWord; annotateWord; correctWord; settingNames… };
export const itemDoneTexts: { read: 'Lu.'; unread: 'Non lu.'; pinned: 'Épinglé.'; unpinned: 'Plus épinglé.' };
```

The titles and icons are those of the fiche's menu: `itemActions` takes `ficheActions({ item, offline: false })` and keeps `pin`, `annotate`, `read`, `correct`, in that order (the fiche's), so that « Épingler », « Annoter », « Marquer comme lu », « Corriger… » and their icons have one source. It adds the word under the card (« Lu », « Non lu », « Épingler », « Ne plus épingler », « Annoter », « Corriger »), the colour (D9) and `leaves` (true for `read` only: an item made read leaves « À lire »). The setting's names keep Ghislain's ellipsis (« Annoter… », D9).

`useItemActions(entry)` binds them: `read`/`unread` → `useItemWrites().forceReadStatus(id, 'read' | 'to_read')`, `pin`/`unpin` → `setPinned(id, bool)`, `annotate` → `router.push(annotationsHref(id))`, `correct` → `router.push(correctionHref(id))`. Read and pin show `itemDoneTexts` through `useToast` with `undo` (D10); annotate and correct show nothing. A write that rejects (copy unavailable) shows the alert of the edition's gestures (`followTexts.notKept`, `notKeptHint`) and resolves `false`, so that a leaving card comes back. Deleting, reanalysing and retrying are never in the list (RG-79, RG-102).

### D8. The card

`ItemCard` becomes: `SwipeRow` (shape `card`) › `ContextMenu` (« Ouvrir » then the actions, `menuAccessibility` on the card without « Ouvrir ») › the `Pressable`, whose style becomes one plain object with the pressed look kept by `onPressIn`/`onPressOut` (a requirement of `ContextMenu`: its `Link` passes the child's props through a Radix `Slot`, `ui/ContextMenu.tsx`). Its label (`cardLabel`) does not change. `ReadingBlock` reads `useGestures('item')` and `useReducedMotion()` once and passes plain values down; `ItemCard` stays memoised. Five cards at most: one responder and one `useItemActions` each.

**Undo before the block is read again**: a leaving card slides out, then the write runs; the block drops it when the copy is read again (the `SyncProvider` groups invalidations by 300 ms). An « Annuler » pressed before that would leave the same entries, the card never remounted and stuck out of view. `useItemActions` holds a `round` counter that the undo of a leaving action increments, and `ItemCard` keys its `SwipeRow` by it: the row remounts at rest (item-gestures, « « Annuler » pressed at once brings the card back »).

**VoiceOver's focus**: `useLineFocus` moves to `ui/useLineFocus.ts` (two features use it), its `dismissedAt` renamed `leftAt`; `lineKey` stays in `features/edition`. `ReadingBlock` keys its lines by item id and gives the title « À lire » as the end line: the card that took the place, else the title.

### D9. Colours, icons, words

| Action | Word under the card | Icon (`ui/Icon`) | Colour | `onAccent` contrast, light / dark |
| --- | --- | --- | --- | --- |
| read | « Lu » | `checkmark.circle` | `accent` | 6.00 / 9.21 |
| unread | « Non lu » | `circle` | `accent` | 6.00 / 9.21 |
| pin | « Épingler » | `pin` | `warning` | 5.89 / 11.77 |
| unpin | « Ne plus épingler » | `pin.slash` | `warning` | 5.89 / 11.77 |
| annotate | « Annoter » | `square.and.pencil` | `textMuted` | 5.99 / 9.50 |
| correct | « Corriger » | `slider.horizontal.3` | `textMuted` | 5.99 / 9.50 |

Contrasts computed from `app/src/ui/theme/tokens.json` with WCAG 2.2 relative luminance, `onAccent` being `#FFFFFF` in light and `#000000` in dark (`ui/theme/theme.ts:33`): all above 4.5. Orange for the pin as Mail's flag; grey for the two that only open a sheet (nothing changes until the sheet is saved), as « Pas pour moi » in the edition. Icons are the fiche menu's. The word is decorative and hidden from VoiceOver, as in the edition; at the accessibility sizes it may run past the visible third, which only shows a part of the background anyway. Menu titles are `menuTexts` as they are: « Annoter » there has no ellipsis while the setting says « Annoter… » (Ghislain's list); changing the fiche's menu is out of this change.

### D10. What « Annuler » brings back, and why nothing is lost

- **Read**: every item of the block is « À lire ». On the server, `to_read` is only ever reached at capture or by a forced « Non lu », which writes `Reading{Status: to_read}` (`backend/internal/editing/progress.go:71-73`): position 0, `read_at` null, `read_progress_at` null. Forcing « Non lu » again therefore restores exactly the item as it was. In the queue, « Non lu » replaces the waiting reading lines of the item (`queue/WriteQueue.ts`, conventions-app « Copie locale »): offline, the « Lu » never leaves the iPhone. Online, the server goes read then to read; between the two, the other iPhone may see it read (RG-102: the last write wins).
- **Unread** (not reachable in the block, kept for the toggle): its undo would force « Lu » with a new reading date and without the former position (RG-75). To settle before swipes come to lists that show read items (Bibliothèque).
- **Pin / unpin**: `setPinned(id, previous)`; the waiting pin line is replaced.
- The undo runs the inverse of what the action did, by the item's id, even once the card has left; a toast replaced by a newer one loses its « Annuler », as in the edition (D10 of edition-redesign).

### D11. When the item changes under the finger

`useSwipe` reads its options through `latest.current` at the release (`ui/useSwipe.ts`), and `ItemCard` recomputes its actions at each render from the entry the copy gives: the release does what the side shows then (the item pinned on the other iPhone meanwhile is unpinned, as the background said). A card that leaves the block during its swipe (read on the other iPhone, deleted, its fiche gone) is unmounted: no release, no action, and `useSwipe`'s unmount gives the scroll back. A write for an item deleted after its release is dropped silently by the replay (`offline-writes`, « A write for an item deleted meanwhile is dropped silently »). Cards are keyed by item id: the sixth item coming up never inherits a swipe.

### D12. Older or newer peers

- **App newer than its server**: `GET /api/item-gestures` answers `404`; `refreshGestures` stores nothing (its answer is not a setting), the copy keeps the defaults and the swipes work with them; `PUT` from Réglages fails with « Réglage non enregistré… », nothing changes. The NAS updates itself at night before the app is installed (ADR-0040), so this lasts a day at most.
- **Server newer than its app**: the former app never asks the new path.
- **Copy version 7**: migrated to 8 with the edition's setting kept; the item's setting comes with the next sync. A copy that never got the item's setting changing one side on Réglages sends the other at its default (as the editions, edition-redesign « Risks »).
- **Queue**: no new table, no new version.

### D13. Guarantees on the paths touched

- **RG-90**: both store queries are `WHERE user_id = ?` / keyed by `user_id`; the isolation sweep (`httpapi/isolation_sweep_test.go`) and `operations_test.go` gain `getItemGestures` and `setItemGestures`; item-gestures « Two users have their own setting of « À lire » ». In the app, the setting lives in the copy bound to its fingerprint (`openCopy` empties `gesture_settings`).
- **RG-12**: no path to the AI is added. The four actions are the existing item writes (`PATCH /api/items/{id}`, `PUT /api/items/{id}/progress`), which queue no analysis (`editing.UpdateReading`, « nothing is queued for analysis »); the sweep's « sends nothing to the AI for a private item » runs on the two new operations too; item-gestures « A private item swiped read sends only its reading write ».
- **RG-81**: no AI call.
- **Token**: the new routes are under `/api` and require the bearer token like every route (`api-conventions`, checked per operation by `operations_test.go`).
- **Logs** (ADR-0027): the handlers log nothing but their status, as the edition's; the app logs nothing (`git grep -n console` on the folders touched).

### D14. Numbers to settle just before the merge

Migration `00029`, contract `0.20.0`, copy version 8, story E9-07: those of `main` on 19 December 2026. Before the merge, `git fetch` and take the next free ones from `main` and from the open pull requests (rename the migration file, `latestVersion`, `SCHEMA_VERSION`, the contract version, the tests that name them).

## Implementation notes (2026-12-19, backend)

Where the backend departs from, or settles, what is written above:

- **`httpapi/body.go` too**: « refused before by `strictJSONBodies` » (D3) needs the operation registered there, as `setEditionGestures` is: `setItemGesturesPattern` (`PUT /api/item-gestures`) in `strictBodies`, `nonNullMembers`, `requiredMembers` and `nullRefused`; `body_internal_test.go` gains its line in `TestStrictJSONBodiesMemberNames`. « What it touches » did not list the file.
- **Generated enum names** (D3, task 1.2): oapi-codegen v2.8.1 gives `ItemGestureActionRead`, `…Pin`, `…Annotate`, `…Correct`, `…None`; no constant of another enum is renamed (`api.gen.go` gains lines only).
- **Store constants**: `store.ItemGestureRead`, `ItemGesturePin`, `ItemGestureAnnotate`, `ItemGestureCorrect`, `ItemGestureNone`, beside the edition's `GestureRead`…`GestureNone`, which keep their names.
- **Tests beyond the scenarios**: `store/item_gestures_test.go` (defaults, each user their own, an edition's action refused, the edition's setting untouched) and `store/migrations_reading_gestures_test.go` (the `CHECK` on each side, nothing else changed, the sequence untouched, an older binary applies nothing); in `httpapi/item_gestures_test.go`, a subtest beside the scenarios refuses `null`, an empty body, a doubled member and a member in another case, and checks that a body sent twice answers the same. The isolation sweep gives the other user a setting of « À lire » of their own (`correct`, `annotate`) and reads it in each state it compares.
- **Wiring**: `ItemGestures` is placed in `httpapi.Options`, `handlers`, `cmd/hippo/main.go` and the test server where a comment or a longer key isolates it, so that gofmt realigns no existing line.

## Implementation notes (2026-12-19, app setting stack)

Where group 3 departs from, or settles, D4 and D5:

- **The setting's type is `Gestures<K>`**, `{ right: GestureAction<K>; left: GestureAction<K> }` with `GestureAction<K>` indexed on `{ edition: EditionGestureAction; item: ItemGestureAction }`, in place of `GestureSettings[K]`: TypeScript 5 cannot index `GestureSettings[K][side]` by a generic `K` (the section's `names[gestures[side]]` did not type-check). `Gestures<'edition'>` and `Gestures<'item'>` are structurally `EditionGestures` and `ItemGestures`, which stay exported. `gestures.ts` also exports `GESTURE_KINDS` (the order a sync asks them), which `refreshEditions` iterates.
- **`KINDS` holds `actions` and `read` only**; its `read` answers `{ data?: unknown }`, checked by `isGestures` before it is stored. The `PUT` of each kind is `SENDS` in `features/settings/useGestureWrite.ts`: `Send` belongs to `features/classification`, which `features/offline` does not import.
- **Item names in `settings/texts.ts`**: `itemActionTexts` (D7) comes with group 5. The names are « Lu ou non lu », then `menuTexts.pin`, `menuTexts.annotate` + « … », `menuTexts.correct` (« Corriger… ») and « Aucune »: one source with the fiche's menu. Group 5 takes them from there, or moves them into `itemActionTexts` and points `gestureNames.item` at it.
- **Only `EditionView` calls `useGestures`** in `features/edition` (`MorningEdition` and `PastEditionScreen` go through it): one caller passes `'edition'`.
- **Each section is wrapped in a `View` `gestures-<kind>`**, so that the rows, `gestures-offline` and `gestures-unknown` of two sections are told apart (tests scope by it).
- **The route needs its kind**: `/gesture-side?side=right` without `kind` now goes back to Réglages, like any unknown value; the edition's test opens `/gesture-side?kind=edition&side=right`.
- **Test fixtures**: `FakeGestures<T>` is generic, `h.server.itemGestures` answers `/api/item-gestures` to the sync (`404` without `kept`); `testing/fakeItemGestures.ts` (`app.itemGestures`) holds the setting the app's client changes; `renderApp({ itemGestures, itemGestureServer })`; `asVersion7` moves the edition's row back into `gesture_setting`, and `asVersion6` goes through it.
- **Tests beyond the scenarios**: a refused token asks neither setting; the edition's setting without answer does not keep the other from arriving; an answer of « À lire » with an edition's action is not stored; a change of the edition does not discard a read of « À lire » (counters per kind); a full resync keeps the setting of « À lire »; a version-7 copy without any setting holds both defaults; one setting write at a time across both sections; `gesture-side` without a kind, with an unknown kind, or an unknown side goes back to Réglages.

## Implementation notes (2026-12-19, swipe in `ui/`)

Where group 4 departs from, or settles, D6 and D8:

- **Merged, not rebased** (task 4.1): `main` with `app-display-touch-ups` (PR #112, the haptic tick of `useSwipe`) was merged into this branch (dd86210) before the `git mv`; the hook keeps its signature, its options and its haptic, only its doc comment changes.
- **`lineKey` lives in `features/edition/stories.ts`**, beside the other pure rules of an event; `useLineFocus` now speaks of a line that left (`leftAt`, `left`) and says that a key holds no space (it joins them).
- **`SwipeShape` is exported** beside `SwipeAction`; `StoryAction` is `SwipeAction & { key, gesture, title, colour, reason, later? }`, its `colour` narrowed to the three it uses. The moving view gets `testID="swipe-moving"`, which the unit tests read; the line's styles are those of before, in an array.
- **Test helpers**: `src/testing/swipe.ts` holds `swipeHostOf`, `startSwipe`, `moveSwipe`, `releaseSwipe`, `interruptSwipe`, `underSwipe`, `offsetOf` and `SWIPE_WIDTH` (the former `LINE_WIDTH`, which no test imported); `swipe(title, side, share)` stays in `features/edition/__fixtures__/edition.ts`, since it finds a line by its event's title. `gestures.test.tsx` changes its imports and the grouping of its scenarios (below).
- **Scenario names**: in `gestures.test.tsx`, « A previous morning is swiped too » and « An older server offers no mark » now sit under « The setting of the edition swipes the lines of an edition only »; « À lire has no swipe » stays alone under the removed requirement until task 5.4 replaces it.
- **Tests beyond 4.2**: `storyActions.test.ts` « only « Pas pour moi » takes the line out of its card » (`leaves` is data now); `ui/SwipeRow.test.tsx` adds, beside the three of the shape `card`, a card whose action stays coming back, one whose action leaves staying out, one whose leaving action fails coming back, and the line's hairline and surface. The three tests of the shape fail on the former drawing. A native-driver offset is read again only at the next render: a card that left is checked by what still shows under it, not by `offsetOf`.
- **Doc**: `docs/dev/testing.md` (« Glisser ») follows the helpers to `src/testing/swipe.ts`, beside `conventions-app.md` (task 4.3).

## Implementation notes (2026-12-19, cards of « À lire »)

Where group 5 departs from, or settles, D7 to D11:

- **One source for the names of the setting** (D5, D7): `itemActionTexts.names` (`Record<ItemGesture, string>`, « Lu ou non lu », « Épingler », « Annoter… », « Corriger… ») lives in `features/today/itemActions.ts`; `settings/texts.ts` builds `gestureNames.item` from it with « Aucune », and no longer imports `menuTexts`. `settings` now imports `today` while `today` imports `settings` (`TodayScreen` → `BudgetAlert`, `useStats`): two-way between the folders, as `settings` and `news` already are, but no cycle between modules (`itemActions.ts` imports only `fiche/menu`, `fiche/texts` and types).
- **`itemActions` takes the summary's fields** (`Pick<ItemSummary, 'status' | 'is_private' | 'is_pinned' | 'read_status'>`) and keeps the fiche's actions by a `switch` on their key, dropping `retry`, `analyze` and `delete`; `ItemAction.colour` is narrowed to `accent`, `warning`, `textMuted`; the type of a set side but `none` is exported as `ItemGesture`.
- **`useItemActions(entry)` keeps its signature**: the leaving of a card is told by `ItemCard`, which wraps `run` and calls `onLeft` (its `leftAt[index]`) once a leaving action is done; the swipe, the menu and VoiceOver all go through that wrapper. « Annoter » and « Corriger » resolve `true` (the card does not leave). « Ouvrir » has the edition's icon, `arrow.up.right.square`.
- **The title « À lire » is an accessible `View`** (role `header`, label « À lire ») around its text, to receive the focus as the end line: `ThemedText` takes no `ref`. Tests that read the text « À lire » are unchanged.
- **No focus when the block goes**: « Lu » on the last card of « À lire », with no other item to read that has a fiche, empties the list, and `TodayScreen` unmounts the block (RG-100): neither a card nor the title is left to take the focus. The app does not move it elsewhere; iOS places it (delta `item-gestures`, « VoiceOver reaches every action of a card without a swipe », amended accordingly). `useLineFocus` finds no view and sends nothing; a test beside the scenarios, « the app moves no focus when the block goes with its last card », holds it.
- **Only the write is caught** in `useItemActions`: `kept(write)` wraps `forceReadStatus` and `setPinned` alone, so that « Enregistrement impossible » is shown only when the queue could not be written, never for the toast or a navigation.
- **The card's button has `testID="reading-card"`**; its label (`cardLabel`) and look are unchanged, its style one object, pressed by `onPressIn`/`onPressOut`.
- **Test helpers**: `menuDisabledLabelled(label)` in `testing/renderApp.tsx` (the mock of `ContextMenu` keeps `disabled`), for « none disabled »; `drawEntries` (`features/library/__fixtures__/entries.tsx`) provides `SyncContext` with the harness's engine, so that a card drawn alone (`ItemCard.test.tsx`) can write; `toastText`, `pressUndo` and `focused` stay in `features/edition/__fixtures__/edition.ts`, from where `follow` and `news` already import them.
- **How some scenarios are proven**: « « Annuler » pressed at once brings the card back » holds the reads of the copy with `heldCopy()` (the block is not read again) and checks that nothing shows under the card any more and its offset is 0; « A read is undone » and « A private item swiped read sends only its reading write » run against a fake server in the test that applies the reading writes as `editing.UpdateReading` does (read; to read with position 0, `read_at` and `read_progress_at` null); « A card read under reduced motion leaves without sliding » checks that no `Animated.timing` to the card's width was started; « The focus goes to … » read the view given the focus (`focused`). Annotations and Corriger are open sheets: the card under them is found among the hidden elements.
- **Tests beyond the scenarios**: `itemActions.test.ts` (each action of an item to read, read, pinned, not pinned; titles, icons and order equal to `ficheActions`; no deletion, reanalysis nor retry for a failed, private or queued item; `actionFor`; `itemDoneTexts`; the names of the setting); in `features/today/gestures.test.tsx`, « A write the iPhone cannot keep says so » (task 5.2): a read that cannot be queued shows « Enregistrement impossible », no message, and the card comes back; an « Annuler » of a pin that cannot be queued says the same and leaves the pin.
- **Order of the tests of 5.4**: « A card of À lire keeps its label with its actions » and « À lire does not use the setting of the edition » were written after the cards; each was seen failing with `ItemCard.tsx` and `ReadingBlock.tsx` of `HEAD` put back, then passing. The other scenarios of 5.1 to 5.3 failed before the code (no card took the touch).

## Adversarial pass (2026-12-19)

| # | Objection | Class | Resolution |
| --- | --- | --- | --- |
| 1 | `/api/items/gestures` collides with `/api/items/{item_id}`: precedence-dependent, `gestures` becomes a reserved id, an older server answers it as a malformed item. | blocking | D1: `/api/item-gestures`, top-level, tag `items`. |
| 2 | The spec `edition-gestures` says « À lire has no swipe » (scenario of « Swipes are offered in the list of an edition only »): the change contradicts a living spec. | blocking | Delta `edition-gestures`: the requirement is replaced by « The setting of the edition swipes the lines of an edition only », with « À lire does not use the setting of the edition » (RG-137: « distinct de celui de l'édition »). |
| 3 | Copying the setting stack (copy table, refresh, hooks, section, sheet, route) for a second setting doubles five files and their tests. | blocking | D4, D5: parametrised by `kind`; copy version 8 moves the edition's row into `gesture_settings`. |
| 4 | The copy's `gesture_setting` has `CHECK (id = 1)`: no second row fits, and SQLite cannot change a `CHECK`. | to clarify | D4: a new table keyed by kind, the row moved in the same migration; a failed migration recreates the copy, which refills at the next sync (`offline-cache`). |
| 5 | « Annuler » after « Lu » could lose a reading position or a first reading date. | blocking | D10: every item of the block is `to_read`, whose reading is always zero on the server (`progress.go:71-73`); « Non lu » restores it exactly, and offline replaces the « Lu » in the queue. Scenarios « A read is undone » and « A read undone without network sends nothing that reads it ». |
| 6 | « Annuler » pressed before the block is read again leaves the card slid out of view for good (`SwipeRow` keeps its offset, the entries do not change). | blocking | D8: a `round` key remounts the row on the undo of a leaving action; scenario « « Annuler » pressed at once brings the card back ». |
| 7 | The item changes under the finger (pinned or read on the other iPhone, deleted). | to clarify | D11: the release does what the side shows then; a card that leaves is unmounted, does nothing, gives the scroll back; two scenarios. |
| 8 | Two iPhones: setting changed on one, the other offline; read on one while undone on the other. | to clarify | RG-137 and D12: the server's setting, read after each sync, the last known kept offline, changed online only; item writes follow RG-102 (last write wins). |
| 9 | Undo of « Non lu » would lose the first reading date and the position. | minor | D10: not reachable in the block (every item is to read); written down for a later change that swipes read items. |
| 10 | Annotate and correct open sheets from Aujourd'hui: are the routes reachable outside the fiche, and does the card stay? | to clarify | They are root-stack sheets (`app/_layout.tsx`), opened by `annotationsHref` / `correctionHref` as the fiche does; the card does not leave (`leaves: false`), no message (RG-137). |
| 11 | VoiceOver: no swipe; a card that leaves drops the focus at the top of the screen. | blocking | D7, D8: the menu's actions as custom actions; `useLineFocus` moved to `ui/`, focus on the card that took the place, else « À lire »; three scenarios. |
| 12 | Dynamic Type: the word under the card can be longer than the third at accessibility sizes; the title must stay whole. | minor | D9: the word is decorative and hidden from VoiceOver; the threshold is a share of the width, not of the text; scenario « A card swipes at an accessibility size ». |
| 13 | A rounded card is not a line: the coloured background would show square corners, the hairline would be wrong, and `ContextMenu` breaks a `Pressable` whose style is a function. | blocking | D6 (`shape: card`: radius on the outer and the moving view, no own background, no hairline), D8 (plain style, pressed by `onPressIn`/`onPressOut`). |
| 14 | Colours: `warning` and `textMuted` under white or black text. | to clarify | D9: contrasts computed in light and dark, all ≥ 5.89 / 9.21. |
| 15 | Private item: could a swipe reach the AI? | to clarify | D13: only the existing item writes, which queue no analysis; sweep and one scenario. |
| 16 | RG-90 on the new table and in the copy. | to clarify | D13: `user_id` key, sweep, scenario; the copy is bound to its fingerprint. |
| 17 | Server older than the app: Réglages says « serveur injoignable » for a `404`. | minor | D12: lasts until the NAS updates (the same night); the swipes use the defaults meanwhile; scenario « A server without the setting of « À lire » leaves the defaults ». |
| 18 | `useSwipe` is edited by `ui-touch-ups` at the same time. | to clarify | D6: its signature and options do not change; this branch rebases on `ui-touch-ups` before the `git mv` (task 4.1). |
| 19 | « Non lu. » is listed by the proposal but no gesture of the block can produce it. | minor | Proposal amended: it is the toggle's message on a read item; the pure list has it, unit-tested, no scenario. |
| 20 | « Annoter » (fiche menu) and « Annoter… » (Ghislain's list) differ. | minor | D9: menu titles from `menuTexts` as they are, the setting's names as Ghislain listed them; to raise at his feedback if it bothers him. |

No objection needed a rule absent from RG-137: no question is left for Ghislain.

## Vocabulary

Added to `docs/glossary.md` (Lecture et organisation): **Gestes de « À lire »** — `ItemGestures` (`right`, `left`), `ItemGestureAction`: `read`, `pin`, `annotate`, `correct`, `none`; table `item_gestures`, `/api/item-gestures`; the action of a swipe of a card of « À lire » to the right and to the left, chosen in Réglages; at first « Lu ou non lu » on the right, « Épingler » on the left (RG-137); kept on the server, the same on all the user's iPhones; distinct from the **Gestes de l'édition**. The entry « Gestes de l'édition » gains the copy's table `gesture_settings` (kind `edition`) in place of `gesture_setting`. In code, « which setting » is `GestureKind` (`edition`, `item`), not a term of the glossary.

## Risks / Trade-offs

- [The swipe of a card feels different from a line] → same hook, checked on the simulator (task 6.1) in light and dark.
- [A toast replaced by the next one loses its « Annuler »] → as in Mail and the edition; the menu undoes too.
- [A card marked read leaves a gap until the block is read again (up to the 300 ms grouping)] → the card slid out already; the next one comes up after; accepted.
- [Two near-identical store files on the server] → D2, accepted over a disjunctive `CHECK` and a data migration.
- [Undo of « Non lu » loses data] → unreachable here (D10); to settle with swipes in the Bibliothèque.

## Migration Plan

1. Contract, migration, backend: the server answers the new path; the former app ignores it.
2. The NAS updates itself at night (ADR-0040); the app is installed after. Before the NAS update, the app uses the defaults (D12).
3. Rollback: the former app reads copy version 8 as « newer », drops and refills it (`offline-cache`, « The copy's schema is versioned… »): the edition's setting comes back with the next sync. The server's migration is additive (one table), no `Down`.

## Open Questions

None.

## Simulator check (2026-12-19, task 6.1)

On the iPhone 18 Pro simulator, development build of this branch, against a local backend with seven fictional notes to read (one pinned, two with a category):

- **Right swipe (default « Lu »)**: the card slides out, « Lu. » with « Annuler » above the tab bar, « Tout voir » goes from 7 to 6 and the next card comes up; « Annuler » puts the card back at its place (two `PUT /api/items/{id}/progress`, read then to read).
- **Left swipe (default « Épingler »)**: the card stays, the pin appears, « Épinglé. » with « Annuler » (`PATCH /api/items/{id}`).
- **A swipe brought back before the third**: nothing done, the card back at rest.
- **Long press**: the native menu gives « Ouvrir », « Épingler », « Annoter », « Marquer comme lu », « Corriger… » in the order of the fiche; « Corriger… » opens the correction sheet.
- **Réglages**: « Gestes de « À lire » » under « Gestes de l'édition », its note; the sheet of « Glisser vers la gauche » lists the five choices, the current one checked; « Annoter… » chosen, stored (`PUT /api/item-gestures`, `item_gestures` holds `read`/`annotate`).
- **Dark appearance**: a left swipe then opens the annotations sheet, without a message; the card is back at rest after it closes.
- **Vertical scroll** of Aujourd'hui over the cards is intact.

Not tried on the simulator, proven by the tests: offline then online, the largest text size, reduced motion, VoiceOver; the colour under a card while it moves (the tool releases before a screenshot can be taken). The haptic tick cannot be felt on the simulator.

## Numbers settled against `main` (2026-12-19, task 7.4)

`main` merged again after `morning-notification` (#113) and `ios-widget` (#114). They took **RG-135** (morning notification) and **RG-136** (edition widget) in `docs/metier.md`: the rule of this change is **RG-137**, renumbered everywhere it is cited by this change (contract, code comments, docs, these artifacts). Unchanged, still free on `main` and in no open pull request: migration `00029`, contract `0.20.0`, copy version 8. Réglages now orders « Gestes de l'édition », « Gestes de « À lire » », then « Notification du matin »; the MODIFIED requirement of the delta `settings-screen` was brought in line with `main` (the section « Notification du matin » and RG-135 kept), and the test « The switch works offline » of `morning-notification` now looks for the offline line inside the section of the edition, since Réglages has two sections of gestures.
