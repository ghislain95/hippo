# Design

## Context

`proposal.md` says what changes and why; the deltas say what is seen. The event has a flat page today (`features/edition/StoryScreen.tsx`), pushed from its line; « Précédente » and « Suivante » change the event in the route, in place. The zoom of iOS, the card that settles and the tabs that come back exist since `cards-that-open` (its `design.md`, archived 2026-12-26, called **CTO** below).

App only: `features/edition/`, `features/today/` (`TodayScreen`, and `scene/Wave` which moves), `features/fiche/` (two files that move), `ui/`, `ui/art/`, `ui/motion/`, the options of one route in `app/(tabs)/(today,library)/_layout.tsx`, `testing/`. **No operation nor schema of `api/openapi.yaml`, no migration, no prompt nor fiche schema, no dependency.** No request is added and none changes: `user_id` (RG-90), private items (RG-12) and the AI budget (RG-81) are on no path touched, so nothing new has to be proved about them. An edition holds public articles only.

Conventions followed, not restated: `docs/dev/conventions-app.md`, « Routes et navigation », « Interface » (« Mouvement », « Suivre le défilement »), « Écritures de gestion »; `docs/dev/testing.md`, « Appli ».

Versions read: expo-router 58.1.2, react-native-screens 4.31.0, React Native 0.88.2, Reanimated 4.7.1. Paths under `node_modules/` are those of `app/`.

### What is known of iOS

| Fact | Source |
| --- | --- |
| A scroll view can stop at each interval, one interval at most for a swipe. | `react-native/React/Fabric/Mounting/ComponentViews/ScrollView/RCTEnhancedScrollView.mm:201-317` (`snapToInterval`, `disableIntervalMomentum`) |
| With `overflow: 'visible'` it does not clip, and a touch outside its frame reaches the children that overflow. | `…/ScrollView/RCTScrollViewComponentView.mm:143`, `:391`, `betterHitTest` |
| `scrollTo` without animation still tells the end of a scroll; to the place it is already at, it tells nothing. | same file, `scrollToOffset:animated:` |
| The gesture from the left edge wins over any scroll view; the swipe back from anywhere (iOS 26) waits for a scroll view that has more than its width. | `react-native-screens/ios/RNSScreenStack.mm:1270-1312` |
| The zoom looks for its source when the screen closes, by an identifier given to the route when it opened. Nothing the screen does later changes that identifier. | `expo-router/ios/LinkPreview/LinkZoomTransition.swift:311-370` |
| Without a source, iOS closes to the middle of the screen, calmly. | CTO, Q2 and D3, seen on the simulator |
| Where a closing gesture may start is one rectangle. « From the left edge, or from the head of the card » cannot be said. | `LinkZoomTransition.swift:345-355`, `expo-router/build/link/zoom/usePreventZoomTransitionDismissal.ios.js` |
| A view of the screen that opens can be named as what the source becomes: the source then grows into it, not into the whole screen. | `expo-router/build/link/zoom/link-apple-zoom-target.js`, `LinkZoomTransition.swift:321-343` |
| Turning `withAppleZoom` off then on in a `Link` that stays mounted keeps its identifier. | `expo-router/build/link/elements.js`, `LinkTrigger`; the identifier is a `useId` of the provider of the link, `build/link/zoom/zoom-transition-context-providers.ios.js` |

## Goals

- What the finger does, iOS decides: no gesture of ours between the card and its closing.
- The return never lies about which event was read.
- An edition of thirty events costs what one of three does.
- Each movement can be dropped alone.

## Decisions

### D1. One screen, one route, and the cards inside

The route stays `editions/[date]/[story]`, so the widget, the links and « Ouvrir » change nothing (RG-136). `StoryScreen` keeps the gate, the edition that is gone and the envelope; it gives the rest to:

| Piece | What it does |
| --- | --- |
| `cards.ts`, pure | `cardsOf(edition, states, opened)`: the cards and their order (D4); the place of one, what « Précédente » and « Suivante » lead to. Takes over `walkOf` and `hasPager` |
| `StoryCards.tsx` | The scroll view from side to side, which card is in front and at rest (D5), which are drawn (D3) |
| `StoryCard.tsx` | One card: its head, then `WrittenBy`, `StoryBody`, `KeepRow`, `FollowRow`, `MediaList`, « Pas pour moi » as they are, and its foot |
| `EndCard.tsx` | The last card (D8) |
| `cardInFront.ts` | What the list under the cards has to know (D10) |

**The route names the event in front**, by `router.setParams`, as today, each time a card comes to rest. An event the route names without the cards having told it (a link touched while they are open) is brought in front without animation. The last card changes nothing in the route.

### D2. Gestures: three scroll views, no gesture of ours

One horizontal `Animated.ScrollView`, and in each card a vertical one.

| The finger | What answers |
| --- | --- |
| From the left edge | The back gesture of iOS. The scroll view starts 20 points from the edge, so nothing competes there |
| Sideways on a card | The next card or the one before. `snapToInterval`, `disableIntervalMomentum`, `decelerationRate="fast"`, `directionalLockEnabled` |
| Up and down on a card | The card scrolls |
| Down, on a card at its top | The screen closes, as every screen that grew. A card is at its top when it comes in front (D3), so this never depends on what was read before |
| To the right on the first card | After a zoom, iOS may close the screen, as any page already at its start (CTO). After a push, the card resists. Nothing is behind the first card in either case |

Geometry, for a window of width `W`: the card is `W - 2 × spacing.xl` wide, `spacing.sm` between two. The scroll view starts at `spacing.xl - spacing.sm / 2` from the left and goes to the right edge, so that a thumb from there swipes; it lets its cards overflow (`overflow: 'visible'`), which shows the edge of the one before. A place is a card and its gap, which is the interval; as much is left free after the last for it to come to the left. The neighbours take no touch. About 7 points of a neighbour show, at 95 % of its size. At the accessibility text sizes the margin is `spacing.sm`, and nothing shows.

It is the first child of the screen, with `contentInsetAdjustmentBehavior="never"`: the cards start under the bar (`useHeaderHeight`), which is transparent and without a scroll edge effect, as on Aujourd'hui and « Plonger ». A change of width (an iPhone that unfolds) brings the card in front back to its place, without animation. The first place is given by `contentOffset` with the first drawing and never changed, as in « Pas à pas ».

Rejected:

- **`CardDeck` and its pan** (the review): its sideways gesture throws a card and files it; here two directions turn a page. It would also have to share the finger with the scroll of the card, the edge and the pull that closes.
- **`react-native-pager-view`**: a native dependency for what a scroll view does.
- **A transition of our own**, over a transparent modal, as in the mock-up: the bar, the edge and the pull would have to be written again.
- **`ClosesFromEdge`** (`ui/zoom.ts`): it would leave the left edge alone to close. Kept as the way back if the pull fights the scroll of a card (« Risks »).

### D3. Three cards drawn, whatever the edition

An edition may hold some thirty events (RG-115, RG-118, RG-129), each with its sentences, its media and what the library knows of it.

- **Drawn whole**: the card in front and one on each side. `centreOf` and `placeOf`, written for « Pas à pas » (`features/fiche/templates/drawnPages.ts`), say which, so that a button touched three times always finds a card where the screen is. They move to `ui/motion/drawnPages.ts` with their test; their two callers change one import.
- **The others** keep their place, with their surface and the colour of their head: a fast swipe never shows a hole.
- **While the screen opens**, the card touched alone is whole: its neighbours are drawn at `transitionEnd`, at the first finger, or 1.5 s after, since iOS may tell nothing.
- What is read once for all: the pages of the library (`useKeptPages`), the marks, the follows. A card reads nothing by itself.
- A card that leaves the front is brought back to its top at the next rest, unseen.
- **No picture to load before**: an edition has none. The curves are images of the app, the media their initials.
- `onScroll` reaches React only when other cards are to be drawn, or another is nearest. Everything that moves reads one shared value (D13).

Rejected: a horizontal `FlatList` (its window counts screens, not cards, and it draws ten rows first); all the cards mounted (thirty times the sentences, buttons and subscriptions).

### D4. The cards do not change under the finger

The list of the cards is made when the edition is first read, and made again only when `made_at` changes. It holds the events not dismissed, and the one asked for even if it is.

The deck of the review has the same rule. A card taken away before the one in front would move the scroll by a card; put back, the same. The price: a dismissal made on the other iPhone shows at the next opening. What is written *in* a card (read, kept, followed) follows the copy at once, as today.

« Pas pour moi » closes the screen, as today: the card has nothing left to say, « Écartée. » and its « Annuler » are over the list. Rejected: going on to the next card, which would take a card out of the middle and put « Annuler » over another event.

### D5. In front, and at rest

- **In front**: the card nearest to its place. It decides the bar, the envelope, what is touched and read by VoiceOver, and whether the line touched is still what the screen shows (D10). A button tells its card at once.
- **At rest**: iOS told the end of a drag, of a momentum or of a scroll, or a new drag starts, *and* the offset is at a card, within a point. It decides what is read, where the list goes, what the route says.

A momentum taken again by a finger has no end told, and its offset is between two cards: the card that goes by is not read. So « at rest » is a fact of iOS, not a time to wait. No minimum time on a card: RG-123 has none, and an event read by mistake is put back by the envelope.

The first card is at rest as the screen opens, once the copy is read (`settled`), as today.

### D6. The bar

`StoryPager` stays the pill of glass. Its room and `PageFade` do not change. Its place, « 3 sur 9 », goes through `Relay`, as the section of the reading bar of a fiche. On the last event, « Fin » takes the place of « Suivante »; on the last card, « Précédente » is alone and the bar has no place to say. It always has something to say: the part that made it go down is removed here, not in `FloatingBar`, which the review uses.

A button scrolls to its card with the animation of iOS; with reduced motion, without.

### D7. « Garder », « Suivre », « Pas pour moi » stay in the card

The mock-up had them in the bar at the bottom. Two rules say otherwise: RG-125, the medium is named before the gesture on this screen; RG-128, « Suivre » is under « Garder ». A round button in a bar has no room for « La Dune, avec sa fiche la nuit prochaine. » nor for « Autre média ». So `KeepRow`, `FollowRow` and the button to dismiss do not change, and neither do their tests. Open question 2 of the proposal.

### D8. The last card

- `EndCard` takes its words from `morningTexts`, as the list. « J'ai terminé » when the edition is the one Aujourd'hui shows and is not read (`useEditionOfDay`), « Revenir à la liste » otherwise, a new text of `features/edition/texts.ts`.
- « J'ai terminé » calls `useFinishEdition`, then `router.back()`. `MorningEdition` already folds an edition read elsewhere and brings the page back to its top without animation, under the cards here. A write that fails leaves it to read, as now.
- **VoiceOver** then goes to « Édition du matin lue »: `cardInFront` says that the edition was finished here, and `MorningEdition` takes the focus when the page is shown.
- The mascot falls asleep as the button is touched, while the screen closes.
- The card is the water of `EDITION_SEA`, the teal of the accent in light (`#2F6F6D`), the near sea of a dark morning in dark (`#214345`): ivory on them is at 5.2:1 and 9.6:1. **Its words rise with the sea**, in one block: ivory is never over the surface of the card, at any place of the finger. The button takes `ground="dark"`.

### D9. The line that grows

- `StoryRow` gives `opens` to its `ContextMenu` instead of its own `onPress`: the same brick as a card of « À lire », proved with a menu, a swipe and a zoom at once (CTO, Q1). « Ouvrir » keeps the push.
- **Into the head, not into the whole screen.** CTO kept the push for a line because « a thin row stretched to a screen is poor ». `Link.AppleZoomTarget` around the head of the card opened, and of that one only, lines the row up with the head: a wide and low shape becomes a wide and low shape, and the rest of the card opens under it. For the event that leads, the band becomes the head, with the same curves. One line to remove if it looks worse than without.
- **The edition keeps still while the line grows**: `useStillWhileOpening` around what `TodayScreen` and `PastEditionScreen` read of the edition. Otherwise the dot goes and the title turns grey under a card still see-through.
- `useWithoutTabs(useSeen() && !closing)`, with `ClosingWatch`, as in a fiche (CTO, D10). That leaf knows nothing of a fiche: it moves from `features/fiche/` to `ui/motion/`.

### D10. The return

The zoom goes back into the line it was opened from, or into none: iOS allows nothing else (« What is known of iOS »). After a swipe, the line touched is the line of another event.

| Way | Gain | Cost |
| --- | --- | --- |
| Always back into the line touched | Nothing to write | Says another event was read |
| **Into the line touched while its event is in front; otherwise to the middle, over the line of the event read last, brought there, which settles** | Never wrong. The eye finds the right line where the card disappears | The card does not take the shape of that line |
| One link around the whole list, whose source is a copy of the line in front | The full return of the mock-up | A copy laid over the list at each swipe, one link for thirty lines, a menu and a swipe under it. Possible with what expo-router offers, never tried |
| Lines that exchange their React keys, so that the source is under another event | The full return | « Annuler », the focus and the swipe would act on another line |
| The private context of the zoom of expo-router | The full return | An import from `build/`, broken by any version |

**Chosen: the second.** The third is written here for the day the full return is missed.

How:

- `cardInFront.ts`, a module with a subscription, as `features/review/passedEvents.ts`: which edition, the line touched (none after a push), the card in front, the one at rest, and whether the edition was finished here. A route has no result to give back. It is emptied when the screen leaves.
- **The source.** `Opening` (`ui/zoom.ts`) gets `aims?: boolean`, true by default. False, the link stays and its `Link.Trigger` is no longer a source. `StoryRow` gives false when it is the line touched and is not in front. A line reads one boolean of the module: one line is drawn again, not thirty. It follows *in front*, not *at rest*, so that a screen closed in the middle of a swipe is right too.
- **The list.** At each rest, `EditionView` measures the line in the content of its page and asks the page to bring it (`bring`, given by `TodayScreen` and `PastEditionScreen`): the middle of the visible area, held within the page, `animated: false`, after `settle()` for what waits to enter. For the line touched, the height it had on the screen at the touch, not the old offset: an unfolded section may have moved it. For the last card, the end of the edition. A list that is no longer that edition is left alone.
- **The fold.** `EditionSection` takes `whole` when the card at rest is one it folds.
- **The settling.** `Landing` is split: `Settling`, the view that settles and its outline, told by a count, and `Landing` around it, whose three callers do not change. Each line is in a `Settling`. The watch is one for the list: `EditionView` mounts `LandingWatch` from the touch to the return, and gives the settling and the focus of VoiceOver to the line of the event read last. None after a push, a dismissal, the last card, or with reduced motion.

### D11. The look of a card

- Surface, hairline edge and `radius.card` of the theme, **flat**: `ink-relief` raises what opens something on a page, and keeps a card of the review flat. Three large shadows under three views that change size would cost for nothing.
- From under the bar to the bottom of the screen, behind `PageFade` and the pill, as every page that is read.
- **The head** scrolls with the card. Ground by section, the same in both themes, as `LeadBand`: teal `#2F6F6D` (« Tu suis », ivory at 5.2:1), ink `#1C232B` (« Actualités », 14.2:1), slate `#53616B` (« Ta veille », 5.7:1). Curves in ivory (`InkPattern`, `storyKey`), **above** the texts and not under them: over ivory curves, an ivory title would lose its contrast. Then the overline and the whole title in ivory, then `InkLine`. « Majeur » and « Important » lose their colour there and keep their word, which is what says it.
- **The foot**, under « Pas pour moi »: a low wave and the mascot reading, above the room of the bar.
- `useReveal`, which brings the list of the media under the bar once a tag is touched, scrolls the card and no longer the screen: its frame starts under the bar, so the height of the bar leaves the sum.

### D12. What an event read twice costs

Nothing new: `setRead` is queued only for an event that is not read (RG-102), once for each time its card comes to rest in front. « Marquer non lue » holds as long as that card stays there.

### D13. The movements

`transform` and `opacity` only. All that follows the finger reads one shared value, the offset of the cards in places (`useScrollOffset`, which gives `x`, `react-native-reanimated/src/hook/useScrollOffset.native.ts:48`).

| What | When | Brick | Values |
| --- | --- | --- | --- |
| The line grows into the card, and back | Touch, closing | `useZoom` | Those of iOS |
| The parts of an unread event enter | Once, for the card opened from its line; as it grows | `EntranceScope`, first reading | 24 points, 400 ms, 60 ms apart |
| A neighbour comes in front | With the finger | new, `ui/motion/useCardPlace.ts` | Scale 0.95 → 1 |
| The curves of its head glide | With the finger | same, on `glide` of `InkPattern` | 24 points for a card |
| The curves leave more slowly than the text | Scroll of the card | `useParallax` | A quarter |
| Another card in front | Under the finger only | `tick()` | One light vibration, half way |
| « 3 sur 9 » becomes « 4 sur 9 » | Another card in front | `Relay` | 240 ms |
| The mascot goes under the water, or comes out | With the finger | `useCardPlace` | First half of the way for the one that leaves, second half for the one that comes: never two |
| The sea of the last card rises, its words with it | With the finger | `useCardPlace` | From the lower third to its place |
| The mascot reads, then sleeps; the water drifts | On the card in front, a minute at most | `useAmbient`, `Wave`, `Mascot` | As in the scene |
| The line settles, its outline leaves | Return after a zoom | `Settling` | 300 ms, 620 ms |
| The sea at the end of the list rises | With the scroll of the page, from when it comes in at the bottom | `useGlide`, with its own share | 40 points at most, in a room above the words |

**Swiped cards have no entrance**: their text is under the finger from the edge of the screen, and would vanish to come back. No other vibration: Ghislain's audit wants the notch between two cards and the one of what is filed, nothing else.

**Reduced motion**: a push, buttons that jump, scale 1, curves and seas at their place, no settling; one mascot, on the card in front, still. The finger still slides the cards: it is their place, not a decoration.

### D14. VoiceOver and text sizes

- The cards that are not in front are hidden from VoiceOver (`accessibilityElementsHidden`), as the pages of « Pas à pas ».
- The title is a header with the actions « Suivante » and « Précédente », « Fin » on the last event. The bar keeps its buttons.
- After any change of card, `focusLater` on the title of the one in front, also after a swipe of three fingers: the card that was read has just been hidden, and iOS would look for another place.
- At the accessibility sizes: no edge of the neighbours, no curves, no foot, no mascot; the arrows of the bar alone, as today.

### D15. The wave leaves the scene

`features/today/scene/Wave.tsx` moves to `ui/art/Wave.tsx` with its test, and `Look`, `ON_WATER`, `WATER` to `ui/art/water.ts`: `features/today` draws the edition, which must not import its scene back. `moments.ts` keeps its colours and gives these names on, so what else imports it does not change; `TodayScene`, `sceneSizes` and the test change one line. `EditionEnd`, new in `features/edition/`, draws the sea at the end of the list, with the words of today and, when the edition is to read, « J'ai terminé », which comes from `MorningEdition` with what it does. **The words do not move, and the lowest place of the wave is above them**: they are on water wherever the page stops, even when it is too short to bring the sea to its highest. The waves there do not drift: the swimmer of the ink thread is already alive on that page, and nothing else may move by itself.

The check mark of the end goes with the sea, which takes its place: it is a decoration that says nothing the words do not.

## Rules to write

In `docs/metier.md`, in French, dated, in group 1:

- **RG-122** (decided on 25 December 2026): « Toucher une ligne ouvre l'écran de l'événement, qui est une carte. Les événements de l'édition y sont côte à côte, dans son ordre, sans les écartés : balayer, « Précédente » ou « Suivante » mènent aux voisins, et la dernière carte est la fin de l'édition. Balayer ne garde, ne suit ni n'écarte rien. »
- **RG-123** (open question 1, written only with his answer): « Un événement est lu dès que sa carte s'arrête devant ; une carte seulement aperçue au bord, ou dépassée sans arrêt, ne l'est pas. »

## Vocabulary

For `docs/glossary.md`, with the skill `domain-modeling`:

| Term | In the code | Meaning |
| --- | --- | --- |
| Carte d'un événement | `StoryCard` | An event in the **écran de l'événement**. Not a **fiche**, nor a card of the review |
| Devant | `front` | The card nearest to its place |
| Carte de fin | `EndCard` | The last card, the end of the edition |

« Écran de l'événement » stays, completed. In French texts « deck » and « paquet » are not used: E10-16 may take « paquet » for « À lire ».

## Order

1. The rules, the names, what moves without changing (D3, D9, D15): `make check` green, nothing seen.
2. The cards, by a push: swipe, bar, reading, last card.
3. The opening and the return.
4. The movements, the sea.

Each group can be merged alone. `StoryRow` is imported by `EditionSection` and `FollowedSection`, `EditionView` by `MorningEdition` and `PastEditionScreen` (`graphify affected`, graph of the main checkout, 25 December 2026): the whole reach is the edition, but for the bricks of `ui/`, which only gain a default.

## Tests

| Jest | The simulator only |
| --- | --- |
| The cards, their order, which are whole, which is in front and at rest, from the events of the scroll view as `turnPage` plays them | The swipe itself, one card at a time, on a card that scrolls |
| What is read, queued, never queued | The pull that closes a card inside a horizontal scroll view; the left edge |
| What grew, from which line, whether that line is still its source: `fakeZoom` learns `aims` | The line that becomes the head; the return to the middle over the right line |
| Where the list is asked to go: `scrollCommands`, with places given to the lines | That iOS scrolls a page that is covered |
| The scale, the glide, the seas, the mascot for an offset: the real engine, `followNativeScroll` extended to `x` | That it is fluid, and calm |
| What moves by itself: `moving()` names it on a card and on the last one, and is the same as today on Aujourd'hui | |
| The focus asked for, what is hidden from VoiceOver | Where VoiceOver really lands |
| Contrast of each head, of the last card and of the end of the list, both themes | |

Scenarios of today that must pass untouched but for how a card is reached: those of « Garder », « Suivre », the tags, the media, the links, « Pas pour moi ». `turnTo`, a helper beside `turnPage`, touches the button and tells the end of the scroll.

## Risks

| Risk | If it shows | Way back |
| --- | --- | --- |
| The pull that closes and the scroll of a card fight, nested in a horizontal scroll view (**unverified**) | A card that scrolls when pulled, or closes when scrolled | `<ClosesFromEdge />`, one line: the left edge and the button close |
| A line is a poor source, even into the head (**unverified**; its ground is see-through) | A blurred or stretched text as it grows | Without `AppleZoomTarget`; then a ground to the line; then `opens` removed: the push of today, and D10 keeps its list |
| `scrollTo` on a page out of the window is not kept (**unverified**: React Native sets the offset whatever the window, `RCTScrollViewComponentView.mm:1026-1043`, iOS may set it again) | The list is where it was | Ask again at `transitionStart` of the return |
| The source taken away then given back while covered is not found again (**unverified**) | The first event closes to the middle after a swipe and back | Accepted: never wrong |
| Three cards are heavy on the iPhone | A swipe that catches | Neighbours drawn at the first finger only; then without scale |
| The height of the bar is first guessed some 15 points short (`conventions-app.md`) | The cards go down by as much as the screen opens | The height of the last screen measured |
| `filing-sheet` merges first and changes `FicheScreen.tsx` | A conflict on an import | Rebase before group 1 |

## Left to E10-16

« Nouvelles suivies » and « Ta veille » made again, the links under the edition as tiles, « À lire » as a pile, the card of a proposal, « À jour ». The thread of a followed event keeps its page. What it can take from here: `StoryCards` knows nothing of an edition but its cards, `Settling`, `ui/art/Wave`.

## Migration Plan

Nothing to migrate, neither on the server nor on the iPhone. The app is not rebuilt natively.

## Open Questions

Those of `proposal.md`: what makes a card read (RG-123), and the buttons of the mock-up against RG-125 and RG-128. None on cost nor on a dependency.
