# Design

## Context

`proposal.md` says what changes and why; the deltas say what is seen. Three cards already open by the zoom of iOS (`ui/ZoomLink`: `ResumeCard`, `DiveCard`, `ReviewCard`). The mock-up asks for the others, for a landing and for neighbours that make room.

App only: `ui/`, `ui/motion/`, `features/today`, `features/library`, `features/fiche`, `testing/`. No operation of `api/openapi.yaml`, no migration, no prompt nor fiche schema, no dependency. No request is added and none changes: `user_id` (RG-90), private items (RG-12) and the AI budget (RG-81) are on no path touched, so nothing new has to be proved about them.

Versions read: expo-router 58.1.2, react-native-screens 4.31.0, React Native 0.88.2, Reanimated 4.7.1. Paths under `node_modules/` are those of `app/`.

### What is known of the zoom

| Fact | Source |
| --- | --- |
| The source is a mounted component, with an identifier of its own. Unmounted, it is no longer registered. | `expo-router/ios/LinkPreview/LinkZoomTransition.swift:27-43`, `:171`, `:186` |
| Without a source, UIKit goes back to the centre of the screen. | https://github.com/expo/expo/issues/50690 (iOS 26.5 and 27.0), https://douglashill.co/zoom-transitions/; not in Apple's documentation |
| A menu and a zoom can share a link: `Link.Trigger withAppleZoom`. | `expo-router/build/link/elements.js`, `LinkTrigger`; never tried in this app |
| The handler of the link runs before it navigates, and `preventDefault` stops it. | `expo-router/build/link/useLinkToPathProps.js:55-81` |
| Where a closing gesture may start can be bounded; without a zoom the hook does nothing. | `expo-router/build/link/zoom/usePreventZoomTransitionDismissal.ios.js:45-71` |
| The screen below hears `transitionStart` when a closing starts, a pull included, and nothing more if the pull is called off. | `react-native-screens/ios/RNSScreen.mm:1614-1712`, `expo-router/build/react-navigation/native-stack/views/NativeStackView.native.js:413-431` |
| After a zoom closes, the screen stops moving about 0.6 s before JavaScript hears of it. A touch meanwhile reaches JavaScript, navigates over a stale state, and is lost (0 of 5, against 5 of 5 after a push). | https://github.com/expo/expo/issues/42797, measured on react-native-screens 4.31.0, iOS 27.2 simulator; fix not merged: https://github.com/software-mansion/react-native-screens/pull/4711 |

The last line corrects the design of `touch-and-depth`, which planned the settling « at `transitionEnd` »: it would come half a second after the card has landed.

## Goals

One brick for every card; nothing decided by a guess on how iOS behaves; each part can be dropped alone after the trial.

## The trial (task 1)

Done on 25 December 2026, iPhone 18 Pro simulator, iOS 27.2, on a patch thrown away: `ItemCard`, `ForgottenBlock` and `CategoryTile` on a zoom, the neighbours and the settling in their simplest form, a trace of the transition events and of the progress. Looked at frame by frame on a Release build; the times come from the trace of a development build. Every part is kept; three things were not as expected (Q3, Q6, Q9), each with its answer below.

| # | Question | Answer | What follows |
| --- | --- | --- | --- |
| Q1 | On a card of « À lire » with its menu: does a touch grow the fiche, a long press show the menu, a swipe and the two buttons do what they do today? | Yes, all four, and a swipe called off comes back. | D2 |
| Q2 | Opened from « À lire » and closed by the button, the edge and a pull: does the fiche shrink calmly to the middle, without a flash or a jump? | Yes. During a gesture called off, iOS keeps the glass of the bar grey for about a second, then restores it. | D3 |
| Q3 | As the card grows, is its place free of an empty frame or a shadow left alone? | **Not at first.** The item becomes « En cours » as the fiche mounts, so Aujourd'hui was drawn again under a card still see-through: the card collapsed, « Reprendre la lecture » came in and pushed the page. Clean once the page keeps what it shows until the fiche covers it. The shadow is no trouble. | D3, « The page keeps still » |
| Q4 | On the page of a category opened from its tile: does a pull from the middle sync, the left edge close, and are the bar and its colour whole, also after a closing called off? | Yes to all. | D4 |
| Q5 | Are the neighbours seen making room, and coming back, while the page grows and shrinks? | Seen parting. After a gesture they are back at rest before they are seen. | D6 |
| Q6 | Does the progress reach 1 as the card lands, by the button, the edge and a pull, and stay below 1 when a pull is called off? | By the button, yes: 390 ms after `transitionStart`, while `transitionEnd` comes some 430 ms later still. **By the edge, no**: the progress follows the finger, then runs to 1 in under 20 ms when it is let go, and the card flies for another quarter of a second. By a pull, it stays at 0 under the finger, then runs as by the button. Called off, it stays below 1. | D5, two cases |
| Q7 | A second card touched as soon as the first is back: does it open, once, with the touch kept (D7), without a jump? | Yes: a touch 400 ms after `transitionStart` was kept, and opened at the focus. Earlier, while UIKit moves the card, no touch reaches the app. | D7 |
| Q8 | Does the first screen that arrives inside a growing card read as one movement? | Yes. | D8 |
| Q9 | Do the tabs come back after a closing without a jump of the page? | **Late**: 0.9 to 1 s after the start. Asked back at `transitionStart {closing: true}`, they show over a fiche that is only being pulled. Good once the progress has gone far enough: they fade in as the finger lets go, and a pull called off shows none (seen at 0.5 by the button and a pull, at 0.9 by the edge; 0.9 is kept). | D10 |

## Decisions

### D1. What grows, and what keeps the push

| Opens by growing | Keeps the push | Why the push |
| --- | --- | --- |
| Cards of « À lire », large and small; « Remonté à la surface » (new) | Rows of a list, « Tout <name> », types, tags, roots drawn as rows at the accessibility sizes | A thin row stretched to a screen is poor (Hill, above), and a list is gone through a hundred times |
| The tile of a category without subcategory (new) | A tile that unfolds | A touch unfolds it, it opens nothing (RG-131) |
| « Reprendre la lecture », « Plonger », the review (already) | The accesses, « Tout voir » | They open a list, not themselves |
| | « Ouvrir » of a menu, « Reprendre » of the scene, links, the notification | No card under the finger |
| | An event of the edition | `StoryRow` is a row until E10-15 |

With reduced motion, and before iOS 18, everything is a push: expo-router 58.1.2 does not look at the version, and would take the gesture from the left edge away on a page that no zoom opened. Decided by the app, since what UIKit does with a zoom then is unverified.

### D2. One brick

- `ui/zoom.ts`, new: `useZoom(href)` tells whether what opens grows (`!useReducedMotion()`, the one line that makes every opening a push again), adds `opened: 'zoom'` to the parameters when it does, and gives the `onPress` of D7. Callers no longer write `opened` themselves.
- `ui/ZoomLink` takes it; its three callers change only there.
- `ui/ContextMenu` gets `opens?: { href: Href; ready?: () => void }`. Without it, nothing changes: the navigation is prevented and the row's own `onPress` decides. With it, the link goes to `href`, on `Link.Trigger withAppleZoom` when it grows. `ready` runs just before the opening, whichever way it is made.
- `onGrow`, beside `ready`, runs only when the screen grows from the card: never for a push, a touch that was kept (D7) included. The neighbours leave by it (D6). A `Landing` around the card is told the same way, by its context, with nothing to pass (D5).
- `ContextMenu` with no action returns its child alone: with `opens`, it returns a `ZoomLink`.
- **Each source is keyed by its item**, in `ResumeCard` and `ForgottenBlock` as in the lists. The identifier follows the component: without a key, a fiche shrinks into the card of the item that took the place, which « Reprendre la lecture » can do today.

Rejected: `Link.AppleZoom` in each card (ten montages); `Link.AppleZoomTarget` on the cover of the fiche, to line up the pictures (one more alpha API; may come with `living-fiche`).

### D3. A card that has gone: the fiche closes to the middle

Opening an item to read makes it « En cours » (RG-75). It leaves « À lire » (RG-100) or « Remonté à la surface » (RG-151) and takes « Reprendre la lecture » (RG-101) while its fiche covers the page. Its card no longer exists when the fiche closes.

| Way | Gain | Cost |
| --- | --- | --- |
| Push of today | Nothing to do | The cards touched most are those that do not open as chosen |
| **Grow, then close to the middle** | The opening chosen; no rule touched, no code to hold anything; the page is ready before it is seen, so nothing moves under the eyes | The return says nothing of where the item went |
| Card kept until the return | The full round trip of the mock-up | All of Aujourd'hui must be frozen, not one card: « Reprendre la lecture » changes above and pushes the page. Then the card settles and vanishes at once, and the page jumps |
| Card kept until Aujourd'hui is left | The round trip, without the jump | An item « En cours » under « À lire »: against RG-100, so a rule to decide with Ghislain |

**Recommended: the second.** It is the only one that gives the opening without a rule or a jump. The last is written here for the day he misses the return; it is not to be built without him.

**The page keeps still while a card grows** (Q3). `ui/useStillWhileOpening.ts`: as soon as another screen is above it in its own stack, the screen below goes on showing the value it showed; it takes the new one at the `transitionEnd` that covers it (`closing`: the end of a return may come late, once the next card is touched), when it is on top again, and after 1.5 s in any case, since iOS may tell nothing. Another tab or a sheet holds nothing (the trial held at every `blur`): no card grows from the page then, and « Rien à lire » would show for a second while the copy is being read. `TodayScreen` passes the result of `useToday` through it, and `DiveScreen` that of `useStops`, whose card would say « en cours » as it grows. Nothing is written nor delayed in the copy: only the drawing waits, under a screen that is covering it.

### D4. The tile and its page

- `CategoryTile` gives `opens` when the category does not unfold: `href: '/list'`, and `ready` puts the scope (`useListPage().open`), as `useOpenLibrary` does first. That hook also empties the stack; from the shelves there is nothing above them to empty. The function lives in `openLibrary.ts`, which stays the only way to a list.
- The page of a list calls `usePreventZoomTransitionDismissal` with `unstable_dismissalBoundsRect: { maxX: 32 }`, through `<ClosesFromEdge />` in `ui/zoom.ts`. The hook gives up at the first drawing (`hasEnabler` is false then, and missing from what runs its effect again, `usePreventZoomTransitionDismissal.ios.js:45`, `:84`): the bounds are given one frame later. A closing then starts from the left edge only, and a pull is left to the refresh (ADR-0018, `library`). Opened by a push, the hook does nothing.
- **A leaf, not a hook of the screen.** This hook and `useTransitionProgress` read a context that is another object at each drawing: a screen that also gives options to its native bar (`Stack.Screen`, `Stack.SearchBar`) would draw itself without end. The same holds for D5 and D10.
- The tabs stay on that page, as today: `useWithoutTabs` is for where one reads.

Rejected: refreshing by the button only on that page, which would take a gesture away from him.

### D5. The card that settles

- `ui/motion/Landing`, a view around the link and outside its source, with an optional `style` for the place it takes over (`DiveCard`, the tile). `movements.ts` gets `settle` (300 ms: 1 → 0.982 → 1, a small shock then a soft return, as on the mock-up. It plays the OUT curve once over the 300 ms, while Reanimated plays it at each step: the bend is at 13 %, where OUT is halfway, with a straight line before it) and `ring` (620 ms: opacity 0.55 → 0, 22 points wider and higher).
- It is armed when its card opens something by growing, and plays once at the landing, told by the progress of the transition (`useTransitionProgress`, native side `RNSScreen.mm:1935-1990`) after a `transitionStart {closing: false}`:
  - the progress passes 0.999, having been under 0.5 since that start: the card has landed;
  - but if it was still under 0.9 less than 120 ms before, a finger has just let go and the card still flies: the settling waits 240 ms;
  - `transitionEnd {closing: false}` plays it if nothing did before.
- **Only the screen the card opened can settle it.** The page is found again in many other ways: from under a `Modal`, from another tab, or at once from a screen further. `ui/motion/LandingWatch`, a leaf mounted from the touch to the end of the return, keeps the first route opened over the page, and settles the card only if that route is the one on top when it goes. The next card touched meanwhile, or a fiche taken away while another tab is shown, settles nothing.
- Nothing settles either once the link of the card has gone, since iOS then closes to the middle, nor once reduced motion is turned on while the screen is open.
- The progress is read in one place, `ui/motion/useTransitionValues.ts`, null outside a native stack: a test puts its own values there.
- The ring is one bordered view, mounted while it plays only, under `DECORATION`, without touches. `transform` and `opacity` only; its scale comes from the size laid out. In the ink of the theme, but ivory (`ON_DIVE`) on the water of « Plonger », dark in both themes.
- Used by `ResumeCard`, `DiveCard`, `CategoryTile`. Not by `ItemCard` nor `ForgottenBlock`, whose card has gone, nor by `ReviewCard`, which flies away (`useDeck`, `usePassedInFiche`).
- **VoiceOver**: at `transitionEnd`, `focusLater` on the card that opened, only after an opening that grew from it. After a push, or when that card has gone, today's behaviour is kept (`useLineFocus`). Where iOS puts the focus by itself is unverified, and the simulator does not tell.
- **Known limit**: a finger that holds the page beyond 90 % for more than 120 ms, then lets go, is taken for the button. The card settles about 240 ms early, while the screen still flies. Accepted: nothing stays pressed nor outlined.

### D6. The neighbours

- `ui/motion/parting.ts`, where all movement lives (ADR-0051): `useParting(lines)`, one shared value from 0 to 1 for the shelves, and the category of the tile touched. Pure `placeOf(lines, id)` gives where that tile is now, and pure `partingOf(part, touched)` the way each goes: the tile beside, 28 points to its side; a line above or below, 34 points up or down, a quarter less for each line further; opacity 0.25. `movements.ts` gets `aside` (460 ms).
- `ui/motion/Parted`, a view with one animated style: one for each line, each panel under it, and each place on a line. The tile touched never moves: it is the source, and UIKit reads its place at the return.
- **The tile is kept by its category, not by its place**: a sync can put another before it, or take it away, while its page is open. Its neighbours are then the new ones; without it, everything is at its place.
- They leave at the touch (`onGrow`, D2), and come back at `transitionStart {closing: false}`, so also when a pull starts and is called off: they are then at rest under the page, where nobody sees them.
- **Never left apart**: put at rest at the focus, and one second after the touch if the shelves still have the focus (the page did not open). At rest is the state drawn first. **Not at `transitionEnd`**: it adds nothing to the focus, and may come once the next tile is touched, whose neighbours it would bring back.
- **Reduced motion** is the setting of now (`ui/useReducedMotion`), not the one Reanimated read at the launch: turned on while a page is open, it puts them at rest at once.
- The OUT curve. What the touched line unfolds goes down with the lines below. At the focus, they come back by the same movement, never at once.
- Interrupted, the value starts from where it is (`withTiming` on the same shared value).

### D7. A touch right after a return

In `useZoom`, for a card and a tile alike. At a press:

1. The screen has the focus: the link goes.
2. It has not, and the last it heard is `transitionStart {closing: false}`: it is coming back. The navigation is prevented, and the opening is kept in one slot for the whole app, which the next touch replaces. At `focus`, it is made by `router.navigate`: a push, since only a press of the link can grow.
3. It has not, otherwise: a second press while the screen opens. Prevented, as `useOpenLibrary` does with `over`.

The slot is emptied when it is used, when another tab or a sheet is shown first (the `blur` of the navigators around: the page itself has no focus to lose then), when a new return starts, and after 1.5 s: a return called off, or something opened over it, would otherwise leave a card to open by itself much later. A `blur` of the page ends « coming back ». Rows keep today's behaviour: a push has no such delay, but a row touched after a zoom closes would be lost too; from Aujourd'hui and the shelves, what is touched next is mostly a card.

Rejected: patching react-native-screens with the open pull request (a patch of a native library to carry at each version). When it is merged, step 2 no longer happens by itself.

### D8. The fiche that arrives

`plays` loses `!zoomed` (`FicheScreen.tsx:361`), so only the review keeps a first screen at its place. Otherwise the arrival of `fiche-redesign` would nearly disappear: a fiche never read is mostly opened from « À lire ». `coverStretches` keeps it (`:368`): under a zoom, a pull closes the fiche.

### D9. What jest proves, and what it cannot

| Jest | The simulator only |
| --- | --- |
| Which touch grows and which pushes, the screen and the tab reached, `ready` before the opening | The zoom itself, its calm, the bars |
| Menu, swipe, buttons, double press, touch kept, last one alone | That UIKit lets these gestures live together |
| Settling, ring and neighbours given to the engine, once, and their nets by `transitionEnd` and timers | That the times read in the trial are those of iOS |
| Reduced motion, labels, the focus asked for | Where VoiceOver really is: neither (daily use) |

`renderApp` replaces the two bricks, which draw nothing natively. Its doubles call the real `useZoom` and note how each screen was opened; `startReturn()` fires `onWillAppear` on the screen below, `endReturn()` `onDismissed` then `onAppear`. The progress of a real transition cannot be fired: a native `Animated.event` never writes its values in jest. Tests of D5 and D10 put an `Animated.Value` in their place (`useTransitionValues`) and set them.

### D10. The tabs come back with the closing

The tabs come back when the screen below has the focus, which iOS tells late after a zoom (Q9). In `FicheScreen`, a leaf watches the closing: once `transitionStart {closing: true}` is heard, its movement does not go forward (`goingForward`: a fiche covered by another one, or by the `Modal` of « Pas à pas » or of an image, makes the same movement without closing, and a `Modal` is no route, so the focus does not tell) and the progress passes 0.9, the fiche no longer asks for the place of the tabs (`useWithoutTabs(useSeen() && !closing)`); `gestureCancel` and `transitionStart {closing: false}` take it back.

Only in a fiche that grew from a card and has not the bar of the review: under any other, a push tells its end at once, or the screen below is without tabs too, and they would show between the two.

A finger that drags the page to the far right passes 0.9 before it lets go: the tabs then show a little early, and leave again if it comes back. Accepted.

## What is not as on the mock-up

- The opening and the closing have the curve and the time of iOS, not 640 and 760 ms.
- A card of « À lire » does not get its fiche back (D3).
- Only the tiles and what they unfold make room, not the accesses nor the lists under them.

## Vocabulary

No term of `docs/glossary.md` changes. Two to add: « Atterrissage (d'une carte) » (`Landing`), what a card does when its screen is back in it, with its « contour d'encre »; « Place faite (par les tuiles voisines) » (`parting`), the neighbours of a tile that make room. « Pose » stays a drawing of the mascot, « Écart » the state of an event, « Trait d'encre » the stroke under a title.

## Risks

- **`Link.AppleZoom` is an alpha API**, advised against between two screens with a header, which is our case. It is used three times already without a complaint; one line goes back to the push.
- **The return to the middle may feel poor** once used daily. He will tell. The fallback costs one property in two files.
- **iOS may change the return without a source**: it is observed, not promised by Apple.
- **The settling and the tabs rest on times read on one version of iOS** (120 ms, 240 ms, 0.9). If they change, the ring plays some tenths of a second off, or the tabs come back as late as before: nothing is lost nor stuck.
- **`ContextMenu` serves seven rows.** Without `opens`, its path is unchanged, and their tests stay as they are.

## Migration

None. Order: after PR 142. Groups 2 to 6 are each a commit; 3 to 6 can be dropped or reverted alone.

## Seen on the simulator, at the end

One pass on the real code, iPhone 18 Pro, 26 December 2026, on a demo library.

- **As decided**: Q1 to Q9 on the tiles, « À lire », « Reprendre la lecture » and « Plonger »; fiches closed by the button, the left edge or a pull, the page of a category by its button (D4); the neighbours that part and come back; the settle and its outline, not clipped, on the page and on the water; a closing called off, which leaves the bar and the colour of a category whole; a pull from the middle of that page, which does not close it (that it syncs is held by a test, not seen here).
- **Touches kept**: a second tile, then « Plonger », touched during the return of a tile, each opened once.
- **Both themes, the largest standard text size** (one tile per line), **reduced motion** (a push, nothing settles).
- **Corrected**: a fiche that went back into a card of « Plonger » showed a white band under it, on dark water, in the light theme. iOS draws the background of the card wherever the screen still covers more than it: that of a tile is its colour, that of the card was the surface of the theme. It is now the ink its picture ends on (`INK_GROUND`), and stays the surface at the accessibility sizes, where the card has no picture.
- **Accepted**: in a fiche that grew from a card, a code block pulled to the right scrolls back first; already at its start, the same gesture closes the fiche, as anywhere in iOS.
- **Not looked at**: a card touched again while it settles, and a text selected at the very top of a fiche. The first is held by a test, the second is for daily use to tell.

Two flaws seen in passing, older than this change and out of its scope: the clock keeps the colour of the theme over a dark scene, since iOS asks the native screen and not `StatusBar`; the name of the back button blinks once at the end of the opening of a category's page, because `react-native-screens` writes the whole bar again.
