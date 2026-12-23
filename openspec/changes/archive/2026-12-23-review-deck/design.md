# Design

## Base and numbers

Written on `feat/item-covers`, implemented **on top of `secondary-categories`**, merged into the branch and archived on 23 December 2026. What is taken from its result, read in its code:

- the text of the requirement « The items are listed latest analysis first… » (« Aussi dans … », RG-50), modified here from that text; its requirement on the context menu of the review is left as it is;
- `ReviewEntry.otherCategories`, the parents of a category with their `id`, the sheet « Corriger » whose category step is the tree of « Ranger » (`CorrectSheet`, `FilingTree`, `useItemFiling`, `correctionHref`);
- in the fiche, touching the category opens « Ranger ». Nothing changes there: the bar of D7 is added, the header is not touched.

Compared again on 23 December 2026 with `openspec/specs`, `secondary-categories` archived: the modified requirements of `review-screen` and `item-covers` start from the current texts, `item-fiche` is only added to, and `openspec validate review-deck --strict` passes.

Numbers: **RG-148** (free on every branch on 22 December 2026; RG-138 and RG-139 are not taken again), story **E10-07**. No ADR: nothing here is hard to undo, ADR-0051 already accepts the gesture library. RG-148 is checked again against `main` just before the merge.

## Context

- `ReviewScreen` is a `FlatList`: proposals, items, « Terminer la revue ». `useReview` reads `GET /api/review` once per opening; `useReviewEntries` gives the names of the copy with its pending writes; `treated` keeps what was done on proposals until the screen is left.
- The review is recorded by one date (`reviewed_until`, RG-71). Neither the server nor the copy knows which item was looked at.
- No code used a gesture of Gesture Handler before this change, nor `Link.AppleZoom`.
- The mockup approved by Ghislain shows 4 cards out of 22 items, then « 18 éléments sans rien à signaler ». See D2 for why every item has a card.

## Goals / Non-Goals

Goals: go through the review with one thumb, know what each item says without opening it, open the whole fiche and come back to the same place, lose nothing of today's screen. Non-goals: in proposal.md.

## Folders touched

`app/` only. `features/review` (most of it), `features/fiche` (`FicheScreen`, `useReadingPosition`, `templates/outline`), `features/covers` (one place more), `features/offline` (one table of the copy, two columns read), `ui/motion` (root of the gestures, the pan of a card), `ui/ZoomLink`, `testing/`, the routes `(tabs)/(today)/review`, `(tabs)/(today,library)/item/[id]`, the root layout. No Go package, **no OpenAPI operation nor schema changed, no migration of the server's database, no prompt nor fiche schema**; the copy goes to version 12 (D4). RG-90, RG-12 and RG-81 are not on any path touched: no request is added.

## Decisions

### D1. One screen, two views of the same review

`review` stays one route. `ReviewScreen` keeps the read, the states, « Terminer » and `treated`; it shows either `ReviewDeck` (default) or `ReviewList` (today's `FlatList`, moved as it is). The choice is a local state, never kept. The cards passed (D3) are held by the screen, so the list and the cards share everything.

The list stays because a review can hold 60 items, or the whole library the first time: seeing all at once, finding one item, treating the proposals in a row are not jobs for cards. Alternative left out: a second route for the list, which would read the review twice or need a shared store.

### D2. The deck: proposals, then every item, what asks for a look first

`deckOf(review)` is a pure function, computed once per read, so a correction never moves a card. Order: categories, types, flagged items, other items; the answered order inside each group. Flagged = one of: no category while analysed, category or type proposed, `content_ok === false`, `failed` or pending (`standingOf`). It uses the answer alone: the review answers every proposal (RG-73), so an item is in a proposed category or type when that one is among them. The badge on the card comes from the copy, as in the list.

Every item has a card, not only the flagged ones as in the mockup: an item filed in the wrong place carries no signal, and RG-70 says the review presents the items analysed. The flagged ones first gives the benefit of the mockup: after them, « Terminer » completes the rest at once (RG-71).

### D3. « Bien rangé » passes a card, and nothing is stored on the server

RG-71 already says that everything is right unless corrected, and one date records the review. « Bien rangé » therefore means « seen, next »: no write, no queue. A state per item on the server would need a table, a migration, a member in the contract and in the sync, for no rule that reads it.

One list is the state: `passed`, what is kept of each card passed (D4), in order. `front = passed.length` is the card shown, « Précédente » drops the last one, the last page is `front === cards.length`. No second source of truth.

### D4. A review left halfway: one table of the copy

The cards passed are kept in the local copy (`hippo-cache.db`), version 12, a table of its own with one row a card:

```sql
CREATE TABLE passed_cards (
  position INTEGER PRIMARY KEY, -- the order they were passed in
  key TEXT NOT NULL UNIQUE,     -- "category:7", "type:video_guide", "item:01J…"
  analyzed_ms INTEGER,          -- the analysis the card of an item showed; null for a proposal
  last_review_at TEXT           -- the last review completed then, as answered; null before the first
) STRICT;
```

`features/offline/passedCards.ts` holds its four statements, `usePassedCards` gives them to the review; what decides is pure, in `features/review/passedCards.ts`.

**Why the copy.** It is in `Library/Caches`: out of the backups of iCloud and of the computer (RG-92), where the identifiers of items have no business. It is bound to its server and token: a first review has no date on any server, and « category:7 » exists on all of them, so a card passed for one server would count as passed for another. It is also the only file the app writes row by row, through one writer. Its price: iOS may erase it, and a review then starts again at its first card, nothing else being lost.

- **Not in `tablesOf`**: a full sync that replaces the library leaves it, as the follows and the settings of the swipes. `openCopy` empties it with the rest for another fingerprint.
- **Tied to the last review completed**: `last_review_at` is the one of the review read, compared as an opaque string. Not `reviewed_until`: it moves with each analysis, and one link analysed at once would bring back every card already passed.

**The analysis date of an item.** `ItemSummary`, what `getReview` answers, has no `analyzed_at` (`api/openapi.yaml`); its `updated_at` moves with a correction or a reading position too, so it cannot serve. The copy has it, one column away: `reviewEntries` also reads `analyzed_ms` and `updated_ms`, both always the server's (`offline/apply.ts`, `writeItemRow`). No change of contract.

The copy may be behind the answer, for a few moments after an analysis. It is seen per item: an analysis writes `updated_at` with `analyzed_at` (`backend/internal/store/results.go:516`), so a copy whose `updated_ms` is before the `updated_at` answered does not have it yet. Such an item is **a card to see**, never supposed passed: at worst, a card just corrected or read, whose sync has not ended, is shown a second time. Waiting for the sync was left out: it delays every opening for a rare case.

- **Written** a row at a time: one more at each pass, one less at each « Précédente ». A card passed again replaces its row and goes last. The screen never waits for it: with a busy copy, the next card is there at once and the write follows; with a copy that cannot write, the card is passed on the screen alone. Nothing is said, nothing is logged.
- **The analysis is the one of the moment of the pass**, never read again: an item analysed again while the review is open keeps its place, and comes back at the next opening. An item the copy does not hold is passed without a row, and comes back too.
- **At opening**, once the review is answered: the rows of another `last_review_at`, and those of cards this review no longer has, are deleted; the cards of the others go first, in the order passed; the rest follow in the order of D2, new items and items analysed again among them. This read is a write of the copy, so that it comes after every write asked before, even when the review is left and opened again while the copy is busy.
- **Erased** by « Terminer »: once answered `200`, or at once when there is no date to send. `last_review_at` does not always move then (a review of proposals only), so the comparison is not enough.
- **A copy unavailable, erased or recreated**: nothing passed, no message.
- **A copy busy for long**: the opening waits two seconds at most (`PASSED_TIMEOUT_MS`, `useReview`), then the review starts at its first card, at worst with cards already seen. Nothing kept is erased, and what the copy says later moves no card.

« Terminer » is not touched: it sends the `reviewed_until` of the review read (RG-71), never something computed from here.

It holds identifiers and dates, no content (ADR-0027). The key of a proposed type is the server's, made from its name: that is one more reason to keep it out of the backups. Alternatives: `analyzed_at` added to `ItemSummary` (a contract change for a date the iPhone already has); the settings file of the iPhone (`hippo-settings.db`, first version of this change: in the backups, tied to no server, one value rewritten whole at each card); memory only (iOS closes an app in the background: the morning's review would start again from its first card).

### D5. The card of an item, and the essential of a fiche

`ReviewCard`: cover (place `review`, 2:1, absent at the accessibility sizes and without a cover), the line of the filing (icon, path, badges, « Contenu partiel », lock), « Aussi dans … », title, site · type, the essential (6 lines, uncapped at the accessibility sizes), tags, « Lire la fiche entière · 5 sections ». The row of the list and the card take their texts from the same functions of `texts.ts`. The fiche is read from the copy by `useFicheEntry(id)`, for the front card and the next one: the opened fiche is then already in the cache of the queries.

`features/fiche/templates/outline.ts`, pure:

```ts
type Outline = { essential: string | null; sections: string[] };
function outlineOf(choice: TemplateChoice): Outline;
```

| Template | Essential |
| --- | --- |
| `tech_article` | `tldr` |
| `tutorial` | `goal` |
| `tip` | `tip` |
| `place` | `what_to_do` |
| `resource` | `what_it_is` |
| `note` | `idea` |
| `generic` | `summary` |
| `recipe` | servings · ingredients · steps, counted |
| fallback, or no fiche | none, and no number |

`sections` are the titles of first level the template really shows for this fiche (an empty list has no title), free sections included, without the one of the essential. The function and the templates could drift apart: one test renders each example of `docs/prompt/schemas/examples/` and compares the titles on the screen with `sections`. E10-05 can use it for the table of contents.

### D6. Touching a card: the whole fiche, by the native zoom

The card is one link to `/item/[id]?from=review`. `ui/ZoomLink.tsx` is the only user of `Link.AppleZoom`: the fiche grows out of the card and goes back into it.

- Exists in the installed version: `expo-router/build/link/zoom/link-apple-zoom.d.ts` (iOS 18 and later; before, an ordinary push), `expo-router/ios/LinkPreview/LinkZoomTransition.swift:361` (`preferredTransition = .zoom`). One child, inside a `Link asChild`: a press on the link only, not `router.navigate`.
- Its documentation ([Zoom transition](https://docs.expo.dev/router/advanced/zoom-transition/), read on 22 December 2026) calls it **alpha**, advises against it **between two screens with a header**, which is our case, and says that opening or closing can wait about a second. `react-native-screens/ios/RNSScreenStackHeaderConfig.mm` already works around a bar left faded after a cancelled zoom.

So the zoom is a finish, never a dependency: no scenario names it, and the ordinary push is one line in `ZoomLink`. **It is kept only if the grouped look on the device finds neither a damaged header nor a wait**; otherwise the push ships.

- The card must still be mounted when the fiche closes, or the zoom has no target: « Bien rangé » pressed in the fiche closes it first, and the card leaves once the review has the focus (D7).
- In jest, the native source draws nothing (`expo-router/build/link/preview/native.js`): `renderApp` mocks `ui/ZoomLink` by a plain link, as it does for `ui/ContextMenu`.

### D7. « Corriger » and « Bien rangé » at the bottom of the fiche

The route reads `from` and gives `FicheScreen` a `bar`, drawn by `features/review/ReviewBar`; `features/fiche` imports nothing from `features/review`. The bar is placed as the one of an event (`edition/StoryPager`): absolute, above the tab bar by the bottom inset, its height left free under the content. That height is added to `insetBottom` of `useReadingPosition`, otherwise 95 % would be reached on lines hidden by the bar (RG-75).

At the accessibility text sizes the bar is not fixed: it ends the content, after the cost, as the buttons of the cards do (D11). Fixed, its two buttons one above the other would hide some 180 points of the fiche. Nothing is then added to `insetBottom`.

« Bien rangé » announces `passed(id)` through a module-level emitter, as `classification/mergeEvents.ts` does for a merge, then goes back. `ReviewScreen` keeps the id and passes the card once the fiche is closed, if it is still the front one: at the `transitionEnd` of the stack, not at the focus, which comes as soon as the fiche starts to close. At the focus, the flight was played under the fiche, and the view the zoom shrinks into was taken away. iOS may never tell the end (reduced motion, closing by a gesture): after 800 ms the card is passed all the same, and a review left meanwhile passes it at its next focus. It does nothing while the fiche is not the screen shown (`useIsShown`): pressed while « Corriger » opens, it would otherwise count as done without closing anything. « Corriger » goes through `position.openSheet()`: opening a sheet is not leaving the fiche, and a short fiche is not read for it (RG-76).

Every sheet of the fiche, and « Corriger » on a card, opens by `router.navigate`, not `push`: two quick presses stacked two sheets.

Opened from the list, the shelves, « À lire » or the search, a fiche has no bar.

### D8. Gestures

One pan of Gesture Handler on the front card, `ui/motion/useCardPan`:

| | |
| --- | --- |
| Starts | 12 points sideways; given up after 12 points up or down, so the scroll keeps its touch; one finger |
| Acts | past a third of the width, or let go at 600 points a second or more after 40 points, the same way as the movement |
| Comes back | let go before; or called back, 200 points a second towards its place being enough, from anywhere; or caught on its way back and moved towards its place |
| Right | an item: « Bien rangé »; a proposal: goes on |
| Left | an item: « Corriger », the card comes back and the sheet opens; a proposal: does not move |
| Resists | on the left past the third, where the card goes nowhere: it follows 35 % of the finger |
| Shows | the word of the side, its opacity following the distance up to 0.9, then whole at the third and on a card that leaves; in the colour of what it does (done: `success`, « Corriger »: `accent`, « Plus tard »: `textMuted`); the haptic tick of `SwipeRow` at each crossing; 4 degrees of rotation at most, around the finger: the card never slides under it |
| After | `settleSpring` to come back, from the speed of the finger; to leave, D9 |

- The decision (`outcomeOf(dx, moved, speed, width, goesLeft)`, `moved` being what the finger did since it took the card, `ui/motion/cardPan`) is pure; the pan only calls it. It knows whether a card goes to the left, not what a card is: the brick knows nothing of the review. A third of the width is the threshold RG-134 already gives a row.
- **Nothing is destructive by a gesture alone**: right shows another card, left opens a sheet that writes only on « OK ». Undo is « Précédente ».
- **The back gesture of iOS**: since iOS 26, a stack goes back from a swipe anywhere on the screen unless told otherwise (`react-native-screens/ios/RNSScreen.mm:471-484`; `fullScreenGestureEnabled` in `expo-router/build/react-navigation/native-stack/types.d.ts:555`). It would take the right swipe of a card: `review` sets `fullScreenGestureEnabled: false`, the swipe from the left edge stays. The pan starts 8 points inside the card (`hitSlop`), itself 16 points from the edge.
- **The card never waits for React**: let go to the right, it leaves on the UI thread at once, and the screen is told next. A gesture passes its own card by its key, never the next one.
- **A press after a pan** does not fire: `cancelsJSResponder` is on by default (`react-native-gesture-handler/apple/RNGestureHandler.mm:121`).
- **The root view**: Gesture Handler 3 throws in development without `GestureHandlerRootView`. As the conventions already say, it goes in the root layout; routes cannot import the library (ESLint), so through `ui/motion/GestureRoot`.
- Equivalents: « Corriger » and « Bien rangé » (or « Plus tard » / « Suivante ») as buttons, and as VoiceOver actions of the card. The card has no long-press menu: its two actions are written under it. The rows of the list keep theirs.

### D9. The movement of a card that leaves

`front` changes when the finger lets go: the new card is there, usable at once. The one that leaves stays drawn for 280 ms above it, without touch, keyed by its card so that it is not mounted again; a second pass removes it at once. Its path is `transform` and `opacity` only: to the tile of its root category (measured by `onLayout`), scaled down, or out by the right. « Précédente » plays the same path backwards. The next card waits behind at 95 %, 12 points lower, and rises to its place with the finger. The curves and durations are those of `movements`; nothing bounces.

What the code of groups 1 to 4 does today, and that this must change (review of 23 December 2026):

- **`ScrollToTop` goes back to the top as soon as `front` changes** (`ReviewDeck`). A card that leaves inside the same scroll view would jump with it: from a card read down to its end, the flight would start from another place than the finger's. The card that leaves needs the offset it had, or to be drawn out of the scroll view.
- **`Card` draws the front card alone**, keyed by its card: at each pass, React unmounts the one that leaves. The card that leaves has to stay mounted, under the same key and the same parent, while it goes.
- **`NextFiche` becomes useless**: it only reads the fiche of the next card ahead of time, and the next card, once drawn behind, reads its own. Remove it with the first group that draws that card.

As coded (`ui/motion/CardDeck`, 23 December 2026):

- **One slot a card**, keyed by it, drawn from the back to the front: the next one, the one in front, the one leaving. A card goes through the three without being mounted again nor moved among the others.
- **The one leaving stays where it is for the eye** when the screen goes back to its top: it is drawn lower by what the screen scrolled since it left (`leftAt`). By a finger, it is read as the finger lets go; by a button, before the effect that scrolls.
- **How it leaves**: by a button, the curve `leave` (280 ms, `[0.4, 0, 0.2, 1]`), which starts slowly enough to be seen going. Thrown out by the right, `throwSpring` at the speed of the finger. Thrown towards a tile, the curve `leave` again, plus the push of the finger apart (`withDecay`, lost as the way is done): the tile may be on the other side, and Reanimated zeroes a spring's velocity that goes against its goal, so the card stopped dead before turning back.
- **It is seen whole up to 85 % of its way**, then fades into its tile.
- **The next card rises with the finger**, from 95 % and 12 points lower to its place at the third, and goes down again if the card comes back. To the right only: on the left, « Corriger » shows no other card. Let go, it finishes its way without waiting for React.
- **The height of a card is recorded in any role but the one leaving**: iOS sends no second `onLayout` for the same frame, so a card that became the front one had none.
- **It is removed by a timer** (280 ms, 160 with reduced motion), not by the end of its movement: whatever stops one, no card stays over the others. The same delay brings back a card sent away that is still the front one, « Précédente » having been pressed before React drew anything.
- **« Précédente »** brings the card back from where it went, with the curve of what comes in (`enter`): it answers a press. Called back while it still leaves, a card turns round from where it is.
- **The one after the next** comes out of nothing while it rises behind: it would otherwise pop under the edge of the others.
- `overflow: 'visible'` is not needed: the scroll view fills the screen, and the card leaves inside it.

Reduced motion: the card follows the finger flat, then fades (`fade`, 160 ms); no flight, no scale of the next one.

### D10. The row of categories (« envoi vers la catégorie »)

`dockOf(cards, front, tree)`, pure: the root categories of the items of the deck, in the order of the library, each with the number of its items among those passed; six at most, and as many as fit in the width. Derived from the current filing, so a correction and « Précédente » are right by construction. An item in À trier, or of a root that has no tile, leaves by the right.

As coded (23 December 2026): `dockOf(cards, front, entries, roots, most)`, and `goalIn` for where a card ends in its tile.

- **With too many roots, those that receive the most cards** have a tile, still in the order of the library: most cards then have somewhere to go.
- **The place of a tile is computed, not measured**: tiles are squares (`sizes.dockTile`, 56 points, following the text size) in the middle of the width, so each card knows where to go before anything is drawn.
- **The row is fixed above the buttons**, outside the scroll view, and the card goes **behind** its edge, as into a drawer, instead of over it: drawn over, it would have to be taken out of the scroll view while a finger holds it. The tile that receives it grows by 12 % and goes back (`ui/motion/Swell`), once, at its largest as the card lands, never with reduced motion.
- **The tile aimed at stands out from the third**, before the finger lets go: on a `surface` plate edged with `accent`, its number in `text`; the icons of the others fade to a half, their numbers stay in `textMuted` at full opacity, which keeps 4.5:1 in both themes. All go back when the card comes back or is gone.
- **On the last page** the row stays, with every card counted. It slides down (`ui/motion/Slide`, `translateY`, the pace of `leave`) to where the buttons were, and the last card aims at that place.
- **« Envoi au serveur… » takes the place of the line of the count** instead of adding one: a line more pushed the card under the finger and could take the row away.
- Whether the row is there never depends on its own height (`useDock`): it cannot come and go.

It is a picture: hidden from VoiceOver, not touchable, absent at the accessibility sizes and when the card would keep less than 320 points. It is the last group of tasks: **if it does not convince on the device, it is removed alone** (cards then leave by the right), with its requirement.

### D11. Layout and large texts

From top to bottom: the subtitle; « Précédente » · place · « Tout voir »; the card; the row; the two buttons, fixed above the tab bar. The card fills the height left and grows with its text; the screen scrolls, the card never does inside. The title of the bar is the small one on the cards: a large title would take 52 points from the card and move with the scroll.

« Terminer la revue » is in the last page, not in the fixed buttons: a finger that goes on pressing « Bien rangé » must not complete the review. That page says no place.

At the accessibility sizes (`useAccessibilityTextSize`), no image, no row, no line limit, and the buttons follow the card in the scroll, as the bar of D7 ends the fiche: fixed, they could cover half the screen.

### D12. How many cards are drawn

The front card, the next one, the one that leaves: three at most, whatever the number. The list is mounted only when shown, as a `FlatList` as today. `deckOf` runs once per read; a thousand entries come from the query the screen already makes.

### D13. Offline

Unchanged at opening: « Pas de réseau » and « Réessayer ». Once read, everything of the deck comes from the answer kept in memory and from the copy: passing, reading, correcting work (RG-102); proposals and « Terminer » say « Pas de réseau ».

## Inventory of today's screen

Section 18 of the inventory made with Ghislain, line by line.

| Today | After | |
| --- | --- | --- |
| « 6 éléments rangés depuis ta revue de vendredi, 08:12 », « Ta première revue : … » | above the cards and above the list | kept |
| « Propositions » first, categories then types | the first cards; the section, in the list | kept |
| A proposal: nature, name, « Sous X · N éléments », reason in quotes | card and list | kept |
| « N éléments · fiche générique » | « N éléments » | kept, corrected |
| « Rangés cette nuit »: path, title, site · type, tags, lock | card (with cover, essential, sections) and list | kept |
| « Proposée » / « Proposé », « En attente », « Échec », « À trier » | card and list; these items come first in the cards | kept |
| « Tout est juste par défaut : corrige seulement ce qui est faux. » | last page, and below the list | kept |
| « Rien de neuf », « Aucun élément rangé depuis ta dernière revue. » / « pour l'instant » | same; last page and list when there are only proposals | kept |
| « Chargement de la revue… », « Pas de réseau », « Accès refusé », « Revue indisponible » and its code, « Réessayer » | same | kept |
| « Accepter », one gesture, no confirmation | card and list | kept |
| « Renommer », native prompt, name unchanged = accept | card and list | kept |
| « Fusionner », the sheet of the library | card and list | kept |
| A treated proposal stays in place, green, before → after | card (« Suivante » to go on) and list | kept |
| Touching an item opens it in the tab, back finds the review as it was | card: same card; list: same scroll | kept |
| Long press on an item: « Ouvrir », « Corriger… » | list: same; card: touch and « Corriger » | moved on the cards |
| « Terminer » in the bar | same, on the cards and the list | kept |
| « Terminer la revue » at the bottom, no confirmation, back to Aujourd'hui | last page, and below the list | moved on the cards, kept in the list |
| No answer to « Terminer »: « Réessayer la renvoie sans risque. » | same | kept |
| RG-71: the date answered by the server; an item analysed meanwhile comes back | same | kept |
| RG-73: an untreated proposal comes back | same, and the last page says how many | kept |
| RG-70: read once per opening | same, cards and list share it | kept |
| RG-97: the review needs the network, correcting does not | same | kept |
| VoiceOver announces the treatment of a proposal | same | kept |
| « Facile à perdre » n° 9: nothing cut at the accessibility sizes | D11 | kept |
| « Facile à perdre » n° 10 and 11: the reading position is the one of the fiche alone, a sheet is not leaving | D7 | kept |
| « Facile à perdre » n° 20: the treated proposal stays green | D3, no card passes by itself | kept |

## Tests

The scenarios of `review-screen` that this change does not modify and that name a section (« Propositions », « Rangés cette nuit », the two « Terminer », the context menu) run in the list; those about one proposal run on its card.

In jest: everything the deltas say. The pan is driven with `createGestureController` (`react-native-gesture-handler/jest-utils`): tried on 22 December 2026 in a throwaway project on the installed versions, with `usePanGesture`, `GestureDetector` and the mocks of Reanimated and Worklets (begin, activate, update, end; the callback received the distance and the speed). The setup of Gesture Handler (`jestSetup`) is to be added to `jest.config.js` if it is not there. `outcomeOf`, `deckOf`, `passedCards`, `outlineOf`, `dockOf`, `goalIn` have table tests.

As coded: the setup of Gesture Handler was already loaded for every test (`src/testing/motionMocks.ts`). The movement is proven on the brick with the real engine of Reanimated (`ui/motion/CardDeck.test.tsx`), frame by frame; a screen test only sees which card is shown, since `renderApp` puts the mock back. `src/testing/pan.ts` drives the pan. jest does not play the native thresholds (12 points, the left edge, the vertical scroll): they are options handed to the library, seen on the device only.

### À vérifier sur l'appareil

One grouped look, with the rest of the redesign:

1. The zoom: opening, closing by the button, by the swipe, by pulling down; the header during and after; a cancelled closing; the wait before it starts.
2. Pulling down at the top of a fiche opened by the zoom: closing against scrolling (`usePreventZoomTransitionDismissal` if they fight).
3. The card against the vertical scroll, the edge swipe against the card, a tap against the start of a pan. **Nothing of the gesture was seen on a device yet**: jest does not play its native thresholds.
4. The flight to the category: not clipped, behind the edge of the row, 60 images a second; several quick passes. The end of the flight against the growing of the tile.
5. The thresholds (a third, 600 points a second to throw, 200 to call back, the resistance on the left), the tick, the 4 degrees around the finger; the speed of a throw (`throwSpring`), of a soft one above all.
6. The two bars at the bottom above the tab bar, on the cards and in the fiche; the last lines of a fiche visible above the bar.
7. VoiceOver: the focus on the new card, the actions, the card behind silent.
8. The largest text size, light and dark, the buttons at the end of the fiche included; the smallest screen.
9. Reduced motion, the zoom of iOS included.
10. A long card read down to its end, then passed by « Bien rangé »: the one leaving must not jump, not even for one image, when the screen goes back to its top.
11. The word of the side: seen well on a cover, light and dark; still in sight on a long card scrolled down.
12. The row: worth its 56 points or not, on a small iPhone above all; its icons and numbers read at the largest standard text size. **Removed alone if it does not convince.**
13. The next card behind: its 12 points under the first one, seen without troubling the reading; its rise with the finger.
14. Two fingers on the card: the second one neither moves it nor passes it.
15. The flight by the button and the one by the finger, side by side; a card thrown to the right towards a tile on the left.
16. The grey of a pressed card at the start of a slow swipe: it must not blink (200 ms before it shows).
17. « Bien rangé » in the fiche: the fiche closes, then the card leaves; how long the wait feels, with the zoom, with reduced motion and after a closing by a gesture.
18. The tile aimed at, light and dark; the row that slides on the last page.
19. « Tout est vu »: its cascade against the last card still leaving, and its one vibration.

## Rules: exact text for docs/metier.md

New, after RG-74, under « Revue »:

> - **RG-148** — **La revue, carte par carte.** La revue s'ouvre carte par carte : les propositions d'abord, catégories puis types, puis tous les éléments, ceux qui demandent un regard en premier (À trier, catégorie ou type proposé, contenu partiel, analyse en échec ou en attente), les autres dans l'ordre de la revue. La carte d'un élément montre où il est rangé, l'essentiel de sa fiche et le nombre de ses sections ; la toucher ouvre la fiche entière. « Bien rangé » passe à la carte suivante et n'enregistre rien : seul « Terminer » enregistre la revue, en entier, cartes non vues comprises (RG-71). Glisser une carte ne modifie, ne supprime et ne termine rien, et chaque glissement a son bouton. « Précédente » ramène la carte d'avant. Une revue quittée sans « Terminer » garde tous ses éléments : l'iPhone retient les cartes passées et reprend à la première qui ne l'est pas, jusqu'à « Terminer » ; un élément arrivé ou analysé de nouveau entre-temps est une carte à voir, les autres restent passées. La même revue se voit aussi en liste. *(Ajoutée le 22 décembre 2026 : la revue en cartes et la fiche entière au toucher sont de Ghislain ; l'ordre, la reprise et la liste sont proposés par le change `review-deck`.)*

No other rule changes.

## Vocabulary

For `docs/glossary.md`:

| Term | Code | Meaning |
| --- | --- | --- |
| **Carte de la revue** | `ReviewCard`, `ProposalCard`, `deckOf` | Un élément ou une proposition de la revue, montré seul à l'écran. À ne pas confondre avec la carte d'un élément dans Aujourd'hui (`ItemCard`). |
| **Bien rangé** | `pass` | Passer à la carte suivante. N'enregistre rien (RG-148). |
| **Carte passée** | `passed`, `PassedCard`, table `passed_cards` | Une carte derrière celle qui est montrée. Retenue par l'iPhone seul, dans la copie locale, jusqu'à « Terminer » ; celle d'un élément analysé de nouveau redevient une carte à voir. |
| **Essentiel** (d'une fiche) | `essential`, `outlineOf` | Le champ que la fiche met en premier : le résumé, le but, l'idée… Rien n'est écrit par l'IA pour la carte. |
| **Rangée des catégories** | `dockOf`, `CategoryDock` | Sous les cartes, les catégories racines où cette revue range, avec le nombre de cartes passées. Décorative. |

« Écran Revue » is rewritten: cards by default, the list by « Tout voir ». « L'essentiel du jour » stays an avoided word for the edition: « essentiel » is used of a fiche only.

## Decisions taken alone

To be told to Ghislain; each can be changed without redoing the rest.

1. **Every item has its card**, not only those with something to say as in the mockup (4 out of 22); those come first (D2).
2. **« Bien rangé » records nothing**; « Terminer » completes everything, cards not seen included, without confirmation, as today (D3).
3. **The last page does not complete the review by itself**: « Terminer la revue » is one more touch than in the mockup, where the last card ended it. A gesture never records.
4. **A review left halfway starts again at the first card not passed**, kept by this iPhone only, in its copy, until « Terminer ». A new item, or one analysed again, is added to the cards to see; the others stay passed (D4).
5. **The list stays**, by « Tout voir », and the review always opens on the cards (D1).
6. **After « Corriger », the same card stays**, to check the correction; so does a treated proposal (« Suivante »).
7. **« Plus tard »** is the button of an untreated proposal; swiping it to the left does nothing.
8. **No long press on a card**; the list keeps it.
9. **The fiche's bar** shows only when it was opened from a card.
10. **« fiche générique » disappears** from the line of a proposed type: false for an item given the type by hand.
11. **The essential is cut at 6 lines** on the card, at the standard sizes; the fiche and VoiceOver have it whole.
12. **A recipe says its portions as they are written** when they are not one number (« 4 à 6 personnes »), « Pour 4 » for a number alone, and leaves out what it does not say. *(Implementation, 23 December 2026, as the next ones.)*
13. **« Terminer la revue » is not where « Bien rangé » was** on the last page (D11).
14. **The bar has its small title on the list too**: changing it between the two views would move the content.
15. **What is kept is in the local copy**, out of the backups of the iPhone and tied to its server (D4), as the review of 23 December 2026 asked: the first version kept it with the theme, in a file that is backed up. When iOS erases the copy for lack of room, or when the server or the token changes, the review starts again at its first card.
16. **With the largest texts, « Corriger » and « Bien rangé » are at the end of the fiche**, not fixed at the bottom of the screen (D7).
17. **A card thrown back towards its place comes back**, even from past the third: the last movement of the finger wins (D8). *(Implementation of groups 5 to 7, 23 December 2026, as the next ones.)*
18. **A card thrown out by the right leaves at the speed of the finger; towards a tile, by the curve of the buttons plus the push of the finger** (D9). *(Rewritten after the review of 23 December 2026.)*
19. **A card goes behind the row, not over it**, and its tile grows a little once (D10).
20. **With more roots than tiles, those that receive the most cards** are shown (D10).
21. **The row stays on the last page**, with its final numbers (D10).
22. **An opening waits two seconds at most** for the cards kept by a busy copy, then starts at the first card (D4).
23. **The next card rises to the right only**: a swipe to « Corriger » shows no other card (D9). *(Corrections of groups 5 to 7, 23 December 2026, as the next ones.)*
24. **800 ms at most** between the closing of a fiche and the departure of its card, when iOS does not tell the end (D7).
25. **The faded tiles keep their numbers whole**: only their icons fade, for the contrast (D10).
26. **« Tout est vu » celebrates when a card leads to it**, once an opening of the review: not when the review opens on it, nor when it comes back from the list or from « Précédente ». The state is not kept when the review is left.
27. **« Envoi au serveur… » takes the place of the count**, on the cards only; the list keeps its own line (D10).

## Risks / Trade-offs

- **The zoom** is an alpha API, advised against between screens with a header → one brick, the push in one line, decided on the device (D6).
- **First pan of the app**, inside a scroll view, inside a stack with its own swipes → thresholds in one place, the full-screen back gesture off on this screen, every action also a button.
- **More touches than the list** for who only wants to skim: 60 items are 60 cards → what asks for a look first, « Terminer » always there, « Tout voir ».
- **The number of sections** could disagree with the fiche after a change of template → the test on every example fiche (D5).
- **A copy behind the review** can show a card a second time, just after a correction or a reading → the safe side: a new analysis is never taken for seen (D4).
- **An item deleted from its fiche** during the review keeps its card, as the review answered it, as in today's list; « Bien rangé » passes it. Left as is.
- **Size**: the widest screen change of the redesign so far → the groups of tasks.md each leave a review that works, and the row of categories (group 7) can be dropped alone.
