# Design

## Context

See `proposal.md` for the why. Today (after `news-follow`, `main` at 593deab):

- The API answers an edition whole (`getEdition`), a list of heads (`listEditions`) and the finish (`markEditionRead`). An edition "never changes but for `read_at`"; it is apart from `/api/sync` (RG-113). An event has no identifier in the contract: `followEvent` names one by `date`, `made_at`, `section` and its place among the events of its section that are no next step (news-follow D3). In the database each event is a row of `edition_stories` (`id INTEGER PRIMARY KEY`, `UNIQUE (id, user_id)`), deleted by cascade with its edition (RG-124).
- The app keeps the editions in the copy (`features/offline/editions.ts`, table `editions`: `date`, `made_at`, `read`, `body`), refreshed after each sync by the list, then each edition it does not hold. The finish waits in the queue (`queue/EditionReads.ts`), the follows in `queue/FollowWrites.ts`; the replay order is item writes, finishes, follows, captures.
- The edition is already a grouped list (`EditionSection`: one card per section, a hairline between lines), but each `StoryRow` unfolds `StoryText` in place, with `KeepRow`, `FollowRow`, `SourceLinks`, `ArticleLink` and `AiMark`.
- `react-native-gesture-handler` 3.4.0 and `react-native-reanimated` 4.7.1 are in `node_modules` only as optional peers of `expo-router` (`npm ls`), and ESLint refuses their import (`docs/dev/conventions-app.md`, « Dépendances »). « Organiser » already drags rows with React Native alone (`features/classification/arrange/useDrag`, conventions-app « Glisser une ligne »). The long-press menu is `ui/ContextMenu` (expo-router `Link.Menu`), its VoiceOver twin `ui/menuAccessibility`.

## Goals / Non-Goals

**Goals:** the specs of this change with the fewest new mechanisms: one route for the marks, one for the setting, state carried by the list the app already asks, the queue and copy patterns already used for the finish and the follows, and no new dependency.

**Non-Goals:** any change to the making of the edition, its prompts, its schemas or its cost; a generic per-user settings store; a client clock in the API.

## What it touches

- **Contract** (`api/openapi.yaml`, 0.18.0 → 0.19.0):
  - `EditionStory.id` (integer ≥ 1, required).
  - `EditionStoryState` `{id, read, dismissed}`; `EditionHead.story_states` and `Edition.story_states` (required, every event in the order of the edition: `followed`, `general`, `tech`). The descriptions of `listEditions` and `Edition` say that an edition changes only by `read_at` and `story_states`.
  - `markEditionStory`: `PATCH /api/editions/{date}/stories/{story_id}`, body `EditionStoryChange` `{made_at, read?, dismissed?}` (`additionalProperties: false`, `minProperties: 2`), answers `200 EditionStoryState`, `400`, `401`, `404`, `Cache-Control: no-store`. Parameter `StoryId`.
  - `markEditionRead`: its description says that the first finish makes the unread events read; it answers `EditionHead` with `story_states`.
  - `getEditionGestures` / `setEditionGestures`: `GET` / `PUT /api/news/gestures`, schema `EditionGestures` `{right, left}` of `EditionGestureAction` (`read`, `keep`, `follow`, `dismiss`, `none`), tag `news`, `no-store`.
- **Migration** `000NN_edition_redesign.sql` (NN = 28 today, D2).
- **Backend**: `internal/store` (`editions_read.go`: the state columns read with the events and the heads, `MarkEditionStory`, `MarkEditionRead` in one transaction; new `edition_gestures.go`), `internal/httpapi` (`editions.go`, new `gestures.go`; isolation sweep), `cmd/hippo` nothing. `internal/edition/reader.go` (the reading side only) passes the marks and the setting through; nothing of the making in `internal/edition` or `internal/news` reads the new columns (D6).
- **App**: `src/features/edition/` (new `StoryRow`, `StoryScreen` and its parts, `SwipeRow`/`useSwipe`, `DismissedLine`, `storyActions.ts`, `navigation.ts`; `shown.ts`; removed `StoryText`, `SourceLinks`, `AiMark`, `aiMark.test.tsx`, unfolding in `StoryRow`), `src/features/offline/` (`editions.ts`, `schema.ts` version 7, `queue/StoryMarks.ts`, `queue/queueSchema.ts` version 6, `replay.ts`, `gestures.ts`, `useEditions.ts`, new `useGestures.ts`), `src/features/settings/` (`GesturesSection.tsx`, route of the choice), `src/ui/Toast.tsx` (+ `ToastProvider` in `_layout.tsx`), routes `src/app/(tabs)/(today)/editions/[date]/index.tsx` (moved from `[date].tsx`), `editions/[date]/[story].tsx`, `src/app/gesture-side.tsx` (sheet), `(today,library)/_layout.tsx`.
- **Prompt and fiche schemas**: none. No eval run.

## Decisions

### D1. An event is named by its identifier, guarded by its edition's day and making

`EditionStory.id` is the `edition_stories.id` the edition already has. A mark carries the day in its path and the `made_at` in its body; the server updates only a row of that user, of the edition of that day made at that time. Why not news-follow's (section, place)? The next steps of « Tu suis » have no place in that naming, and a mark would need a fourth "section" for them; the place says nothing more than the id once the edition is fixed. The id alone is not enough: `INTEGER PRIMARY KEY` without `AUTOINCREMENT` may give an id again after a backup put back (ADR-0039) and a remade edition; the `made_at` turns that into a `404`, dropped silently by the queue (RG-123). Integer ids follow ADR-0035 (integers for rows the server numbers). Not an ADR: one field, undone by a new version of the contract.

### D2. The state lives on the event row; the setting in its own table

Migration `000NN_edition_redesign.sql` (goose, ADR-0032; a new file, no migration edited):

```sql
ALTER TABLE edition_stories ADD COLUMN read INTEGER NOT NULL DEFAULT 0 CHECK (read IN (0, 1));
ALTER TABLE edition_stories ADD COLUMN dismissed INTEGER NOT NULL DEFAULT 0 CHECK (dismissed IN (0, 1));
UPDATE edition_stories SET read = 1
  WHERE edition_id IN (SELECT id FROM editions WHERE read_at IS NOT NULL);   -- RG-123: finished, all read
CREATE TABLE edition_gestures (
    user_id TEXT PRIMARY KEY REFERENCES users (id),
    right   TEXT NOT NULL CHECK (right IN ('read', 'keep', 'follow', 'dismiss', 'none')),
    left    TEXT NOT NULL CHECK (left  IN ('read', 'keep', 'follow', 'dismiss', 'none'))
) STRICT, WITHOUT ROWID;
```

(`right` and `left` are SQLite keywords in joins: the columns are named `right_action` and `left_action`, chosen at implementation; the API keeps `right` and `left`.) Not synced: no `change_seq`, no tombstone, no sequence advanced. The columns are deleted with their row when the edition is deleted (RG-124: no reading date, no mark left). No `read_at` per event: nothing needs the date, and RG-124 asks for less. No row means the defaults (D9): the server writes a row only when the user changes the setting. A table of its own rather than columns on `users`: `users` holds identity, and a later setting will not have to share its migration. `SetEditionGestures` is one `INSERT … ON CONFLICT (user_id) DO UPDATE`.

### D3. The other iPhone learns the state from the list it already asks

`listEditions` answers, for each head, `story_states`: at most 10 + 10 + 10 events of ids and two booleans, 7 editions, a few kilobytes. The app already asks the list after each sync (`refreshEditions`); it now stores `story_states` in a new column `states` of the copy's `editions` and asks no edition again. Rejected: a version number per edition (one more mechanism for the same bytes); `read` and `dismissed` inside `EditionStory` only (the copy would have to ask the whole edition again to learn a mark, or patch its stored body, which is the server's answer). `getEdition` answers `story_states` too, so that an edition fetched alone is complete, and so does `markEditionRead` (the finish changes them).

### D4. A mark sends only what it changes; the last to reach the server wins

A gesture writes field marks: read → `read`; dismiss → `dismissed: true` and `read: true`; put back → `dismissed: false`; « Annuler » of a dismissal → `dismissed: false` and `read` as it was. The queue (`queue/StoryMarks.ts`, table `story_marks` of the queue file: `date`, `made_at`, `story_id`, `field`, `value`, `written_ms`, `accepted_ms`, primary key `(date, story_id, field)`) replaces a waiting mark of the same field, as `WriteQueue` does for an item (RG-102: "pour un même champ, la dernière gagne"); the replay sends one `PATCH` per event with every field waiting, in the order of their first `written_ms`. "Le dernier geste gagne" is read as RG-102 reads it for the items: the last one received by the server, no client clock. Why per field: a whole state `{read, dismissed}` sent by an iPhone that was offline would undo the other's dismissal by its « read ». The server enforces `dismissed ⇒ read` on the request (a body `{dismissed: true, read: false}` is a `400`), not as a table constraint: an event dismissed may still be made unread by the API, which no screen offers.

### D5. The finish reads the unread events, once, on both sides

Server: `MarkEditionRead` sets `read_at` and, only when `read_at` was null, `UPDATE edition_stories SET read = 1 WHERE user_id = ? AND edition_id = ? AND read = 0`, in the same transaction; a second finish changes nothing (RG-123: "la première fois compte"), so an event made unread after the finish stays so. App: `finishEdition` drops the waiting `read = 0` marks of the edition in the same queue write (`StoryMarks.dropUnread(date)`), and the overlay shows every event of a finished edition read unless a mark written after the finish says otherwise. The replay sends finishes before marks (offline-writes): a mark made after a finish reaches the server after it.

### D6. A dismissal is a mask nothing else reads

No code of `internal/edition`, `internal/news` or the follows reads `read` or `dismissed`: the sorting, the "already told" rule (RG-114) and the follows read the articles and the steps, not the state. A test makes two users' editions from the same articles, one with a dismissal, and compares the requests sent to the fake analyzer and the editions made (edition-reading, « The next edition is made as if nothing were dismissed »). A dismissed next step keeps its follow: `MarkEditionStory` touches `edition_stories` only.

### D7. Yesterday's edition until today's

`shown.ts` (pure) gets the rule of RG-122 rewritten: the edition shown is the one of today in Paris when the copy holds it, else the one of yesterday when it holds it; the line above (« arrive vers 6 h 15 », « pas encore arrivée », « Pas d'édition aujourd'hui ») is computed as today from 5:00, `checkedMs` deciding « none » after noon as now. `editionDay` keeps its meaning for the rest (it is still the day "J'ai terminé" records, because it is the edition shown that is finished). `pastMornings` leaves out the one shown. `MorningEdition` takes `past` from the shown edition's date, not from the hour.

### D8. The swipe with React Native alone

No new dependency: `react-native-gesture-handler` would be the natural tool, but it is not declared (workflow stop case 3), and « Organiser » proves React Native's responder and `Animated` on the native driver are enough on this version. `features/edition/useSwipe.ts`: the row claims the touch in `onMoveShouldSetResponderCapture` only when the horizontal move exceeds 10 points and twice the vertical one, and refuses to give it back (`onResponderTerminationRequest` → false); the row translates by `Animated.event` on the native driver; at release, beyond a third of its width it runs the action and springs back (dismiss: slides out, then the list removes it), else it springs back. The background shows the colour, icon and word of the side; the icon scales up past the third (`Animated.interpolate`). With « Réduire les animations », the line goes straight to its end position. While a row holds the touch, the list does not scroll: React Native disables a native scroll only when the responder is an **ancestor** of the scroll view (react-native 0.88.2, `node_modules/react-native/React/Fabric/Mounting/ComponentViews/ScrollView/RCTScrollViewComponentView.mm:576`, `_shouldDisableScrollInteraction`), so a row cannot; the row therefore asks the screen's `ScrollView` to stop scrolling through a context (`scrollEnabled` false while swiping, back at release). **Task 5.1 is a spike on the iPhone 18 Pro simulator** that proves it (horizontal swipe without vertical drift, vertical scroll untouched, a swipe started during momentum refused as in `useDrag`'s `listOffset`). If it fails, the fallback is the `useDrag` shape: one capture view around the list resolving the row under the finger from `onLayout` geometry. If that fails too, the change **stops** and asks Ghislain to declare `react-native-gesture-handler` (stop case 3). `PanResponder` itself is not used: its `onMoveShouldSetPanResponderCapture` is the same responder hook with more allocations (react-native 0.88.2 `Libraries/Interaction/PanResponder.js`).

**Outcome of the spike (task 5.1, 18 December 2026, iPhone 18 Pro simulator, fictional server)**: it holds, without a new dependency, in the first shape (the row's own responder and the scroll lock of `Screen`). Swipes to the right and to the left do their action, a short one does nothing, the vertical scroll is untouched, the toasts show. A swipe started during momentum could not be tried cleanly (the simulator's tool arrives once the list has stopped); iOS gives that touch to the scroll view, so there is no guard against momentum in `useSwipe`, as `docs/dev/conventions-app.md` says. One departure: the row follows the finger by `setValue` on a native-driver `Animated.Value` from the responder handlers, as `useDrag` does, not by `Animated.event`: the responder events are JavaScript events, and `Animated.event` on the native driver binds native events only (`onScroll`).

### D9. Every action is one function, three entries

`features/edition/storyActions.ts` (pure): from an event, its edition, the kept pages, the follow state and the copy's marks, it lists the actions, each with its menu title, swipe word and colour, whether it can be done, and its reason when not (« Pas de suivi possible… », « Tu suis déjà 10… », « Déjà dans ta bibliothèque. », « Rien à annuler ici… », « Rien à garder dans cet événement. »). `useStoryActions(story, edition)` binds them: read/unread/dismiss/put back through `useStoryMarks()` (the queue), keep through the existing capture path of `KeepRow` with `proposedArticle`, unkeep through `useUndoKeep` (only when `isUndoable`: RG-125), follow/unfollow through `useFollow(story, edition)` (which each row already pays for through `useFollows`). The swipe takes the action of its side from `useGestures()` (copy, defaults `read`/`dismiss`); the long press passes the list to `ui/ContextMenu` (expo-router 58.1.0 `Link.Menu`, `node_modules/expo-router/build/link/elements.d.ts:195`); VoiceOver gets the same list but « Ouvrir » through `ui/menuAccessibility`. No action exists only in a gesture (RG-134). An edition without ids (older server) gives no read, unread, dismiss, put back.

### D10. The toast

`ui/Toast.tsx` and a `ToastProvider` above the tabs (root `_layout.tsx`): one message at a time, the newest replacing the former (whose undo is then lost, as in Mail), bottom, above the tab bar (safe area + tab bar height), 5 s, 10 s while VoiceOver runs (`AccessibilityInfo.isScreenReaderEnabled`), announced (`ui/useAnnounced`). « Annuler » runs the inverse the action returned when it ran. An impossible action shows its reason without « Annuler ». The undo of « Suivre » is « Ne plus suivre »: online the follow then shows among the stopped ones of « Nouvelles suivies » for 30 days (RG-128, see Risks).

### D11. The screen of the event and its navigation

Route `(tabs)/(today)/editions/[date]/[story].tsx` (`[date].tsx` moves to `[date]/index.tsx`; both declared in `(today,library)/_layout.tsx`), title-less native bar with « Aujourd'hui » back (or the edition's date when pushed from a previous morning) and « Lue » / « Non lue » as `headerRight`. `StoryScreen` reads the edition from the copy by `useEdition(date)` and the event by id; missing: « Cette édition n'est plus disponible. ». « Précédente » / « Suivante » call `router.setParams({ story })` (expo-router 58.1.0, `build/global-state/routing.d.ts:1`): the screen is replaced in place, so going back always returns to the edition. The order is `navigation.ts` (pure): `followed`, `general`, `tech`, without the dismissed ones as the copy shows them. Arriving on an id that is unread marks it read once per arrival (a `useEffect` keyed on the id), so « Non lue » touched there stays. Parts: `StoryHeader` (overline, title), `WrittenBy` (the box), `StoryBody` (sentences with `SourceTag`; `Disagreement` and the previous step for a next step), `KeepRow` and `FollowRow` as they are, `MediaList` (folded, `ArticleRow` with « Lu par l'IA » / « Titre seul : son site refuse l'IA »), « Pas pour moi », `StoryPager` (bottom toolbar). `KeepRow` and `FollowRow` keep their tests; their « in an unfolded event » wording goes.

### D12. The list

`StoryRow` becomes a non-folding line inside `SwipeRow`: dot, overline (`captionOf` reworked: « Majeur » danger, « Important » warning, topic accent, « À la une », « Du nouveau depuis hier »), title (3 lines, whole at accessibility sizes), `MediaInitials` (three round initials of distinct media) and « N médias » or the name, « Gardée » and « Suivie », chevron. `EditionSection` takes the dismissed ones out before `surplusOf` (D-level reading of RG-122: the six are the six shown) and ends with `DismissedLine` (« N écartée(s) · Revoir », then each with « Remettre »). The header is `summaryOf`: « N événements · M min · K non lues », N every event of the edition, dismissed included (it says what the edition holds), K the unread.

### D13. The setting on the iPhone

The copy keeps the setting as the server answered it in one row of a table `gesture_setting` (copy version 7, created by its entry only, emptied by `openCopy` for another fingerprint, kept by a full resync, like `shopping_list`). `refreshGestures` runs in the same follow-up as the editions (`followUp.ts`), after each sync the server answered. Réglages changes it online only: `PUT`, then the copy, then the screens; a failure says « Réglage non enregistré… » and queues nothing (RG-134: "il se change en ligne seulement"). Rejected: the theme's local store (`themeChoiceStore`), which is per iPhone.

### D14. The copy and the queue versions

Copy version 7: column `states` on `editions` (JSON of `story_states`, null until a list gave it), table `gesture_setting`, and `made_at` emptied for the editions held so that the next refresh asks them again for their ids (the pattern of migration 4, conventions-app « Redemander les éditions »). Queue version 6: table `story_marks`; another fingerprint empties it. Overlay (`laidOverStates`, pure): server states, then the finish waiting (every event read), then the marks waiting, in `written_ms` order.

### D15. Guarantees on the paths touched

- **RG-90**: `MarkEditionStory` updates `WHERE s.user_id = ? AND s.id = ? AND s.edition_id = (SELECT id FROM editions WHERE user_id = ? AND date = ? AND made_at = ?)`; the heads read states with `user_id`; `edition_gestures` is keyed by `user_id`. The isolation sweep (`httpapi/isolation_sweep_test.go`) gains the three operations; edition-reading and edition-gestures have their scenarios.
- **RG-12**: no path to the AI is added or changed; the keep by swipe is the capture path whose guarantee is already tested (news-keeping).
- **RG-81**: no AI call.
- **Logs** (ADR-0027): no title, sentence, medium nor link in any new log line; the mark route logs nothing but its status, as `markEditionRead`.

### D16. Numbers to settle just before the merge

Migration `00028`, contract `0.19.0`, copy version 7, queue version 6, story E8-07: those of `main` on 18 December 2026. Before the merge, `git fetch` and take the next free ones from `main` (rename the migration file, `latestVersion`, the versions, the tests that name them).

## Implementation notes (2026-12-18, backend)

Where the backend departs from, or settles, what is written above:

- **Through `edition.Reader`**: the handlers reach the marks and the setting through the `Editions` interface (`MarkStory`, `Gestures`, `SetGestures`), which `edition.Reader` passes to the store, rather than a second interface wired in `cmd/hippo`. `cmd/hippo` stays untouched; `internal/edition/reader.go` changes (the reading side: `Story.ID`, `Reading.States`), the making does not.
- **The state beside the events**: `store.KeptEdition.States` holds one `StoryState` per `Stories`, in the same order, and `store.EditionHead.States` the order of the edition; `store.EditionStory`, which `SaveEdition` writes, gains no field.
- **Defaults in the store**: `store.EditionGestures` answers `DefaultEditionGestures()` (`read`, `dismiss`) without a row; `dismissed ⇒ read` is applied by the `UPDATE` itself (`MarkEditionStory`), and the pair `{dismissed: true, read: false}` refused `400` by the handler before.
- **Problem `instance`** of a mark: the path of the request, as for the editions, so that the sweep finds nothing of the other user in it.
- **Generated enum names**: the value `none` of `EditionGestureAction` collides with the one of `ExtractionMode`, so oapi-codegen now prefixes the constants of `ExtractionMode` (`ExtractionModeFull`); `httpapi/items.go` follows (one line).
- **`story_states` bounded**: `maxItems: 30` (10 + 10 + 10).

## Implementation notes (2026-12-18, app: copy and queue)

Where section 4 departs from, or settles, what is written above:

- **`ShownEdition`, not `StoredEdition`**: `editionOf` keeps its shape (`{edition, read}`, the copy alone); `editionAndStatesOf` reads the body and the `states` column in one statement. The states the screens see come from `storyStates.ts` (a new file): `shownEditionOf(stores, date)` reads the queue, then the copy, and `laidOverStates` (pure) lays them over; `ShownEdition = StoredEdition & { states: StoryStates }`, `StoryStates` a record by event `id` of `{read, dismissed}`. `useEditionOfDay` and `useEdition` answer `ShownEdition` through `engine.shownEdition(date)`; `stateOf(states, story)` and `markedStory(edition, story)` (null without `id`) are the helpers of the next sections.
- **The finish in the overlay is the queue's only**: an edition finished whose states are still unknown (an older copy before its refresh) shows its events unread, as offline-cache asks (« no event read nor dismissed until its state is known »); the `read` column of the copy is not read for it.
- **`dropUnread` drops the accepted marks « unread » too**, not only the waiting ones: one accepted before the finish is read by the server's first finish, and showing it unread after the finish would be wrong until the next refresh. `EditionReads.add` takes the drop as `alongside`, so that both happen in one write of the queue.
- **A mark written again moves to the end** (its `written_ms` is the new one), as a field written again in `WriteQueue`: "the order of their first `written_ms`" is the order of the earliest mark still waiting for each event.
- **Accept and drop are guarded** on the mark sent (`made_at`, `value`, `written_ms`): a mark written again during its request stays waiting and goes at the next replay.
- **The accepted finishes and marks leave the queue at the end of the refresh**, after the states of the list and the editions made again are written (`EditionReads.daysAfter(startedMs)` gives the finishes that still count in what it writes): a screen that reads in between sees their effect twice, never zero times, even while an edition made again (or emptied by migration 7) is being asked. The finishes were dropped before the list until this change.
- **The marks of an edition whose finish still waits are held back** (`sendMarks` skips the days of `EditionReads.pending()`): a finish answered `500` and sent again after a mark « unread » would read the event again and lose the last gesture (RG-102, RG-123).
- **`dropUnread` runs only when the finish is recorded**: a second « J'ai terminé » drops no mark.
- **Each step of the follow-up is caught**: `refreshFollows` failing no longer keeps `refreshGestures` from being asked (offline-cache: « a failure… change nothing »).
- **`{dismissed: true, read: false}`** can be queued only if an event is made unread while its dismissal waits, which no screen of this change offers; the server answers `400` and both fields are dropped silently.
- **Tests**: `captures.test.ts`'s `offline()` now waits for the replay that follows its first sync (it read the queue a little longer and crossed the capture of the test); `sync.follows.test.ts` « A copy of the former version gains the follows » now sees the edition asked again by migration 7.

## Implementation notes (2026-12-18, app: the list and the swipes)

Where tasks 5.2 to 5.8 depart from, or settle, what is written above (the spike of 5.1 is still to do):

- **The day shown** (D7): `heldMornings(db, today)` takes the date in Paris and answers as `day` the day of the edition shown (`shownDay`: today when the copy holds it, else yesterday when it holds that one); `useEditionOfDay(today)` reads that edition, `useMornings(today)` the same mornings, so `pastMornings` leaves yesterday out while it is shown. `shown.ts` answers `blockState`: `edition` with `past` and `awaited` (null before 05:00 and for the day's), or `missing`.
- **Without yesterday's edition**, the line is shown alone from 05:00, as with it; before 05:00 the block shows its links only (`missing` with `why` null).
- **The header** omits « 0 non lue » and, as before, the minutes when the server does not tell them.
- **« Tu suis »** gets the line of its dismissed next steps too, as the other sections (RG-133 names « sa section »); its quiet line counts every next step, dismissed included, so that its words do not change with a dismissal.
- **The screen of an event is provisional** (`StoryScreen`, route `editions/[date]/[story]`, `[date].tsx` moved to `[date]/index.tsx`): the title, `StepText` for a next step, `KeepRow` and `FollowRow`, so that their tests stay green until section 6 replaces it. It does not mark the event read on arrival (6.1): the scenario « Reaching the end does not make the edition read » checks the rest and leaves « every event is read » to 6.1. An event without `id` (older server) is named in the route by its place, `@3` (`navigation.ts`).
- **Removed**: `StoryText`, `AiMark`, `aiMark.test.tsx`, the tests of the removed requirements (unfolding, links in the list). **Kept for section 6**: `SourceLinks`, `ArticleLink` (without the mark) and `Disagreement`, which `StepText` still draws.
- **Undo** runs, at the time it is pressed, the inverse action of the event as it is then (`useStoryActions` keeps the latest list): « Annuler » of « Garder » is « Ne plus garder », and says why when it can no longer be done; of « Ne plus garder », « Garder » of the same article; of a mark, the mark back; of a dismissal, `putBack` with the read state before. A queue that cannot be written says « Enregistrement impossible » in an alert, as « Suivre ». `useUndoKeep` answers `undone()` (a promise of whether the item is gone) beside `undo`.
- **Unkeep impossible** says « Rien à annuler ici : supprime l'élément depuis sa fiche. » for an item with something to lose, and the existing « Annulation impossible : serveur injoignable… » of news-keep for an item already sent, without network (added to the reasons of edition-gestures).
- **Unkeep while the capture is on its way** (being sent, or accepted before its item reaches the copy), where `KeptLine` shows no « Annuler » until the item is there: the action is `later`; asked from the message, the menu or a swipe, it waits and is done once the copy tells the item (`useStoryActions`, an effect on the actions), never « Rien à annuler ici ». An « Annuler » that the queue cannot keep says « Enregistrement impossible », as the gesture.
- **The scroll lock** is given back at the release, at an interruption, and when the row is unmounted during its swipe (the edition finished or read elsewhere).
- **The focus after a dismissal** (`useLineFocus`, shared by the sections and « Tu suis ») follows the identifiers of the lines drawn, not their number: a folded section keeps six lines. It is given at the first change of the lines after the dismissal, or not at all.
- **The initial of a medium** skips a leading article (« le », « la », « les », « l' », « the »).
- **The swipe** (D8): one module, `useSwipe`; no guard against momentum in it (the scroll view takes a touch while it moves; to check in 5.1). Colours: read and follow `accent`, keep `success`, « Pas pour moi » `textMuted`, words and icons in `onAccent`. Icons: `envelope.open`, `envelope.badge`, `bookmark`, `bookmark.slash`, the follow symbol, `eye.slash`.
- **The toast** rises 16 points in 180 ms rather than fading in (jest does not run native-driver animations, and a half-transparent message reads badly), at `sizes.tabBar` (a new token, 49 points) above the safe area. The initials of the media have their token too (`sizes.initial`, 20 points, scaled by the text size).
- **Test fixtures**: `anEdition` gives each event its own `id`; `FollowServer` applies the marks to its editions; `renderApp({ gestures })`; the `ContextMenu` mock keeps the actions (`chooseInMenu`, `menuTitlesLabelled`); swipe helpers in `features/edition/__fixtures__/edition.ts` (`docs/dev/testing.md`).

## Implementation notes (2026-12-18, app: the screen of the event)

Where tasks 6.1 to 6.4 depart from, or settle, D11:

- **Read on arrival**: `StoryContent` is keyed by the `made_at` of the edition and the event in the route, so that each arrival, by its line or by « Précédente » / « Suivante », mounts it again and marks the event read once (`useStoryMarks().setRead`, through the queue). It marks only once the copy read is the latest (`settled`), never on an answer read before a mark; a queue that cannot be written leaves « Non lue » in the bar. « Reaching the end does not make the edition read » now checks that every event opened is read.
- **« Lue » / « Non lue »** is a native item of the bar (`unstable_headerRightItems`, labelled with the title), which iOS keeps from scrolling the screen to its top; it runs the action of `useStoryActions` with `{ quiet: true }`: no toast, the bar says it. While the screen shows no event (gate, edition gone), the bar has no item at all, neither « Lue » nor the stack's « Capturer » and « Réglages ».
- **An event of an older server** (without `id`, named `@3` in the route) opens without a mark, without « Lue » and without « Pas pour moi », and keeps « Précédente » / « Suivante ».
- **`walkOf`** (pure): the events of `storiesOf` (`followed`, `general`, `tech`), the dismissed ones left out, the folded ones in; an event dismissed meanwhile keeps its neighbours without a place.
- **The scenario « Suivante crosses the folded events »** had 7 general events, the seventh folded; RG-122 never folds one alone (`surplusOf`). It now has 8, the seventh and the eighth folded, and « Suivante » touched three times (`story-screen` delta aligned).
- **`StoryPager`** is drawn after the scroll view, absolute above the tab bar; the screen leaves its height free under its content. « Précédente » and « Suivante » are labelled with the event they show.
- **A tag** unfolds the list of the media, marks the articles of its sentence (`accessibilityState.selected`, a 12 % accent tint), scrolls the list under the bar within what the screen can scroll (`useReveal`, `Screen` gains `onLayout` and `onContentSizeChange`) and gives VoiceOver the title of the list. Touching the title of the list folds it and unmarks.
- **The list of the media** counts distinct media, as the box « d'après N médias »: « Le média · lu par l'IA », « Les 3 médias · aucun lu par l'IA »; « K lus » counts the media with an article the AI read. Without `link_only` on one article, neither part nor the line of each article is said.
- **Links**: `ArticleRow` is a `link` only when `isOpenable` (`http`, `https`, any case), else plain text without the arrow; a refused `Linking.openURL` says « Impossible d'ouvrir l'article. » in a line `alert`, announced, without keeping the error (it may hold the address).
- **A next step**: `StoryBody` draws its facts with their tags, then `StepText` (its disagreements, the previous step, « Voir le fil »). `Disagreement` takes what follows each sentence as a render prop: tags on the screen, `SourceLinks` in the thread. `otherArticles` and « Aussi dans » go: every article is in the list of the media.
- **« Pas pour moi »** runs the `dismiss` action of `useStoryActions` (its toast « Écartée. » with « Annuler »), then `router.back()`.
- **Wording**: the empty « Nouvelles suivies » now says « Ouvre un événement de l'édition et touche « Suivre ». » (`follow-screens` delta: « The list of the followed events tells what moved » and « « Ne plus suivre » stops at once… », whose scenario named an unfolded event, are MODIFIED; `docs/spec-v1.md` aligned). The comments of `KeepRow`, `FollowRow` and `keptView` no longer speak of an unfolded event.
- **Tests**: `StoryScreen.test.tsx` and `navigation.test.ts` hold the scenarios of 6.1, 6.2 and 6.4; those of 6.3 stay in `KeepRow.test.tsx`, `undoKeep.test.tsx`, `FollowRow.test.tsx` and `followed.test.tsx`, now through the screen. « An event opens on its own screen » and « An event opened is read » run with writes unanswered, the first checks that Aujourd'hui was not scrolled; « The focus follows the gesture » (keep and follow) checks the label of the line between the two gestures. `nativeHeader.ts` gives the `title` of a text item.

## Implementation notes (2026-12-18, app: Réglages)

Where task 7.1 departs from, or settles, D13:

- **The write**: `features/settings/useGestureWrite` sends both sides (`PUT /api/news/gestures`) as a management write, under the mutation key `['gestures']`, one at a time (a second touch while one waits sends nothing), `sendBounded` (15 s), `networkMode: 'always'`, `retry: 0`, never queued. Once the server answers, `engine.keepGestures` (`useKeepGestures`) writes the answer in the copy (`storeGestures`) and tells the screens, without a sync: the list of the edition follows at once. A copy that cannot be written gets it from the next `refreshGestures`.
- **One message for every failure**: no answer, a refusal and a `401` all say « Réglage non enregistré : serveur injoignable. Réessaie avec le réseau. » in the sheet, and change neither the copy nor the queue.
- **The current choice** closes the sheet without sending anything.
- **A copy that cannot be read** (`useShownGestures` answers `unknown`): both rows are disabled, show « – », and say « Réglage illisible : copie locale indisponible. Ferme puis rouvre l'appli. » under them and as their hint; the sheet lists no choice. A choice sends both sides, so the other side would overwrite the setting of the server with the defaults; reading the server before writing would be a second request for a state the engine keeps until the app is launched again.
- **A read older than a change**: the engine counts the settings Réglages keeps (`keepGestures`); a `refreshGestures` whose read started before one of them does not store its answer (checked inside the write), the next sync reads the setting again.
- **Offline** (the sync state), both rows are greyed, disabled, with « Disponible avec le réseau » under them and as their hint; the iPhone keeps showing the last setting it holds.
- **The note** says « Vaut pour tes iPhone. Toutes les actions restent dans l'appui long et dans l'écran de chaque événement. » (`settings-screen` delta aligned). The names of the actions are those of the menu of a line (`actionTexts`), « Lue ou non lue » for `read`, then « Aucune ».
- **The sheet** is the route `gesture-side` (`?side=right|left`, any other value back to Réglages), a sheet of the root stack beside `settings`.

## Simulator check (2026-12-19, task 8.2)

On the iPhone 18 Pro simulator, against a local backend with fictional editions: right swipe (read, then unread again), left swipe (dismissed, then kept once Réglages set « Garder » on that side), a short swipe that does nothing, the vertical scroll left intact, « Annuler » of a keep, « 1 écartée · Revoir » and « Remettre », the long-press menu, the screen of an event with its tags, its list of media, « Précédente » / « Suivante » and the read state in the bar, Réglages changing a side (`PUT /api/news/gestures` received), yesterday's edition kept under « L'édition de ce matin n'est pas encore arrivée », light and dark. Not checked by hand, left to the tests: VoiceOver, the largest text size, reduced motion, offline then online.

## Verification (2026-12-19, task 8.3)

`code-reviewer` on each slice and on the whole diff, every finding settled; `/opsx:verify`: 32 of 36 tasks before the merge steps, the 180 scenarios of the deltas each named by a test, no log added, nothing changed in `infra/`, `app/package.json` or `backend/go.mod`. `/web-design-guidelines` reads web pages and was not run on these React Native screens: their accessibility (labels, VoiceOver actions, 44-point controls, text size, reduced motion) is held by the tests named after the scenarios.

## Adversarial pass (2026-12-18)

| # | Objection | Class | Resolution |
| --- | --- | --- | --- |
| 1 | An event has no stable name: news-follow's (section, place) does not reach the next steps, and an id alone can be given again after a backup put back. | blocking | D1: `id` + day + `made_at`; a stale mark is a `404`, dropped silently (RG-123). |
| 2 | The editions are outside `/api/sync`: how does the other iPhone learn a mark or a dismissal? Asking every edition again after each sync costs 7 editions each time. | blocking | D3: `story_states` in the list it already asks. |
| 3 | « Le dernier geste gagne » with two iPhones: a whole state from an iPhone back online would undo a dismissal made on the other. | blocking | D4: per-field marks, last received wins, as RG-102 for items; no client clock. |
| 4 | « J'ai terminé » and the marks race: an event made unread after the finish, offline, could be read again by the finish sent later; one made unread before could survive it. | blocking | D5: the server reads events only at the first finish; the queue drops earlier unread marks and sends finishes before marks. |
| 5 | Edition deleted after 30 days while a mark waits; and RG-124 "ni date de lecture". | to clarify | D2: columns on the event row, deleted by the cascade; no date kept; `404` dropped silently. |
| 6 | A dismissal could leak into the next edition or the AI, which RG-133 forbids. | to clarify | D6: nothing reads it; a test compares the AI requests. |
| 7 | Keep and Follow by swipe re-implement `KeepRow`/`useFollow` and drift from them; « ne plus garder » could delete an item with a fiche without confirmation (RG-79). | blocking | D9: one action list over `useFollow`, the keep capture path and `useUndoKeep`; unkeep only when « Annuler » would be offered, else impossible with a reason. |
| 8 | A swipe library is a new dependency (stop case). | blocking | D8: React Native alone like `useDrag`, spike first; stop and ask only if both shapes fail. |
| 9 | VoiceOver users cannot swipe; RG-134 says no action is reserved to the gesture. | blocking | D9: the same list as custom actions and in the menu; the screen gives them too. |
| 10 | Yesterday's edition kept until today's: « J'ai terminé » at 10:00 would record which day? « Matins précédents » would list it twice. | to clarify | D7: the edition shown is the one finished; `pastMornings` leaves it out. |
| 11 | « Voir les autres » counts dismissed events, and « Précédente / Suivante » could jump over folded ones or land on a dismissed one. | to clarify | D11, D12: the six are those shown; the pager walks every not dismissed event, folded included. |
| 12 | A next step of « Tu suis » dismissed or swiped « Suivre »: its follow? | to clarify | RG-133: the follow stays; on a next step, « Suivre » is « Ne plus suivre » (it is followed). |
| 13 | The setting on two iPhones, one offline. | to clarify | D13: server row, read after each sync, last known kept offline, changed online only (RG-134). |
| 14 | Older copy and older server: bodies without ids. | minor | D14: copy 7 asks editions again; an edition without ids offers no mark (edition-gestures). |
| 15 | Undo of « Suivre » leaves a stopped follow visible 30 days. | minor | D10 and Risks: accepted as « Ne plus suivre » (RG-128); noted for Ghislain's feedback. |
| 16 | The header « 9 événements » vs « 3 sur 8 » in the pager once one is dismissed. | minor | D12: the header says what the edition holds, the pager what is left to walk. |

## Rules written in `docs/metier.md` (French)

RG-122 and RG-123 rewritten, RG-133 and RG-134 added, one sentence retouched in RG-125, RG-128 and RG-129, each dated 18 December 2026, in the exact words of Ghislain's brief.

## Vocabulary

Added to `docs/glossary.md` (Veille): **Écran de l'événement** (`StoryScreen`, route `editions/[date]/[story]`); **Événement lu** (`read` of `EditionStoryState`, `edition_stories.read`), not the reading status of an item; **Événement écarté** (`dismissed`, « Pas pour moi »), a mask, not a deletion; **Gestes de l'édition** (`EditionGestures`, `edition_gestures`, `right`/`left`, `EditionGestureAction`). « Pastille « accepte l'IA » » is marked removed by this change. « Lu par l'IA » names what an article says, not a term of its own.

## Risks / Trade-offs

- [The swipe with React Native alone feels worse than Mail's] → spike first on the simulator (D8); stop case if neither shape holds.
- [A toast replaced by the next one loses its « Annuler »] → as in Mail; the menu and « Revoir » still undo.
- [A copy that never received the swipe setting shows the defaults; changing one side there sends the other at its default, over a choice made on the other iPhone] → only before the first sync after the update, since every sync reads the setting; accepted, since the setting is sent whole (D13).
- [« Annuler » after « Suivre » online leaves a stopped follow in the list for 30 days] → accepted reading of RG-128; Ghislain's feedback decides if a deletion of a fresh follow is worth a route.
- [Marks of a remade edition are lost (backup put back)] → rare (ADR-0039), said nowhere, as a finish of a deleted edition.
- [Each line runs `useFollow`, `useKeptPages` and a responder] → at most 30 lines; `StoryRow` stays memoised on plain values.
- [Removing `AiMark` loses the at-a-glance mark] → Ghislain's decision; the media list says it per article.

## Migration Plan

1. Contract, migration, backend: the server answers `id` and `story_states`, accepts the marks and the setting; an app of the former version ignores the new members (the copy stores the body as answered; that openapi-fetch 0.17 passes unknown members through is unverified, and harmless either way: the former app reads none of them).
2. The NAS updates itself at night (ADR-0040); the app is installed after. An app newer than its server gets editions without ids: no mark offered, lines still open (edition-gestures).
3. Rollback: the app of the former version still reads editions; the migration is additive (two columns, one table) and, like every migration here, has no `-- +goose Down` section.

## Open Questions

None that changes the specs or the tasks. The spike of task 5.1 may turn into the stop case of D8.
