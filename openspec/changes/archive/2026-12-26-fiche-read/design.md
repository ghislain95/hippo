# Design

## Context

`proposal.md` says what changes and why; the deltas say what is seen.

- **The server** moves `read_status` in one place, `editing.NextReading` (`backend/internal/editing/progress.go:77-100`), whose twin in the app is `nextReading` (`app/src/features/offline/reading.ts`). A position makes a `to_read` item `in_progress`; 0.95 or a forced `read` makes it `read`, where it stays; a forced `to_read` puts everything back to zero. `in_progress` cannot be forced (`progress.go:53`).
- **Who reads `read_status`**: on the server, only the filter of `GET /api/items` (`store/reading.go:216-218`); every other use copies the column. No export, figure, widget, notification nor prompt does. In the app: `ItemRow`, `itemText`, `SmallCard`, `ItemCard`, `ResumeCard`, `sceneText`, `ficheActions`, `itemActions`, `FicheScreen`, `useReadingPosition`, and three queries of `queries.ts`.
- **What a row of the copy says** already has the pending writes applied (`apply.ts:174-198`, `overlay.ts:74-87`): status, position and date of the last reading.

**Touched**: `app/src/features/offline/` (`reading.ts`, `queries.ts`, `queue/WriteQueue.ts`, `itemWrites.ts`, `replay.ts`), `features/library/` (`itemText.ts`, `ItemRow.tsx`), `features/today/` (`ResumeBlock.tsx`, new, `ResumeCard`, `TodayScreen`, `SmallCard`, `ItemCard`, `itemActions`, `useItemActions`, `scene/sceneText`), `features/fiche/` (`menu.ts`, `texts.ts`, `FicheScreen`, `useReadingPosition`); the comment of `ui/useStillWhileOpening.ts`. `DiveCard`, `filters.ts`, `scope.ts`, `FilterSheet` and `Shortcuts` do not change: they already go through `itemText` and `queries.ts`.

**No change** to `api/openapi.yaml` (`updateReadingProgress`, `ReadStatus` and `ForcedReadStatus` are used as they are, and their descriptions stay true), the Go code, the schema of the copy or of the queue, a prompt or a fiche schema. **No migration**, no dependency, nothing to generate, no native build.

**What must hold**: no query is added on the server, so `user_id` (RG-90) is on no path touched. Nothing here goes to the AI: neither RG-12 nor the budget (RG-81) is on a path touched; a test reads what is sent for a private item taken out of « Reprendre ». Nothing logs.

Conventions followed: conventions-app, « Copie locale », « Écritures d'un élément », « Interface » (movement, cards that swipe, zoom); testing, « Un écran entier ».

Versions: expo-router 58.1.2, React Native 0.88.2, Reanimated 4.7.1, expo-symbols 58.0.5.

## Goals / Non-Goals

**Goals:** one meaning of « read » and one of « a place is kept », each written once; nothing lost by a gesture; no data rewritten.

**Non-Goals:** those of the proposal.

## Decisions

### D1 — The server's three states stay; the app says two, and a place

| State in the database | Position | The user reads | « Reprendre », « En cours » |
| --- | --- | --- | --- |
| `to_read` | 0 | À lire | no |
| `in_progress` | under 0.005 | Lu | no |
| `in_progress` | 0.005 or more | Lu, laissé à N % | yes |
| `read` | any | Lu | no |

*Rejected*:

- *Write `read` with the position when a fiche is left, and call « a place » a position between 1 and 95 %*. Everything would be `read` on the server, but three rows become the same: a fiche left at 40 %, one marked « Lu » by hand at 40 %, one finished then opened again at 40 %. The last two would come back in « Reprendre », against RG-75 (« une fiche « Lu » le reste »). « Ne plus reprendre » would have to write a false position, 1 or 0. The rows `in_progress` of today would need a migration, or both meanings to be read for ever.
- *A fourth state, or a column « place dropped »*: a migration, a contract change and a queue version for what `in_progress` already says.

**The cost, accepted**: `GET /api/items?read_status=read` leaves out an item opened and left. Nobody but the app asks, and the app filters its copy. The glossary says how to read the column: read is « not `to_read` ».

### D2 — Two helpers and one threshold, in `features/offline/reading.ts`

```ts
/** What is shown as 1 % or more: under it, a fiche was left at its very top. */
export const PLACE_THRESHOLD = 0.005;
export function isRead(item: Pick<ItemSummary, 'read_status'>): boolean;      // not `to_read`
export function placeKept(item: Pick<ItemSummary, 'read_status' | 'read_progress'>): boolean;
```

`Math.round(p * 100) >= 1` is written twice today (`useReadingPosition.ts:213`, `FicheScreen.tsx:435`) and SQL would make a third. `p >= 0.005` says the same (checked on two million values and on the double just below 0.005), in TypeScript and in SQL alike; the constant is what the query is given. The two places take it. `isRead` MUST NOT replace `read_status === 'read'` in three places, each with a comment: « Lu ✓ » under the text (`FicheScreen.tsx:532`), the end of the recording (`useReadingPosition`), and `hasPlaceRead`, which decides whether a fiche arrives (an item opened and left at its top still arrives after a restart).

### D3 — The copy answers with the same two meanings

`selectionOf` (`queries.ts:140-143`): `readStatus: 'read'` gives `items.read_status <> 'to_read'`; `'in_progress'` gives `items.read_status = 'in_progress' AND json_extract(items.summary, '$.read_progress') >= ?`; `'to_read'` as it is. `itemToResume` (`:262-286`) takes the second. One fragment, `PLACE_KEPT`, for both. `summary` already holds the position with the pending writes, and `json_extract` on it is what `itemToResume` does for its date. No column, no version of the copy.

The list and its number come from the same `selectionOf`, so « En cours » counts what it lists. « Lu » and « En cours » overlap: the sheet offers one choice at a time and nothing adds the three numbers up, so nothing else moves. The names of the filters and of the scopes stay: `in_progress` is still what « En cours » asks.

*Rejected*: a column `place_kept` in the copy: a new version of its schema, so a full sync for every iPhone.

### D4 — What is written, and what VoiceOver says

| Where | Now | After |
| --- | --- | --- |
| Row (`ItemRow`) | « 45 % » | « 45 % » then the check, title muted |
| Small card (`SmallCard`) | « 45 % » after the type | the same, with « Lu » and its check, title muted |
| Label of both (`labelOf`) | « en cours, 45 % » | « lu, laissé à 45 % » |
| « Plonger » (`readingText`) | « En cours, 45 % » | « Lu, laissé à 45 % » |
| « Reprendre la lecture », drawn | bar and « 45 % » | the same |
| « Reprendre la lecture », label | « …, en cours, 45 % » | « …, laissé à 45 % » |
| The scene | « Tu en étais à 42 % de… » | the same; its button is read « Reprendre, <title>, laissé à 42 % » |
| Opened, left at its top | « 0 % » | the check alone; no card, no sentence |

« Tu as commencé « … ». » of the scene goes with its test: it was for a share that rounds to 0 %, which is no longer to resume. The card « Reprendre » and the scene do not add « lu »: they show no check, and their words already say it.

*As implemented (task 2.1)*: « laissé à N % » is written once, by `placeText` in `itemText.ts`, which `readingText`, `ResumeCard` and `sceneText` use.

### D5 — The place is known before the fiche is closed

Today « Reprendre la lecture » shows a fiche as soon as it is opened, at 0 %, under the fiche that covers the page. From now on it appears at 1 % only, and the timer that records a position does not tell the screens (`notify: false`): the large card would come in after the fiche is closed, and push the page (`card-opening`, « closing the fiche moves nothing on the page »). The menu of the fiche itself would not offer « Ne plus reprendre » before 5 seconds and a sync.

So `onScroll` (`useReadingPosition.ts:353-370`) records at once and tells the screens, as it does at 95 %, when a fiche whose end was not reached passes `PLACE_THRESHOLD` upwards. It happens once in a first reading: one more `PUT`, and one more reading of the copy. The sections of the fiche are not drawn again (`redraws.test.tsx` runs from 0 to prove it), and whether it arrives was decided at its opening (`FicheScreen.tsx:161-166`).

*Rejected*: the same downwards. A fiche opened again at 45 % and scrolled by hand from its top passes under 1 % then over it: its card would leave « Reprendre » and come back as another view, and the fiche would no longer close into it. A fiche left back at its very top loses its place when it is left, as its position was already lost today.

*As implemented (task 3.1)*: leaving records a position back under `PLACE_THRESHOLD` whatever the move. A move under 1 % is not recorded otherwise (`MIN_MOVE`), and the place is now kept from the first lines: a fiche scrolled to 0.7 %, taken back to its top and left would have stayed in « Reprendre » at 1 %. The five seconds timer never takes a place away either: someone who reads the first screen again before going on keeps the card the fiche was opened from. The timer and the background also record without telling the screens, and without network the row, the card and the offer kept the place of before (a fiche read to 45 %, still for 5 seconds, then left, said « laissé à 1 % »): leaving tells them (`ItemWrites.tellScreens`), once that write is in the copy. It never records the position again: the item may have been read further, or put back to read, on the other iPhone since.

*Seen on the simulator (26 December 2026)*: a fiche left at 85 %, opened and pulled down from its top without closing, lost its place and its offer. The finger started the reading by its touch alone, and the offset above the top was measured as 0. A finger now only holds the fiche (`held`): the reading starts, and the offer goes, at the first offset below the top. Once scrolled, a fiche taken back to its top and left still loses its place.

### D6 — « Annuler » gives a place back

Taking a place out is `{"read_status":"read"}`, or `{"read_status":"to_read"}` for « Marquer comme non lu ». Neither can be undone by a forced status: `useItemActions` would undo the first by « Non lu » and lose the place, the second by « Lu » and lose it too. The only way back to `in_progress` is the one the server already knows, « Non lu » then a position, sent in that order (`offline-writes`, « A position after Non lu is sent after it »).

```ts
// itemWrites.ts
/** Where a fiche was left, on the analysis it was measured on. */
export type KeptPlace = { progress: number; analyzedAt: string };
placeOf(itemId: string): Promise<KeptPlace | null>;                  // from the copy, before the gesture
restorePlace(itemId: string, place: KeptPlace): Promise<void>;
// WriteQueue.ts: in one transaction, the rows `unread` and `reading` of the item replaced by
// `unread {"read_status":"to_read"}`, then `reading {"read_progress":p}` with its `analyzedAt`
restorePlace(itemId: string, place: KeptPlace, writtenMs: number): Promise<void>;
```

- **`analyzedAt`** is in the copy's `items.item`, not in the summary a card has: `placeOf` reads it with the position in one query (`analysisDateOf`, `replay.ts:420-429`, shared). It is read **when the gesture is made**, not when it is undone: a reanalysis in between would date an old position on a new fiche (RG-62). When the copy already has the new analysis, « Annuler » gives no place back and the item stays read: a new fiche does not change the reading status (RG-62). When the copy learns of it between « Annuler » and the replay, the replay drops the position as it does any position of another analysis, and the item is « À lire »: seen again, never lost in silence. When it does not know of it yet at the replay, the position leaves as any position does: the contract carries no analysis date, and the server cannot refuse it.
- **No flicker**: both rows are written, then the row of the copy is recomputed once, then the screens are told (`sync.ts:361-373`). « À lire » never shows the item.
- **A replay cut between the two**: the server holds `to_read`, the position waits in the queue. This iPhone keeps showing the place, since accepted and pending rows are applied alike; another iPhone shows the item in « À lire » until the replay ends. If the position is never sent (the queue emptied by another token, or another analysis), the item is « À lire »: seen again, never lost in silence.
- **Without network**, the row « Lu » not sent yet is replaced: nothing making the item read leaves the iPhone.
- **The date**: « Non lu » clears `read_progress_at` and the position sets it to now. The fiche given back is therefore the first in « Reprendre ». Accepted.
- An item in progress without an analysis date has no place to give back: the message is then without « Annuler » (`Toast.undo` is optional). No path of the app makes one (RG-76).

*Rejected*: keeping the row « Lu » from leaving for as long as « Annuler » shows: the queue would wait for a message of the interface, and an app killed meanwhile would lose the gesture. Two calls from the screen, `forceReadStatus` then `recordPosition`: two transactions, « À lire » shows the item between them.

*As implemented (task 5.1)*: `KeptPlace` is in `reading.ts`, next to `placeKept`: `WriteQueue.ts` takes it too, and `itemWrites.ts` already leads to that file. The query behind `placeOf` is `keptPlace`, in `queries.ts`, next to `analysisDateOf`, which `replay.ts` now takes from there: both read the analysis date by the same fragment, and the place by `PLACE_KEPT`.

### D7 — « Ne plus reprendre » is one more action of the same list

`ficheActions` gets a key, `stopResuming`, right after `read` and before « Corriger… », only while `placeKept`; its input takes `read_progress` too. `read` becomes « Marquer comme non lu » as soon as `isRead`. Everything else reads that list.

- **`itemActions`**: `stopResuming` has the word and the title « Ne plus reprendre », the colour `accent` of the actions of reading, the icon `clock.badge.xmark` (« Reprendre la lecture » has `clock`; `sf-symbols-typescript`, `dist/index.d.ts`), `leaves: true`, and `gesture: null`: no side of the setting RG-137 does it. `unread` leaves when a place was kept: the card goes from « Reprendre ».
- **`useItemActions`**: `stopResuming` and `unread` read `placeOf` first, then write; their « Annuler » is `restorePlace` when there was a place. A second gesture made before Aujourd'hui is read again (VoiceOver activates it twice) finds no place in the copy: the card remembers the one its last gesture took, or the second message, without « Annuler », would take the place of the first. `itemDoneTexts.stopped`: « Plus à reprendre. ». For a card of « À lire », nothing changes.
- **`FicheScreen`**: the handler forces `read`; no message, as for its neighbours, the fiche showing « Lu ✓ ». The position is still recorded while it stays open: the item stays read (RG-75). The offer « Reprendre à N % » also needs the place to be kept now, not at the opening only.

« Marquer comme lu » is then offered for an item to read only: without fiche, or put back to read since it was opened. For a fiche left in the middle, « Ne plus reprendre » does what it did.

*Rejected*: « Ne plus reprendre » in the menu of « Reprendre » only: the fiche opened from the library would have no way to say it, and RG-137 gives every action to the fiche too.

*As implemented (tasks 4.4, 6.1)*: two more tests than task 4.4 names chose « Marquer comme lu » on a fiche already opened: `jumps.test.tsx` now takes « Ne plus reprendre », which writes the same, and `covers.test.tsx` goes straight to « Marquer comme non lu ». The menu of a card, « Ouvrir » then the actions, is built once, by `cardMenu` (`itemActions.ts`), for `ItemCard` and `ResumeCard`.

### D8 — The card « Reprendre la lecture » swipes, and keeps the rest

```
ResumeBlock (always there)     ThreadGap, Reveal « today-resume », the focus of VoiceOver
  ResumeCard  key = the item
    Landing                    settles; its outline over the card
      SwipeRow  key = round    shape « card », both sides { stopResuming }
        ContextMenu  opens     « Ouvrir », then the actions
          Pressable            givesWay={false}, one plain style
```

- **The order** is that of `ItemCard` with `Landing` around it. `Landing` hears the zoom of the link under it through its context (`useZoom`), and `ContextMenu` with `opens` goes through `useZoom` as `ZoomLink` does. A menu, a zoom and a swipe on one card were tried on `ItemCard` (`cards-that-open`, Q1); on a card of that height, and inside `Landing`, never: to be seen on the simulator.
- **The shadow** goes from the `Pressable` (`raised`) to `SwipeRow`, which clips and carries it, lower while the card is pressed. `givesWay={false}`: what gives way is the `SwipeRow`. The style is one plain object, as `ContextMenu` asks.
- **Both sides** hold the same action, never the setting: `ResumeCard` does not read it.
- **The ref** of the `Pressable` is given both to `Landing` (`card`, an object) and to the focus (a function): one callback sets the two.
- **The focus**: `useLineFocus` with the identifier of the item as its only line, in `ResumeBlock`, which stays mounted while its card goes. A card that took the place gets the focus; without any, nothing is moved, as when « À lire » empties (RG-137). `TodayScreen` gives it `today.value?.resume ?? null`; it draws nothing for null, neither thread nor room.
- **One button**: no `CardButtons` under it, and the menu gives everything to VoiceOver (`menuAccessibility`, without « Ouvrir »).

*As implemented (task 6.6)*: the two scenarios of « Swipes are offered on « À lire » and « Reprendre la lecture » only » are in `forgotten.test.tsx`, under that title: `gestures.test.tsx` keeps « À lire » alone. `testing/readingServer.ts` is a server that applies the reading writes as the contract says, for the tests of the fiche, of the replay and of both cards.

*Rejected*: `ItemCard` made to draw « Reprendre » too: its setting, its buttons and its block are what « Reprendre » does not have. The setting of RG-137 for « Reprendre »: Ghislain asked for one swipe that takes it out; « Épingler » on a side would leave the card there.

### D9 — What does not change, looked at

- **« Lu ✓ » and the percentage in the fiche** follow the reading, not the item: the end was reached, or not yet.
- **`useStillWhileOpening`**: the item leaves « À lire » as its fiche opens, as today; the page still has to wait. Its comment says « En cours »: it will say « read ».
- **« Remonté à la surface »** draws among items `to_read`: opened, one leaves the draw, as today.
- **« Rien à lire »** may now be shown while fiches were left at their very top: there is nothing to go back to.
- **The review**: a fiche opened from a card goes through the same `FicheScreen`: it is read once opened.
- **An iPhone not updated** says « En cours » for the same rows, and its « Marquer comme lu » is our « Ne plus reprendre ». Nothing it writes means something else.
- **`offline-writes`, `reading-progress`**: every sentence stays true. In the specs that are not touched (`fiche-contents`, `step-by-step`, `today-thread`, `ink-relief`, `floating-bars`), « in progress » and « En cours » name an item opened whose end was not reached: `item-fiche` now says it once for all.

## What jest proves, what only the simulator shows

Jest proves every scenario. To look at in one pass, iPhone 18 Pro:

1. « Reprendre » swiped to each side, slowly, called off, then for good: corners, shadow, word whole (« Ne plus reprendre » under the card too, at the largest accessibility sizes).
2. The long press on it: the preview of the menu, then « Annuler » after « Ne plus reprendre ».
3. The fiche opened from it and closed by the button, the edge, a pull: it goes back into the card, which settles, outline whole.
4. A first reading from « À lire », scrolled, closed: the page does not move.
5. The rows and the cards of « Plonger » at 320 points and at 1.353 times the text size: « Lu, laissé à 45 % » whole, the category cut first.

## Risks / Trade-offs

- **A fiche opened by mistake is read** → accepted by Ghislain. « Marquer comme non lu » is in its menu as soon as it is open.
- **Fiches left « En cours » for weeks come up one after the other** once the first is removed → RG-101 as it is; « En cours » lists them. If it annoys, a limit of age is a decision of Ghislain, not of this change.
- **Something later reads `read_status = 'read'` on the server** and forgets the fiches left → the glossary says how to read the column.
- **A fiche opened from « Reprendre », taken back to its very top and left**: its card leaves the block as the fiche closes, which then goes to the middle of the screen, as after a short fiche finished today → rare, seen on the simulator.
- **`card-opening` is changed by `news-cards` too**: a MODIFIED requirement replaces the whole block. The second of the two changes archived restates « A screen goes back into its own card or into none » from the spec as it then is.
- **`living-library` works in `features/library/`**: here, four lines of `itemText.ts` and two of `ItemRow.tsx`, in one commit.

## Migration

None. The rows `in_progress` of today are read as they are, on the server and in the copy. Going back to the version before says « En cours » again, without a loss.

## Vocabulary

Terms to add or change in `docs/glossary.md` (skill `domain-modeling`), in French:

| Terme | Code | Définition proposée |
| --- | --- | --- |
| **Statut de lecture** *(complété)* | `read_status` : `to_read`, `in_progress`, `read` ; `isRead` | Pour l'utilisateur, deux états : « À lire », jamais ouverte, et « Lu », ouverte ou marquée lue. En base, trois : `to_read` ; `in_progress`, ouverte, fin pas atteinte ; `read`, lue jusqu'au bout, marquée lue ou retirée de « Reprendre la lecture ». Lire « lu » dans la base, c'est donc « pas `to_read` », jamais « `read` ». |
| **Place gardée** *(nouveau)* | `placeKept`, `KeptPlace` | L'endroit où une fiche lue a été laissée avant sa fin, à partir de 1 % (RG-75). Une fiche dont la place est gardée est « **En cours** » : elle est dans « Reprendre la lecture » et dans l'accès « En cours », et propose « Reprendre à N % ». À ne pas confondre avec la **position de lecture**, que garde aussi une fiche finie. |
| **Ne plus reprendre** *(nouveau)* | `stopResuming` | Le geste qui oublie la **place gardée** d'une fiche, qui reste lue : glissé de la carte « Reprendre la lecture », son appui long, VoiceOver, menu de la fiche (RG-101). |
| **Reprendre la lecture** *(changé)* | `ResumeBlock`, `ResumeCard`, `itemToResume` | Le bloc d'Aujourd'hui qui montre, parmi les fiches dont la **place** est **gardée**, celle lue en dernier (RG-101). |

« Accès » and « Liste » do not change.

## Proposed wording of the rules (French, for `docs/metier.md`)

Written by `doc-keeper` with the group that makes each true (`tasks.md`).

**RG-75** — Ouvrir une fiche « À lire » la passe « Lu », tout de suite, sans délai ni défilement minimal, et quelle que soit la façon de la quitter. Tant que sa fin n'est pas atteinte (95 % du défilement), Hippo garde la place où elle a été laissée, à partir de 1 % : la fiche, lue, est alors aussi « En cours ». Atteindre la fin, forcer « Lu » ou « Ne plus reprendre » (RG-101) oublie cette place, même si la position redescend ensuite. L'utilisateur peut forcer « Lu » ou « Non lu » d'un geste. Toute position enregistrée passe une fiche « À lire » à « Lu » ; une position de 95 % ou plus est la fin de la fiche. La date de lecture est celle où la fin a été atteinte ou « Lu » forcé ; forcer « Lu » de nouveau garde la première. Forcer « Non lu » remet la position à zéro et efface la date de lecture. Un statut forcé l'emporte sur la position envoyée avec lui. *(Précisée le 2 décembre 2026 avec Ghislain : seuils, statuts forcés, position.)* *(Précisée le 26 décembre 2026 avec Ghislain : une fiche ouverte est lue, et sa place est gardée.)*

**RG-76** — La position de lecture est enregistrée à la fermeture de la fiche et toutes les quelques secondes pendant la lecture. Rouvrir une fiche dont la place est gardée propose de reprendre à cette position. Seule une fiche s'enregistre : un élément sans fiche ne change de statut de lecture que par le geste « marquer lu » ou « marquer non lu ». Forcer « Non lu » pendant la lecture arrête l'enregistrement de la position jusqu'à la prochaine ouverture de la fiche. Une fiche dont la fin est visible sans défiler est finie quand on la quitte : elle n'a pas de place à garder. *(Précisée le 7 décembre 2026 avec Ghislain : élément sans fiche, « Non lu » pendant la lecture, fiche courte.)* *(Précisée le 26 décembre 2026 avec Ghislain : la place gardée.)*

**RG-101** — **Reprendre la lecture.** Aujourd'hui montre, parmi les fiches dont la place est gardée (RG-75), celle dont la date de dernière lecture est la plus récente. Glisser sa carte, d'un côté ou de l'autre, l'en retire : « Ne plus reprendre » oublie sa place, la fiche reste lue, et celle laissée avant elle la remplace. L'appui long sur la carte et le menu de la fiche le font aussi : aucune action n'est réservée au geste. Cela marche sans réseau (RG-102) et, depuis Aujourd'hui, se dit avec « Annuler », qui rend la place. Sans fiche à reprendre, le bloc ne s'affiche pas (RG-100). *(Ajoutée le 3 décembre 2026 avec Ghislain.)* *(Précisée le 26 décembre 2026 avec Ghislain : la place gardée, et le glissé qui l'enlève.)*

**RG-131** — after « Le nombre d'un accès est celui des éléments que sa liste montre, privés compris. »: « En cours » montre les fiches lues dont la place est gardée (RG-75) ; le filtre « Lu » de RG-96 les montre aussi. — and at the end: *(Précisée le 26 décembre 2026 avec Ghislain : ce que montrent « En cours » et « Lu ».)*

**« Statut de lecture »**, the diagram:

```mermaid
stateDiagram-v2
    [*] --> to_read : création
    to_read --> in_progress : ouverture de la fiche (position enregistrée)
    in_progress --> read : fin de la fiche atteinte, « ne plus reprendre », ou geste « marquer lu »
    to_read --> read : fin de la fiche atteinte, ou geste « marquer lu »
    read --> read : position enregistrée, ou geste « marquer lu » (date de première lecture gardée)
    read --> to_read : geste « marquer non lu » (position remise à zéro)
    in_progress --> to_read : geste « marquer non lu » (position remise à zéro)
```

under it: « Pour l'utilisateur, `in_progress` et `read` sont « Lu ». `in_progress` dit en plus que la fin n'a pas été atteinte : à partir de 1 %, la place est gardée, et la fiche est « En cours » (RG-75, RG-101). « Annuler » après « ne plus reprendre » passe par `to_read` puis enregistre la position : la fiche redevient `in_progress`. »

RG-62, RG-96, RG-100, RG-137 and RG-151 keep their words.
