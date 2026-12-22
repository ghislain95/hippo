# Design

## Base and numbers

Written on `feat/item-covers`, to be implemented **after `secondary-categories` is merged into it**, whose app part was still being coded on 22 December 2026. What is taken from its result:

- the text of the requirement « The items are listed latest analysis first… » (« Aussi dans … », RG-50), modified here from that text; its requirement on the context menu of the review is left as it is;
- `ReviewEntry.otherCategories`, the parents of a category with their `id`, the sheet « Corriger » whose category step is the tree of « Ranger » (`CorrectSheet`, `correctionHref`);
- in the fiche, touching the category opens « Ranger ». Nothing changes there: the bar of D7 is added, the header is not touched.

Before group 1: compare the two deltas again, and `openspec validate review-deck --strict` once `secondary-categories` is archived.

Numbers: **RG-148** (free on every branch on 22 December 2026; RG-138 and RG-139 are not taken again), story **E10-07**. No ADR: nothing here is hard to undo, ADR-0051 already accepts the gesture library. RG-148 is checked again against `main` just before the merge.

## Context

- `ReviewScreen` is a `FlatList`: proposals, items, « Terminer la revue ». `useReview` reads `GET /api/review` once per opening; `useReviewEntries` gives the names of the copy with its pending writes; `treated` keeps what was done on proposals until the screen is left.
- The review is recorded by one date (`reviewed_until`, RG-71). Neither the server nor the copy knows which item was looked at.
- No code uses a gesture of Gesture Handler yet, nor `Link.AppleZoom`.
- The mockup approved by Ghislain shows 4 cards out of 22 items, then « 18 éléments sans rien à signaler ». See D2 for why every item has a card.

## Goals / Non-Goals

Goals: go through the review with one thumb, know what each item says without opening it, open the whole fiche and come back to the same place, lose nothing of today's screen. Non-goals: in proposal.md.

## Folders touched

`app/` only. `features/review` (most of it), `features/fiche` (`FicheScreen`, `useReadingPosition`, `templates/outline`), `features/covers` (one place more), `features/settings/deviceSettings` (one key), `ui/motion` (root of the gestures, the pan of a card), `ui/ZoomLink`, `testing/`, the routes `(tabs)/(today)/review`, `(tabs)/(today,library)/item/[id]`, the root layout. No Go package, **no OpenAPI operation nor schema changed, no migration, no version of the copy, no prompt nor fiche schema**. RG-90, RG-12 and RG-81 are not on any path touched: no request is added.

## Decisions

### D1. One screen, two views of the same review

`review` stays one route. `ReviewScreen` keeps the read, the states, « Terminer » and `treated`; it shows either `ReviewDeck` (default) or `ReviewList` (today's `FlatList`, moved as it is). The choice is a local state, never kept. The cards passed (D3) are held by the screen, so the list and the cards share everything.

The list stays because a review can hold 60 items, or the whole library the first time: seeing all at once, finding one item, treating the proposals in a row are not jobs for cards. Alternative left out: a second route for the list, which would read the review twice or need a shared store.

### D2. The deck: proposals, then every item, what asks for a look first

`deckOf(review)` is a pure function, computed once per read, so a correction never moves a card. Order: categories, types, flagged items, other items; the answered order inside each group. Flagged = one of: no category while analysed, category or type proposed, `content_ok === false`, `failed` or pending (`standingOf`). It uses the summaries the review answered and the statuses of the copy at that moment.

Every item has a card, not only the flagged ones as in the mockup: an item filed in the wrong place carries no signal, and RG-70 says the review presents the items analysed. The flagged ones first gives the benefit of the mockup: after them, « Terminer » completes the rest at once (RG-71).

### D3. « Bien rangé » passes a card, and nothing is stored on the server

RG-71 already says that everything is right unless corrected, and one date records the review. « Bien rangé » therefore means « seen, next »: no write, no queue. A state per item on the server would need a table, a migration, a member in the contract and in the sync, for no rule that reads it.

One list is the state: `passed`, the keys of the cards passed (D4), in order. `front = passed.length` is the card shown, « Précédente » drops the last key, the last page is `front === cards.length`. No second source of truth.

### D4. A review left halfway: one key on the iPhone

`features/review/passedCards.ts` (pure) and one more store in `deviceSettings` (its only reader of the file):

```ts
type PassedCards = { since: string | null; keys: string[] };
// "category:7", "type:video_guide", "item:01J…@1796608860100" (analysis date, in ms)
```

**Tied to the last review completed**: `since` is the `last_review_at` of the review read, null for a first review, compared as an opaque string. Not to `reviewed_until`: it moves with each analysis, and one link analysed at once would bring back every card already passed.

**The analysis date in the key of an item.** `ItemSummary`, what `getReview` answers, has no `analyzed_at` (`api/openapi.yaml`); its `updated_at` moves with a correction or a reading position too, so it cannot be the key. The copy has it, one column away: `reviewEntries` also reads `analyzed_ms` and `updated_ms`, both always the server's (`offline/apply.ts`, `writeItemRow`). No change of contract.

The copy may be behind the answer, for a few moments after an analysis. It is seen per item: an analysis writes `updated_at` with `analyzed_at` (`backend/internal/store/results.go:516`), so a copy whose `updated_ms` is before the `updated_at` answered does not have it yet. Such an item is **a card to see**, never supposed passed: at worst, a card just corrected or read, whose sync has not ended, is shown a second time. Waiting for the sync was left out: it delays every opening for a rare case.

- **Written** at each pass and at each « Précédente », the last value winning: the keys of the cards passed, all of them in the review read. So what left the review is forgotten at the next write, and there are never more keys than cards.
- **The key is the one of the moment of the pass**, never computed again: an item analysed again while the review is open keeps its place, and comes back at the next opening. An item the copy does not hold is passed without a key, and comes back too.
- **At opening**: another `since` → nothing passed. Same `since` → the cards whose key is kept go first, in the order kept; the others follow in the order of D2, new items and items analysed again among them.
- **Erased** by « Terminer »: once answered `200`, or at once when there is no date to send. `last_review_at` does not always move then (a review of proposals only), so the comparison is not enough.
- Unreadable JSON, wrong shape, a file that does not open → nothing passed, no message, no log.

« Terminer » is not touched: it sends the `reviewed_until` of the review read (RG-71), never something computed from here.

It holds identifiers and dates: no title, no name (ADR-0027). It is read along with the review, so that no card shows then changes. Alternatives: `analyzed_at` added to `ItemSummary` (a contract change for a date the iPhone already has); the local copy (a new version of its schema, for a place that means nothing to it); memory only (iOS closes an app in the background: the morning's review would start again from its first card).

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

« Bien rangé » announces `passed(id)` through a module-level emitter, as `classification/mergeEvents.ts` does for a merge, then goes back. `ReviewScreen` keeps the id and passes the card at its next focus, if it is still the front one. « Corriger » goes through `position.openSheet()`: opening a sheet is not leaving the fiche.

Opened from the list, the shelves, « À lire » or the search, a fiche has no bar.

### D8. Gestures

One pan of Gesture Handler on the front card, `ui/motion/useCardPan`:

| | |
| --- | --- |
| Starts | 12 points sideways; given up after 12 points up or down, so the scroll keeps its touch; one finger |
| Acts | past a third of the width, or let go at 600 points a second or more after 40 points, the same way as the movement |
| Right | an item: « Bien rangé »; a proposal: goes on |
| Left | an item: « Corriger », the card comes back and the sheet opens; a proposal: does not move |
| Shows | the word of the side, its opacity following the distance; the haptic tick of `SwipeRow` at each crossing; 4 degrees of rotation at most |
| After | `settleSpring` to come back; `move` (280 ms) to leave |

- The decision (`outcomeOf(dx, vx, width, kind)`) is pure; the pan only calls it. A third of the width is the threshold RG-134 already gives a row.
- **Nothing is destructive by a gesture alone**: right shows another card, left opens a sheet that writes only on « OK ». Undo is « Précédente ».
- **The back gesture of iOS**: since iOS 26, a stack goes back from a swipe anywhere on the screen unless told otherwise (`react-native-screens/ios/RNSScreen.mm:471-484`; `fullScreenGestureEnabled` in `expo-router/build/react-navigation/native-stack/types.d.ts:555`). It would take the right swipe of a card: `review` sets `fullScreenGestureEnabled: false`, the swipe from the left edge stays. The pan starts 8 points inside the card (`hitSlop`), itself 16 points from the edge.
- **A press after a pan** does not fire: `cancelsJSResponder` is on by default (`react-native-gesture-handler/apple/RNGestureHandler.mm:121`).
- **The root view**: Gesture Handler 3 throws in development without `GestureHandlerRootView`. As the conventions already say, it goes in the root layout; routes cannot import the library (ESLint), so through `ui/motion/GestureRoot`.
- Equivalents: « Corriger » and « Bien rangé » (or « Plus tard » / « Suivant ») as buttons, and as VoiceOver actions of the card. The card has no long-press menu: its two actions are written under it. The rows of the list keep theirs.

### D9. The movement of a card that leaves

`front` changes when the finger lets go: the new card is there, usable at once. The one that leaves stays drawn for 280 ms above it, without touch, keyed by its card so that it is not mounted again; a second pass removes it at once. Its path is `transform` and `opacity` only: to the tile of its root category (measured by `onLayout`), scaled down, or out by the right. « Précédente » plays the same path backwards. The next card waits behind at 95 %, 12 points lower, and comes to its place. The curves and durations are those of `movements`; nothing bounces.

The scroll view must let the card out of its bounds: `overflow: 'visible'`, followed by `RCTScrollViewComponentView.mm:392` (`clipsToBounds`). To be seen on the device.

Reduced motion: the card follows the finger flat, then fades (`fade`, 160 ms); no flight, no scale of the next one.

### D10. The row of categories (« envoi vers la catégorie »)

`dockOf(cards, front, tree)`, pure: the root categories of the items of the deck, in the order of the library, each with the number of its items among those passed; six at most, and as many as fit in the width. Derived from the current filing, so a correction and « Précédente » are right by construction. An item in À trier, or of a root that has no tile, leaves by the right.

It is a picture: hidden from VoiceOver, not touchable, absent at the accessibility sizes and when the card would keep less than 320 points. It is the last group of tasks: **if it does not convince on the device, it is removed alone** (cards then leave by the right), with its requirement.

### D11. Layout and large texts

From top to bottom: the subtitle; « Précédente » · place · « Tout voir »; the card; the row; the two buttons, fixed above the tab bar. The card fills the height left and grows with its text; the screen scrolls, the card never does inside. The title of the bar is the small one on the cards: a large title would take 52 points from the card and move with the scroll.

At the accessibility sizes (`useAccessibilityTextSize`), no image, no row, no line limit, and the buttons follow the card in the scroll: fixed, they could cover half the screen.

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
| A treated proposal stays in place, green, before → after | card (« Suivant » to go on) and list | kept |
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

In jest: everything the deltas say. The pan is driven with `createGestureController` (`react-native-gesture-handler/jest-utils`): tried on 22 December 2026 in a throwaway project on the installed versions, with `usePanGesture`, `GestureDetector` and the mocks of Reanimated and Worklets (begin, activate, update, end; the callback received the distance and the speed). The setup of Gesture Handler (`jestSetup`) is to be added to `jest.config.js` if it is not there. `outcomeOf`, `deckOf`, `passedCards`, `outlineOf`, `dockOf` have table tests.

### À vérifier sur l'appareil

One grouped look, with the rest of the redesign:

1. The zoom: opening, closing by the button, by the swipe, by pulling down; the header during and after; a cancelled closing; the wait before it starts.
2. Pulling down at the top of a fiche opened by the zoom: closing against scrolling (`usePreventZoomTransitionDismissal` if they fight).
3. The card against the vertical scroll, the edge swipe against the card, a tap against the start of a pan.
4. The flight to the category: not clipped, over the row, 60 images a second; several quick passes.
5. The thresholds (a third, 600 points a second), the tick, the 4 degrees.
6. The two bars at the bottom above the tab bar, on the cards and in the fiche; the last lines of a fiche visible above the bar.
7. VoiceOver: the focus on the new card, the actions, the card behind silent.
8. The largest text size, light and dark; the smallest screen.
9. Reduced motion, the zoom of iOS included.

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
| **Carte passée** | `passed`, `passedCards` | Une carte derrière celle qui est montrée. Retenue par l'iPhone seul, jusqu'à « Terminer » ; celle d'un élément analysé de nouveau redevient une carte à voir. |
| **Essentiel** (d'une fiche) | `essential`, `outlineOf` | Le champ que la fiche met en premier : le résumé, le but, l'idée… Rien n'est écrit par l'IA pour la carte. |
| **Rangée des catégories** | `dockOf`, `CategoryDock` | Sous les cartes, les catégories racines où cette revue range, avec le nombre de cartes passées. Décorative. |

« Écran Revue » is rewritten: cards by default, the list by « Tout voir ». « L'essentiel du jour » stays an avoided word for the edition: « essentiel » is used of a fiche only.

## Decisions taken alone

To be told to Ghislain; each can be changed without redoing the rest.

1. **Every item has its card**, not only those with something to say as in the mockup (4 out of 22); those come first (D2).
2. **« Bien rangé » records nothing**; « Terminer » completes everything, cards not seen included, without confirmation, as today (D3).
3. **The last page does not complete the review by itself**: « Terminer la revue » is one more touch than in the mockup, where the last card ended it. A gesture never records.
4. **A review left halfway starts again at the first card not passed**, kept by this iPhone only, until « Terminer ». A new item, or one analysed again, is added to the cards to see; the others stay passed (D4).
5. **The list stays**, by « Tout voir », and the review always opens on the cards (D1).
6. **After « Corriger », the same card stays**, to check the correction; so does a treated proposal (« Suivant »).
7. **« Plus tard »** is the button of an untreated proposal; swiping it to the left does nothing.
8. **No long press on a card**; the list keeps it.
9. **The fiche's bar** shows only when it was opened from a card.
10. **« fiche générique » disappears** from the line of a proposed type: false for an item given the type by hand.
11. **The essential is cut at 6 lines** on the card, at the standard sizes; the fiche and VoiceOver have it whole.

## Risks / Trade-offs

- **The zoom** is an alpha API, advised against between screens with a header → one brick, the push in one line, decided on the device (D6).
- **First pan of the app**, inside a scroll view, inside a stack with its own swipes → thresholds in one place, the full-screen back gesture off on this screen, every action also a button.
- **More touches than the list** for who only wants to skim: 60 items are 60 cards → what asks for a look first, « Terminer » always there, « Tout voir ».
- **The number of sections** could disagree with the fiche after a change of template → the test on every example fiche (D5).
- **A copy behind the review** can show a card a second time, just after a correction or a reading → the safe side: a new analysis is never taken for seen (D4).
- **An item deleted from its fiche** during the review keeps its card, as the review answered it, as in today's list; « Bien rangé » passes it. Left as is.
- **`secondary-categories` still moves**: names of components may differ → base checked before group 1.
- **Size**: the widest screen change of the redesign so far → the groups of tasks.md each leave a review that works, and the row of categories (group 7) can be dropped alone.
