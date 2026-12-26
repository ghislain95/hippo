# Design

## Context

`proposal.md` says what changes and why; the deltas say what is seen. The event has a flat page today (`features/edition/StoryScreen.tsx`), pushed from its line; « Précédente » and « Suivante », in the bar at the bottom, change the event in the route, in place; « Garder », « Suivre » and « Pas pour moi » are buttons of the page, and an envelope of the native bar makes the event unread. The zoom of iOS, the card that settles and the tabs that come back exist since `cards-that-open` (its `design.md`, archived 2026-12-26, called **CTO** below).

App only: `features/edition/`, `features/follow/` (`FollowRow`, `useFollow`), `features/offline/useKept.ts` (one read), `features/today/` (`TodayScreen`, and `scene/Wave` which moves), `features/fiche/` (two files that move), `ui/`, `ui/art/`, `ui/motion/`, the options of one route in `app/(tabs)/(today,library)/_layout.tsx`, `testing/`. **No operation nor schema of `api/openapi.yaml`, no migration, no prompt nor fiche schema, no dependency.** No request is added and none changes: `user_id` (RG-90), private items (RG-12) and the AI budget (RG-81) are on no path touched, so nothing new has to be proved about them. An edition holds public articles only.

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
| An item of the native bar can be a text that opens a menu: its `label` is the title of the `UIBarButtonItem`, its icon is optional. | `expo-router/build/react-navigation/native-stack/types.d.ts:854`, `:1082`; `…/native-stack/views/useHeaderConfigProps.js:61-69`; `react-native-screens/ios/RNSBarButtonItem.mm:30-36`, `:143-148` |
| Turning `withAppleZoom` off then on in a `Link` that stays mounted keeps its identifier. | `expo-router/build/link/elements.js`, `LinkTrigger`; the identifier is a `useId` of the provider of the link, `build/link/zoom/zoom-transition-context-providers.ios.js` |

## Goals

- What the finger does, iOS decides: no gesture of ours between the card and its closing.
- **The finger turns the pages, the bar acts, the card tells.** One place for each, and no action in two places of the same screen.
- The return never lies about which event was read.
- An edition of thirty events costs what one of three does.
- Each movement can be dropped alone.

## Decisions

### D1. One screen, one route, and the cards inside

The route stays `editions/[date]/[story]`, so the widget, the links and « Ouvrir » change nothing (RG-136). `StoryScreen` keeps the gate and the edition that is gone; it gives the rest to:

| Piece | What it does |
| --- | --- |
| `cards.ts`, pure | `cardsOf(edition, states, opened)`: the cards and their order (D4); the place of one, its neighbours, the cards passed between two stops (D5). Takes over `walkOf` and `hasPager` |
| `StoryCards.tsx` | The scroll view from side to side, which card is in front, stopped or passed (D5), which are drawn (D3), the medium chosen for each (D7) |
| `StoryCard.tsx` | One card: its head, then `WrittenBy`, `StoryBody`, `KeepRow` and `FollowRow` without their buttons (D7), `MediaList`, and its foot |
| `cardActions.ts`, pure, and `ActionBar.tsx` | The four actions of the card in front, and the bar that shows them (D7) |
| `EndCard.tsx` | The last card (D8) |
| `cardInFront.ts` | What the list under the cards has to know (D10) |

**The route names the event in front**, at each stop (D5), by `setParams` of its own navigation: `router.setParams` writes in the route that has the focus, which may be a screen above. One screen for an edition (`dangerouslySingular`, on the date): a link to another of its events brings its card, and adds no screen. An event the route names without the cards having told it (a link touched while they are open) is brought in front without animation, and marks no card between. The last card changes nothing in the route.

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

- **`CardDeck` and its pan** (the review): its sideways gesture throws a card and files it; here two directions turn a page, as Ghislain asked, « comme un livre qu'on passe les pages ». It would also have to share the finger with the scroll of the card, the edge and the pull that closes.
- **`react-native-pager-view`**: a native dependency for what a scroll view does.
- **A transition of our own**, over a transparent modal, as in the mock-up: the bar, the edge and the pull would have to be written again.
- **`ClosesFromEdge`** (`ui/zoom.ts`): it would leave the left edge alone to close. Kept as the way back if the pull fights the scroll of a card (« Risks »).

### D3. Three cards drawn, whatever the edition

An edition may hold some thirty events (RG-115, RG-118, RG-129), each with its sentences, its media and what the library knows of it.

- **Drawn whole**: the card in front and one on each side. `centreOf` and `placeOf`, written for « Pas à pas » (`features/fiche/templates/drawnPages.ts`), say which, so that three swipes without waiting always find a card where the screen is. They move to `ui/motion/drawnPages.ts` with their test; their two callers change one import.
- **The others** keep their place, with their surface and the colour of their head: a fast swipe never shows a hole.
- **While the screen opens**, the card touched alone is whole: its neighbours are drawn at `transitionEnd`, at the first finger, or 1.5 s after, since iOS may tell nothing.
- What is read once for all: the pages of the library (`useKeptPages`), the marks, the follows. A card reads nothing by itself.
- A card that leaves the front is brought back to its top at the next stop, unseen.
- **No picture to load before**: an edition has none. The curves are images of the app, the media their initials.
- `onScroll` reaches React only when other cards are to be drawn, or another is nearest. Everything that moves reads one shared value (D13).

Rejected: a horizontal `FlatList` (its window counts screens, not cards, and it draws ten rows first); all the cards mounted (thirty times the sentences, buttons and subscriptions).

### D4. The cards do not change under the finger

The list of the cards is made when the edition is first read, and made again only when `made_at` changes. It holds the events not dismissed, and the one asked for even if it is.

The deck of the review has the same rule. A card taken away before the one in front would move the scroll by a card; put back, the same. The price: a dismissal made on the other iPhone shows at the next opening. What is written *in* a card (read, kept, followed) follows the copy at once, as today.

**« Pas pour moi » brings the next card**, by the scroll animation of iOS, at once with reduced motion; the last card after the last event. RG-133 holds as it is: the event leaves the list and is read at once, on every iPhone; « Annuler » puts it back; what stays is a page of the open book, not a line. Its head says « Écartée » before its overline, with `eye.slash`, and its button too, which puts it back (`marks.putBack`, read). The next card is the next one, even when it was dismissed before: it says so, and the count does not change.

Rejected: closing the screen, as today (one leaves the book to skip a page); taking the card out (the scroll moves by a card, the count changes under the eye, « Annuler » has nowhere to put it back).

### D5. In front, stopped, passed

- **In front**: the card nearest to its place. It decides which event the bar acts on, what is touched and read by VoiceOver, and whether the line touched is still what the screen shows (D10).
- **Stopped**: iOS told the end of a drag without momentum, of a momentum, or of a scroll. The card then in front is the stop. It decides what is read, where the list goes, what the route and the place say.
- **Passed**: the cards between the last stop and this one.

At each stop, the unread events from the last stop, which is not counted again, to this one, which is, are marked read. That is the whole rule: no speed, no time, no distance. A momentum taken again by a finger tells no end, and needs none: the card it went by is passed at the next stop. A card brought half way and let back ends on the same stop, which marks nothing.

- The first stop is the card the screen opens on, once the copy is read (`settled`), as today.
- Leaving the screen while another card is in front, before iOS told anything, counts as a stop.
- A link and « Annuler » (D12) jump: they mark the card they bring, not those between.
- « Non lue » holds: the stop where one is never marks twice. It ends when its card is stopped on again or passed. Accepted: a title seen again is read again.
- `setRead` is queued only for an event that is not read (RG-102).

### D6. The place, and the way without a swipe

The envelope leaves the native bar: « Non lue » is in the bar of the actions. In its place, one item, a text, « 3 sur 9 », « Fin » on the last card. It is quiet, always there, never over the text, and costs no room.

**Touching it opens a native menu**, « Suivante » and « Précédente ». It is for who cannot swipe: Switch Control, a keyboard, Voice Control, one hand that hurts. A menu of iOS is reached by all of them without a line of ours, and takes no room from who swipes. Each step is a stop: nothing is marked in bulk. There is no « Aller à la fin »: it would mark the whole edition read.

- `headerPlace` beside `headerMenu` (`ui/headerIcon.ts`): `label` for the text, no icon, `accessibilityLabel` « Événement 3 sur 9 ». Its `onPress` scrolls to the card with the animation of iOS; with reduced motion, without.
- It is given again at each stop, not while the finger moves: options of a screen draw the bar again.
- `StoryPager`, `hasPager` and the bar that goes down without a neighbour are removed. `Relay` is not used here.

Rejected: two small arrows in the bar (the two buttons Ghislain wants gone); a row of dots (thirty events, and no name); the place in the head of the card (it scrolls away, and says nothing on a card half brought); the actions of VoiceOver on the title alone, which a keyboard does not reach.

### D7. The bar acts, the card tells

**The bar.** `ActionBar` is a `FloatingBar` with one `Glass` and four equal columns, an icon over a short word: no glass on glass, no band, no main action in ink, since none of the four is what one is expected to do (ADR-0057 asks for one at most). `BarAction`, new in `ui/glass/`, is one column.

| Place | To do | Done | Icon, then done | Colour done |
| --- | --- | --- | --- | --- |
| 1 | Garder | Gardée | `bookmark`, `.fill` | `success` |
| 2 | Suivre | Suivie | `FOLLOW_ICON`, `.fill` | `accent` |
| 3 | Pas pour moi | Écartée | `eye.slash`, `.fill` | `text` |
| 4 | Non lue | Non lue | `envelope.badge`, `.fill` | `accent` |

- **One list of actions.** `cardActions` arranges what `storyActions` already gives, with its reasons; it decides nothing about an event by itself. The lines, their menu, VoiceOver and the bar say the same thing of the same event.
- **Never a colour alone**: the word, the filled icon and `accessibilityState.selected` say it too. « Non lue », whose word does not change, has the three others.
- **« Non lue » is done only once the card has stopped**: before, the event is unread because nobody has read it, and the button would blink at each page.
- **A place that never moves.** An action that cannot be done is in `textMuted`, stays under the same thumb, and says why. Hidden, « Pas pour moi » would come where « Suivre » was on the card before.
- **Size.** At 402 points the pill is 370 wide, a column 92. « Pas pour moi », the longest, is 82 wide in `caption` semibold at the default size, 90 one step up, 98 and 106 at the last two standard ones, where it goes on two lines and the pill grows; at 375 points a column is 86, and it goes on two lines one step sooner. Icons stay on one line, words start at the same height. Widths measured with the system font on a Mac, not on an iPhone.
- **Accessibility sizes**: four words do not hold. The actions end the card, one `Button` under the other, with the same words and states, without a bar nor a fade, as the review and the fiche do.
- **A double touch**: once an action is done, the bar takes nothing for 400 ms (`UNDO_AFTER_MS`, which leaves `useFiledMessage` for `ui/`), nor until the next card has stopped after « Pas pour moi ». Otherwise the second touch would undo the first, or dismiss an event nobody has seen.

**What says it is done.** `tick()`, the icon that fills and swells (`Swell`, which gets the time it waits, `LANDS_MS` by default, none here), and the message with « Annuler » just above the bar. « Non lue » has no message: its state says it, as the envelope did.

**The card** keeps what a button cannot say, where « Garder » and « Suivre » were:

| Event | The card says | It offers |
| --- | --- | --- |
| Not kept | « Média à garder », then « La Dune, avec sa fiche la nuit prochaine. » or « Le Cap, sans fiche : son site refuse l'IA. » | « Autre média », with several |
| Kept, or already there | « Gardée » and where its item is, or « Déjà dans ta bibliothèque » | « Ouvrir » |
| Not followed | Nothing | |
| Cannot be followed | « Pas de suivi possible : ses médias refusent l'IA. » | |
| Ten followed, once « Suivre » was touched | « Tu suis déjà 10 nouvelles. Arrête-en une pour suivre celle-ci. » | « Voir les nouvelles suivies » |
| Followed | « Suivie » and since when, or that it waits | |

- So RG-125 holds: the medium is named before the gesture, on the card, in the hint of the button for VoiceOver, and in the message after. The medium chosen is held by `StoryCards`, by event, not by the card, which may leave the three that are drawn.
- « Annuler » beside « Gardée » and « Ne plus suivre » beside « Suivie » go: the same touch in the bar does it, by the same path (`useUndoKeep`, `useFollow`), with the same refusals. `KeepRow` and `FollowRow` lose their buttons, their gesture and the focus that followed it.
- **In link only**: the bar says « Garder », as for any event; « Garder le lien » does not fit a column. The card says before what is lost, VoiceOver reads « Garder le lien », and the message says « Gardée : Le Cap, sans fiche. ».

### D8. The last card

- `EndCard` takes its words from `morningTexts`, as the list. « J'ai terminé » when the edition is the one Aujourd'hui shows and is not read (`useEditionOfDay`), « Revenir à la liste » otherwise, a new text of `features/edition/texts.ts`.
- « J'ai terminé » calls `useFinishEdition`, then `router.back()`. `MorningEdition` already folds an edition read elsewhere and brings the page back to its top without animation, under the cards here. A write that fails leaves it to read, as now.
- **VoiceOver** then goes to « Édition du matin lue »: `cardInFront` says that the edition was finished here, and `MorningEdition` takes the focus when the page is shown.
- The mascot falls asleep as the button is touched, while the screen closes.
- No bar there: nothing to keep, to follow nor to dismiss. It goes down with its fade (`gone`), as at the end of the review.
- The card is the water of `EDITION_SEA`, the teal of the accent in light (`#2F6F6D`), the near sea of a dark morning in dark (`#214345`): ivory on them is at 5.2:1 and 9.6:1. **Its words rise with the sea**, in one block: ivory is never over the surface of the card, at any place of the finger. The button takes `ground="dark"`.

### D9. The line that grows

- `StoryRow` gives `opens` to its `ContextMenu` instead of its own `onPress`: the same brick as a card of « À lire », proved with a menu, a swipe and a zoom at once (CTO, Q1). « Ouvrir » keeps the push.
- **Into the head, not into the whole screen.** CTO kept the push for a line because « a thin row stretched to a screen is poor ». `Link.AppleZoomTarget` around the head of the card opened, and of that one only, lines the row up with the head: a wide and low shape becomes a wide and low shape, and the rest of the card opens under it. For the event that leads, the band becomes the head, with the same curves. One line to remove if it looks worse than without. expo-router keeps a single native child of the target and drops the others with a mere warning in the console, and React Native hoists the children of a view that forms no stacking context, a coloured one included (`ViewShadowNode.cpp`, `formsStackingContext`): the head came out empty on the simulator. So `ui/ZoomTarget` wraps what it is given in a view that is not `collapsable`. expo-router does ask for it, with `collapsableChildren={false}` on its own view, but `expo-modules-core` 58.2.4 reads that prop the wrong way round (`ExpoViewShadowNode.h`): the wrapper can go once that is fixed.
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

- `cardInFront.ts`, a module with a subscription, as `features/review/passedEvents.ts`: the line touched (none after a push), whether the cards grew from it, the card in front, the one stopped on, and whether the edition was finished here. A route has no result to give back. **One state for each edition** (`made_at`): the widget may open the cards of one over those of another. It is kept once the screen of the cards is gone for the app, for iOS asks for the source of the zoom only after that: it is forgotten when the list is back (`transitionEnd`), 1.5 s later if iOS does not tell, and at once when the list goes with its cards or is not under them.
- **The source.** `Opening` (`ui/zoom.ts`) gets `aims?: boolean`, true by default. False, the link stays and its `Link.Trigger` is no longer a source. `StoryRow` gives false when it is the line touched and is not in front. A line reads one boolean of the module: one line is drawn again, not thirty. It follows *in front*, not *stopped*, so that a screen closed in the middle of a swipe is right too.
- **The list.** At each stop, and as the cards are left, whatever they were on their way to, `EditionView` measures the line in the content of its page and asks the page to bring it (`bring`, given by `TodayScreen` and `PastEditionScreen`): the middle of the visible area, held within the page, `animated: false`, after `settle()` for what waits to enter. For the line touched, the height it had on the screen at the touch, not the old offset: an unfolded section may have moved it. It keeps its place at the opening; opened by a link or by « Ouvrir », the first card brings the list too, once it covers the page. For the last card, the end of the edition; for an event dismissed, which has no line, nothing. A list that is no longer that edition is left alone.
- **The fold.** `EditionSection` takes `whole` when the card stopped on is one it folds.
- **The settling.** `Landing` is split: `Settling`, the view that settles and its outline, told by a count, and `Landing` around it, whose three callers do not change. Each line is in a `Settling`. The watch is one for the list: `EditionView` mounts `LandingWatch` from the touch to the return, and gives the settling and the focus of VoiceOver to the line of the event read last. None after a push, on an event dismissed, on the last card, or with reduced motion. The lines are opaque and would hide the outline of the one that settles: the line of the card in front is raised over them (`zIndex`), only while the cards cover the page, and stays so until the next cards do. React Native takes the native view out and puts it back to raise it, which would cut a long press, a swipe or the zoom.

### D11. The look of a card

- Surface, hairline edge and `radius.card` of the theme, **flat**: `ink-relief` raises what opens something on a page, and keeps a card of the review flat. Three large shadows under three views that change size would cost for nothing.
- From under the bar to the bottom of the screen, behind `PageFade` and the pill, as every page that is read.
- **The head** scrolls with the card. Ground by section, the same in both themes, as `LeadBand`: teal `#2F6F6D` (« Tu suis », ivory at 5.2:1), ink `#1C232B` (« Actualités », 14.2:1), slate `#53616B` (« Ta veille », 5.7:1). Curves in ivory (`InkPattern`, `storyKey`), **above** the texts and not under them: over ivory curves, an ivory title would lose its contrast. Then the overline and the whole title in ivory, then `InkLine`. « Majeur » and « Important » lose their colour there and keep their word, which is what says it.
- **The foot**, under the media: a low wave and the mascot reading, above the room of the bar.
- `useReveal`, which brings the list of the media under the bar once a tag is touched, scrolls the card and no longer the screen: its frame starts under the bar, so the height of the bar leaves the sum.

### D12. « Annuler » carries what it undoes

Today `useStoryActions` undoes with the latest state of its line (`undoBy`, a ref), and « Ne plus garder » asked while the capture is on its way waits in an effect. Both suppose that the line is still there, and still the same event. In the cards, the event in front changes under the message, and the screen may be left before it goes.

So each « Annuler » is given what it undoes when the action is done: the address for a keeping, the event for a follow, the event and its state for a mark, as today. A follow is found again at the touch, by the place of its event, never by the identifier it was made with: when the other iPhone had followed first, the server answers with its follow and ours is dropped. Undoing a keeping reads the page again at the touch (`useKeeping().pageOf`, over `keptPages`), and waits for an answer on its way through the subscription of the engine. The ref and the effect go: one hook for the card in front, and the lines gain the same.

`useStoryActions`, which makes the message, tells the cards which event « Annuler » was touched for, and they bring it in front: otherwise nothing on the screen would show it. Once the screen is left, only the undoing is done.

Rejected: a hidden component for each event acted on (it dies with the screen); taking the message away with the screen (keeping, then leaving, then changing one's mind is what « Annuler » is for).

### D13. The movements

`transform` and `opacity` only. All that follows the finger reads one shared value, the offset of the cards in places (`useScrollOffset`, which gives `x`, `react-native-reanimated/src/hook/useScrollOffset.native.ts:48`).

| What | When | Brick | Values |
| --- | --- | --- | --- |
| The line grows into the card, and back | Touch, closing | `useZoom` | Those of iOS |
| The parts of an unread event enter | Once, for the card on which the screen opens; as it grows | `EntranceScope`, first reading | 24 points, 400 ms, 60 ms apart |
| A neighbour comes in front | With the finger | new, `ui/motion/useCardPlace.ts` | Scale 0.95 → 1 |
| The curves of its head glide | With the finger | same, on `glide` of `InkPattern` | 24 points for a card |
| The curves leave more slowly than the text | Scroll of the card | `useParallax` | A quarter |
| Another card in front | Under the finger only | `tick()` | One light vibration, half way |
| An action done | Its touch | `tick()`, `Swell` around its icon | One light vibration, 12 % larger then back |
| « Pas pour moi » brings the next card | Its touch | the animated scroll of iOS | No vibration but that of the action |
| The bar goes down, or comes back | The last card in front | `gone` of `FloatingBar` and `PageFade` | Those of the review |
| The mascot goes under the water, or comes out | With the finger | `useCardPlace` | First half of the way for the one that leaves, second half for the one that comes: never two |
| The sea of the last card rises, its words with it | With the finger | `useCardPlace` | From the lower third to its place |
| The mascot reads, then sleeps; the water drifts | On the card in front, a minute at most | `useAmbient`, `Wave`, `Mascot` | As in the scene |
| The line settles, its outline leaves | Return after a zoom | `Settling` | 300 ms, 620 ms |
| The sea at the end of the list rises | With the scroll of the page, from when it comes in at the bottom | `useGlide`, with its own share | 40 points at most, in a room above the words |

**Swiped cards have no entrance**: their text is under the finger from the edge of the screen, and would vanish to come back. No other vibration: Ghislain's audit wants the notch between two cards and the one of what is filed, which is that of the bar.

**Reduced motion**: a push, a menu and « Pas pour moi » that jump, scale 1, no icon that swells, curves and seas at their place, no settling; one mascot, on the card in front, still. The finger still slides the cards: it is their place, not a decoration.

### D14. VoiceOver and text sizes

- The cards that are not in front are hidden from VoiceOver (`accessibilityElementsHidden`), as the pages of « Pas à pas ».
- The title is a header with the actions « Suivante » and « Précédente », « Fin » on the last event. The place is an item of iOS, with its menu.
- An action keeps the focus: its label changes under it, « Gardée », then the title. Its hint is what a touch does (« La Dune, avec sa fiche la nuit prochaine. », « La suite, les matins où il y a du nouveau. », « Ne plus garder ») or why it cannot. After « Pas pour moi », the focus goes to the title of the next card.
- After any change of card, `focusLater` on the title of the one in front, also after a swipe of three fingers: the card that was read has just been hidden, and iOS would look for another place.
- At the accessibility sizes: no edge of the neighbours, no curves, no foot, no mascot, no bar; the actions end the card.

### D15. The wave leaves the scene

`features/today/scene/Wave.tsx` moves to `ui/art/Wave.tsx` with its test, and `Look`, `ON_WATER`, `WATER` to `ui/art/water.ts`: `features/today` draws the edition, which must not import its scene back. `moments.ts` keeps its colours and gives these names on, so what else imports it does not change; `TodayScene`, `sceneSizes` and the test change one line. `EditionEnd`, new in `features/edition/`, draws the sea at the end of the list, with the words of today and, when the edition is to read, « J'ai terminé », which comes from `MorningEdition` with what it does. **The words do not move, and the lowest place of the wave is above them**: they are on water wherever the page stops, even when it is too short to bring the sea to its highest. The waves there do not drift: the swimmer of the ink thread is already alive on that page, and nothing else may move by itself.

The check mark of the end goes with the sea, which takes its place: it is a decoration that says nothing the words do not.

## Rules to write

In `docs/metier.md`, in French, at the start of group 2, each followed by *(Retouchée le 26 décembre 2026 avec Ghislain : les cartes se tournent au doigt, leurs actions sont dans une barre en bas.)*, or, for RG-123, *(… : une carte passée est lue.)*. The ideas are Ghislain's answers of that day; the words are ours.

**RG-122**, two places:

- « Les événements de l'édition y sont côte à côte […] ni n'écarte rien. » becomes: « Les événements de l'édition y sont côte à côte, dans son ordre, sans les écartés : on balaie pour passer au suivant ou revenir au précédent, comme les pages d'un livre, et la dernière carte est la fin de l'édition. Balayer marque lu (RG-123), mais ne garde, ne suit ni n'écarte rien. La place de la carte, « 3 sur 9 », ouvre un menu qui mène aux mêmes voisins, pour qui ne balaie pas. En bas, une barre porte les actions de la carte de devant : « Garder » (RG-125), « Suivre » (RG-128), « Pas pour moi » (RG-133) et « Non lue » (RG-123) ; chacune montre si elle est faite, et le même toucher la défait. »
- in what the card gives, « « Garder » (RG-125), « Suivre » dessous (RG-128) ; » becomes: « le média dont l'article serait gardé, ou l'élément qu'il est devenu (RG-125), et si l'événement est suivi (RG-128) ; »

**RG-123**, its first sentence becomes: « Un événement est lu dès que sa carte s'arrête devant (RG-122), la première comprise, ou qu'on la passe, même vite : parfois, le titre suffit. Une carte seulement aperçue au bord, ou amenée à moitié puis relâchée, reste non lue. Un geste ou le menu de sa ligne (RG-134) le marquent lu ou non lu ; « Non lue », dans la barre de sa carte, le remet non lu, jusqu'à ce qu'on y revienne ou qu'on la repasse. »

**RG-125**, four places:

- « Sur l'écran d'un événement, ou par un geste (RG-134), « Garder » fait » becomes: « Dans la barre de la carte d'un événement (RG-122), ou par un geste (RG-134), « Garder » fait »
- « son média est nommé avant le geste, et l'utilisateur peut en choisir un autre. Par un glissé […] sur l'écran de l'événement. » becomes: « la carte nomme son média avant le geste, et permet d'en choisir un autre, que la barre garde alors. Par un glissé ou l'appui long (RG-134), Hippo garde l'article proposé. Dans tous les cas, un message nomme juste après le média gardé et dit s'il aura une fiche, avec « Annuler ». »
- « sans fiche, ce qui est dit avant le geste. » becomes: « sans fiche, ce que la carte dit avant le geste, et le message après. »
- « « Annuler » retire l'élément sans confirmation » becomes: « « Annuler », ou toucher « Gardée » dans la barre, retire l'élément sans confirmation »

**RG-128**, three places:

- « Sur l'écran d'un événement, sous « Garder », ou par un geste (RG-134), » becomes: « Dans la barre de la carte d'un événement (RG-122), ou par un geste (RG-134), »
- « l'événement le dit. » becomes: « sa carte le dit. »
- « « Ne plus suivre », sans confirmation, depuis l'événement ou depuis son fil, l'arrête. » becomes: « Toucher « Suivie » dans la barre de sa carte, ou « Ne plus suivre » depuis sa ligne ou depuis son fil, l'arrête sans confirmation. »

**RG-133**, after « et chacun se remet. », add: « Depuis la barre de sa carte (RG-122), la carte suivante vient devant ; l'événement écarté garde la sienne, marquée « Écartée », jusqu'à ce qu'on ferme les cartes, et le même bouton le remet. »

**Not changed**: RG-134 (« l'écran de l'événement aussi » gives every action, still true), RG-129 and RG-136 (a title opens the screen of the event, which marks it read), RG-124, RG-137. ADR-0057 holds: one bar, one glass, at most one main action.

Other texts that name the place of these buttons, corrected by the group that moves them: `docs/spec-v1.md` (« L'écran de l'événement », « Garder », « Suivre », « L'écran d'une suite », « Message »), `docs/glossary.md` (« Écran de l'événement », « Carte d'un événement », « Devant », « Garder »), `docs/dev/conventions-app.md` (« Garder une nouvelle », « Suivre une nouvelle », the route of an event, « Une seule liste d'actions »), `docs/backlog.md` (E10-15). The « Purpose » of `openspec/specs/follow-screens` says « under « Garder » »: a delta cannot change it, so it is corrected when the change is archived. `news-keeping` and `news-following` need no delta: they name the lines and the server, not the place of a button. `edition-gestures` has one for a message only: without network it named neither the medium nor the fiche, which RG-125 asks « dans tous les cas ».

## Vocabulary

For `docs/glossary.md`, with the skill `domain-modeling`:

| Term | In the code | Meaning |
| --- | --- | --- |
| Carte d'un événement | `StoryCard` | An event in the **écran de l'événement**: what it says, not its actions. Not a **fiche**, nor a card of the review |
| Devant | `front` | The card nearest to its place, the one the bar acts on |
| Barre d'actions (d'un événement) | `ActionBar`, `cardActions` | The bar at the bottom: « Garder », « Suivre », « Pas pour moi », « Non lue » for the card in front |
| Carte de fin | `EndCard` | The last card, the end of the edition |

« Écran de l'événement » stays, completed. In French texts « deck » and « paquet » are not used: E10-16 may take « paquet » for « À lire ».

## Order

1. The rules, the names, what moves without changing (D3, D9, D15): `make check` green, nothing seen. Done.
2. The cards, by a push: the swipe and what makes an event read. The bar of today, the envelope and the buttons of the page stay meanwhile, on the card in front.
3. The bar of actions: « Annuler » first (D12), then the place and its menu, then the bar; the buttons leave the card, the envelope and the two arrows leave. « Pas pour moi » brings the next card; on the last event it still closes.
4. The last card, with « Fin » and the bar that goes down.
5. The opening.
6. The return.
7. The look and the movements of a card.
8. The sea at the end of the list.

The numbers are those of `tasks.md`. Each group is a commit that leaves `make check` green. The rules are written all at once at the start of group 2; those of the bar are true from group 3 on. `StoryRow` is imported by `EditionSection` and `FollowedSection`, `EditionView` by `MorningEdition` and `PastEditionScreen` (`graphify affected`, graph of the main checkout, 25 December 2026): the whole reach is the edition, but for the bricks of `ui/`, which only gain a default.

## Tests

| Jest | The simulator only |
| --- | --- |
| The cards, their order, which are whole, which is in front, stopped or passed, from the events of the scroll view as `turnPage` plays them | The swipe itself, one card at a time, on a card that scrolls |
| What is read, queued, never queued, for each way to pass a card | The pull that closes a card inside a horizontal scroll view; the left edge |
| What grew, from which line, whether that line is still its source: `fakeZoom` learns `aims` | The line that becomes the head; the return to the middle over the right line |
| Where the list is asked to go: `scrollCommands`, with places given to the lines | That iOS scrolls a page that is covered |
| The scale, the glide, the seas, the mascot for an offset: the real engine, `followNativeScroll` extended to `x` | That it is fluid, and calm |
| What moves by itself: `moving()` names it on a card and on the last one, and is the same as today on Aujourd'hui | |
| The focus asked for, what is hidden from VoiceOver | Where VoiceOver really lands |
| The four actions of a card for each state, their labels and hints, the vibration, what a second touch does | That the four words hold at every standard size, and that the pill looks clean over a text |
| What the native bar is given: its text, its menu | That a text without an icon opens its menu, and its look |
| Contrast of each action on the plain surface, of each head, of the last card and of the end of the list, both themes | |

Scenarios of today that must pass untouched but for how a card is reached: the tags, the media, the links, a next step. Those of « Garder » and « Suivre » say the same of the server, the queue and the texts; what is touched to undo changes. Every test of the lines (`gestures.test.tsx`, `undoKeep.test.tsx` but for its button) passes as it is through D12. `turnTo`, a helper beside `turnPage`, swipes to a card and tells the end of the scroll.

## Risks

| Risk | If it shows | Way back |
| --- | --- | --- |
| The pull that closes and the scroll of a card fight, nested in a horizontal scroll view (seen on the simulator: a pull closes; a flick bounces instead, on a fiche too) | A card that scrolls when pulled, or closes when scrolled | `<ClosesFromEdge />`, one line: the left edge and the button close |
| A line is a poor source, even into the head (**unverified**; its ground is see-through) | A blurred or stretched text as it grows | Without `AppleZoomTarget`; then a ground to the line; then `opens` removed: the push of today, and D10 keeps its list |
| `scrollTo` on a page out of the window is not kept (**unverified**: React Native sets the offset whatever the window, `RCTScrollViewComponentView.mm:1026-1043`, iOS may set it again) | The list is where it was | Ask again at `transitionStart` of the return |
| The source taken away then given back while covered is not found again (**unverified**) | The first event closes to the middle after a swipe and back | Accepted: never wrong |
| A quick thumb passes events it did not mean to, now read | Titles in grey that were not read | « Non lue », or the swipe of the line. The rule is Ghislain's |
| A native item of text looks heavier than « discreet » (**unverified**) | A capsule of glass that weighs | `hidesSharedBackground`, one line |
| The words of the bar over a busy text, in real glass (**unverified**: a test sees the plain surface only) | A word hard to read | `textMuted` never on what can be done; then the plain surface for this bar |
| The menu that closes gives the focus of VoiceOver back to the place (**unverified**) | The new title is not read | The place is read, « Événement 4 sur 9 »; accepted |
| Three cards are heavy on the iPhone | A swipe that catches | Neighbours drawn at the first finger only; then without scale |
| The height of the bar is first guessed some 15 points short (`conventions-app.md`) | The cards go down by as much as the screen opens | The height of the last screen measured |

## Left to E10-16

« Nouvelles suivies » and « Ta veille » made again, the links under the edition as tiles, « À lire » as a pile, the card of a proposal, « À jour ». The thread of a followed event keeps its page. What it can take from here: `StoryCards` knows nothing of an edition but its cards, `Settling`, `ui/art/Wave`.

## Migration Plan

Nothing to migrate, neither on the server nor on the iPhone. The app is not rebuilt natively.

## Open Questions

None. The two of the first framing were answered by Ghislain on 26 December 2026 (`proposal.md`, « Decided by Ghislain »).
