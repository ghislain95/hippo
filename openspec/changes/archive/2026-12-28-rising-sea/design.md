# Design

## Context

- « Faire la revue » is the button of the scene of Aujourd'hui (`TodayScene`, `Said`): `router.navigate(action.opens)`. The same button says « Reprendre » and opens an item (`sceneText.ts`).
- The review is a screen of the native stack of the tab, `(today)/review`, with `fullScreenGestureEnabled: false`. It reads the server when it mounts (`useReview`): one `GET /api/review`, `gcTime: 0`, `staleTime: Infinity`, once per opening.
- Mock-up accepted on 25 December 2026: `toReview`, in `maquette-vivante/plus.js`, and `.surge` in `style.css`. Its numbers are quoted below as « mock-up ».

**Touched.** App only: `src/features/review/` (new `opening/`, `useReview`, `ReviewScreen`, `ReviewDeck`), `src/features/today/scene/TodayScene`, `src/app/_layout.tsx` (one provider), `src/ui/motion/` (`movements`, new `Surfacing`), `src/ui/art/` (new `RisingSea`, `seaWay`, and `BubbleGroup` out of `Crossing`), `src/ui/statusBar` (new `StatusBarHeld`), `src/testing/` (one helper). **No** change of `api/openapi.yaml`, Go package, migration, prompt, fiche schema, eval run, dependency nor image. **No shared brick does anything else than before**: `Crossing` draws the same bubbles through `BubbleGroup`, `StatusBarProvider` lets one that holds go first, and `CardDeck`, `Wave`, `Mascot`, `Bubbles`, `Slide`, `ToastProvider` stay as they are.

`user_id`, private items, budget: no query, no AI call, no log on this path (RG-12, RG-81, RG-90). The one request sent is the one of today.

Conventions followed: conventions-app, « Interface » (Mouvement, Dessins, L'heure et la batterie) and « Navigation »; testing, « Mouvement ».

Versions: react-native-screens 4.31.0 (RNS), expo-router 58.1.2, React Native 0.88.2, Reanimated 4.7.1, TanStack Query 5.108.9. Library paths are under `app/node_modules/`. **What is read in a source was not seen on a device**: it is what the simulator list is for.

## Goals / Non-Goals

**Goals:** the sea of the mock-up, over everything, once per touch; a review that takes a touch no later than today; a way back untouched; nothing that can stay on the screen.

**Non-Goals:** those of the proposal.

## Decisions

### D1 — The sea is drawn by a provider at the root

`RisingSeaProvider`, in `src/app/_layout.tsx`, **around** `ToastProvider`, inside `ThemeProvider` (so inside the providers of the queries, of the sync and of the status bar). It draws its children, then, only while it plays, a view that fills the window: over the native bars, the tabs and a message. `ToastProvider` is the precedent of such a view over the root stack.

| Where | What |
| --- | --- |
| `features/review/opening/RisingSeaProvider.tsx` | the clock (D3), the overlay, the read ahead (D4) |
| `features/review/opening/openingSea.ts` | what the screens read of it: `useOpenReview`, `useOpening`. Apart from the provider, which brings the query and the API client with it: the tests of the scene on the real engine import `TodayScene` before the fakes of the app |
| `features/review/opening/useUnderSea.ts` | what the review tells the sea, and its `animation` (D2) |
| `features/review/opening/seaClock.ts` | the times of the phases, in whole milliseconds, as a timer counts |
| `ui/art/RisingSea.tsx` | the drawing: three `Wave`, the mascot, the bubbles. Knows a look and a phase, no feature |
| `ui/motion/movements.ts` | `ebb`, `sail`, `surface` and their functions |
| `ui/motion/Surfacing.tsx` | what comes up out of the water (D10) |

`ui/` knows no feature: the look comes from the scene, that has it already, and what to do once covered is a function that the scene gives. The provider imports neither `features/today` nor the router.

```ts
/** Opens the review under the sea, or at once (D5, D7). `go` opens it, or calls `abandon`. */
export function useOpenReview(): (look: SeaLook, go: (abandon: () => void) => void) => void;
/** What the review asks and tells the sea it opens under. */
export function useOpening(): {
  covers: () => boolean;
  /** iOS shows it; `answered`: with more than its wait. */
  shown: (answered: boolean) => void;
  /** Calls back once, as the sea starts to fall. */
  onFall: (surface: () => void) => () => void;
};
```

Both values are the same at each drawing: a phase that changes draws the overlay again, never the app under it.

In `TodayScene`, and not in `Said`, which a sync may take away meanwhile: `go` navigates to `/review` when Aujourd'hui is still the screen shown (`useIsShown`), and calls `abandon` otherwise. It is handed that function rather than answering false: `react-hooks/set-state-in-effect` refuses an effect that sets a state from what it was answered, and `useMoment` does the same with `uncover`. « Reprendre » keeps its `router.navigate`.

*Rejected*:
- **A transparent `Modal`**, as the moment of the hundredth item. Presented, it takes every touch until it is gone (UIKit, unverified here): the cards could not be touched while the sea falls. And RNS dismisses a modal that is not its own when it presents a sheet (`ios/RNSScreenStack.mm:615-655`), without React being told.
- **`FullWindowOverlay`** of RNS: a window of its own, for nothing more than the view gives.
- **A view in Aujourd'hui, then one in the review**: both are under the native bars, and the seam between them would be seen.
- **A route**: an address that opens nothing, and a screen more in the way back.

### D2 — The review gives up its slide, once, then takes it back

`ReviewScreen` sets in its own `Stack.Screen options`, always whole:

```ts
animation: openedUnderSea && !appeared ? 'none' : 'default'
```

`openedUnderSea` is asked once, at its first drawing (`useOpening().covers()`). `appeared` is its own `transitionEnd`, or a timer of 960 ms (`covers` and `falls`) if iOS never tells it. `closing` is not looked at: iOS tells it to a screen that is already covered or gone (`viewDidDisappear`, `RNSScreen.mm:1694-1712`), so either it had appeared before, or another screen is over it, and the sea has nothing left to hide either (a sheet leaves some of what is behind it in sight: a link in those 260 ms, and an iOS that is late, would show Aujourd'hui around it for a moment). Both are in `useUnderSea`.

**When the option is read.** RNS asks for `stackAnimation` at each transition: that of the screen that comes for a push, of the one that goes for a pop (`ios/RNSScreenStack.mm:851-874`). `none` is a custom animator that lasts 0 (`RNSScreenStackAnimator.mm:562-565`).

**It is there in time for the push.** The options of a screen are set in a layout effect of its first commit (`expo-router/build/views/Screen.js:38-48`), so before React Native mounts anything: mounting is done at the end of the tick (`RuntimeScheduler_Modern.cpp:203`), and RNS pushes later still, in a block of the main queue (`RNSScreenStack.mm:1468-1484`). expo-router does the same for a preloaded screen, `none`, then its animation back when it is pushed, « which also keeps the pop animated » (`fork/native-stack/createNativeStackNavigator.js:139-158`).

**Why it must be taken back.** With `none`, a pop gets that animator of 0 s, the swipe from the edge too: the screen would go at once under the finger. With `default`, the delegate answers nil, and iOS does its own slide, that follows the finger, as today.

**A change in the middle of a transition is harmless**: the property is stored, and nothing else (`RNSScreen.mm:338-342`, `:1471`).

**`fullScreenGestureEnabled: false`** stays in the layout: it is about another gesture, and is not touched. The timer is there because the slide is not only that of the back button: after a hundredth item, the screen of ink goes back with it (`hundredth-item` D6), and with `none` it would vanish at once on Aujourd'hui. A test holds it.

*Rejected*: the option said by the layout of the stack (it would have to follow the sea, and draw the stacks of both tabs again); a parameter in the address (kept there, so read again by a link); a screen preloaded by `router.prefetch` (its heavy mount falls in the middle of the rise, and an abandoned one would keep an old review, against RG-71); navigating at the touch (the review would be there before the sea covers).

**Should the simulator show a slide all the same**: the parameter in the address, read by the `options` of the layout, which are there at the very first drawing.

### D3 — A clock with three phases

By `setTimeout`, never by the end of a movement, as every phase of the app (`CardDeck`, the night).

| Phase | Lasts | |
| --- | --- | --- |
| `rises` | until the far wave has passed the top of the window, plus 50 ms: 346 ms on 375 × 667, 377 on 402 × 874, 387 on 440 × 956 (`whenOf('tide', …)`) | The sea comes. It takes every touch. The review is read (D4) |
| `covers` | until the review is there, **260 ms at most** (the wait of the mock-up) | `go()` is called; when it abandons, `falls` starts at once. The review mounts, which is heavy, while nothing is seen to move but the last points of the rise, on the UI thread |
| `falls` | 700 ms (`ebb`) | The sea goes. It takes no touch any more once iOS shows the review (D5). Then all is unmounted |

**« The review is there »** (`useOpening().shown(answered)`): it has appeared (`transitionEnd`), **and** it draws something else than its wait: cards, list, « Rien de neuf », no network, refused access. It is told twice when these come apart: `shown(false)` once iOS shows it, `shown(true)` once it is answered too. Only the second makes the sea fall sooner. After 260 ms the sea falls whatever is there, and the wait of today is seen.

**Aujourd'hui is never seen again.** iOS takes up to some 0.4 s to show a screen on the simulator (seen with `hundredth-item`), and the sea leaves the top of the window at most 260 + 120 ms after `go()`: the scene could come back between the sea and the review. The 120 ms are computed from the curve of `ebb`: the time it takes to go down by the 88 points that the front wave ends above the window (116 to 138 ms, depending on the window). So a page of the colour of the background stands under the sea from `covers` on, until iOS tells that it shows the review, at the latest gone with the sea. When nothing opens, there is none: the sea falls on what came. Nor is there any once another screen comes over the review (`blur`), or once the review is taken away, as the notification of the morning does (`dismissTo`): iOS may never tell of the review then, and the page would hide what is there until the sea is gone. The bound of 260 ms does not move.

**It cannot stay up.** No promise, no answer, no event of iOS is needed: each phase has its timer, set as it starts.

- *Refused access, no network*: a message is drawn, `shown(true)` is called, the sea falls on it.
- *A slow mount*: the timer of `covers` waits behind it on the same thread, and what it draws is committed after the review. Nor does it make that mount start again: a navigation is no React transition here (`preload-only`, `expo-router/build/global-state/router.js:333`, `RoutingQueueDrainer.js:73-79`). What it uncovers is the page above, or the review.
- *The app put aside*: iOS fires the late timers as it wakes. The review is opened, the sea gone. Nothing asks for `useAppActive`: unlike the hundred, nothing here is lost when it is not seen.
- *The component unmounted*: its timers are cleared, and the sea goes with it.

*Rejected*: waiting for the answer without a bound (15 s for a server that does not answer, `WRITE_TIMEOUT_MS`); a rise that lasts until the answer (its speed would tell the network).

### D4 — The review is read from the touch, by a second observer

The options of the query of `useReview` go to a hook of their own, `useReviewRead()`. A component that draws nothing, `ReadAhead`, mounted by the provider during `rises` and `covers`, calls it. The review then calls the same.

- **One request.** The second observer finds the read on its way, or done with `staleTime: Infinity`, and starts none (`query-core/src/queryObserver.ts:877-907`). `takeUp`, which is in the `queryFn`, runs once with it.
- **Nothing kept from an opening to the next.** `gcTime` stays 0. The query lives as long as someone observes it: `ReadAhead`, then the review, with both between them. After the review it goes, as today.
- **Abandoned** (D5): the last observer leaves, the request is aborted, since its signal is used (`query.ts:636-650`), and the query removed. An aborted read is `noAnswer`, and takes no card up; one answered just before has taken up the cards passed, as a review opened then left does.
- The sync is still asked by the review, when it mounts.

The date sent by « Terminer » is still the one of the answer shown (RG-71): read 0.4 s sooner, an item analysed in that moment is in the next review.

*Rejected*: `prefetchQuery`, which has no observer: with `gcTime: 0` the answer may be dropped before the review mounts; with more, TanStack keeps the longest it was given (`removable.ts`), and the review opened again would show the former one. A promise kept aside: a second cache to empty.

### D5 — What a finger, a link or iOS can do meanwhile

| When | What | Result |
| --- | --- | --- |
| `rises`, `covers` | A second touch on the button, on the sea, on a tab; a pull from the edge | The sea takes it (a view with `collapsable={false}`, or React Native may flatten it, `ViewShadowNode.cpp:44`). `useOpenReview` also does nothing: guarded by a ref, set in the touch itself, since the sea is drawn a moment later |
| `rises` | A notification, a link, the widget brings another screen or another tab | At the end of the phase Aujourd'hui is not the one shown: nothing opens, the sea falls at once on what came, the read is aborted |
| `rises` | A link opens `/review` itself | The same: it is shown, and read by its own observer |
| `rises` | A sync empties the scene of its button | The review opens all the same: it was asked |
| `covers` | A link brings another screen over the review that has just opened | The review tells `shown(false)` as it loses the focus: the page goes, and the sea falls on what came, in its time. The review is under it |
| `falls`, the review not shown by iOS yet | A touch | The sea takes it still: a finger would reach Aujourd'hui, unseen under the page |
| `falls`, the review shown | A touch on the review | It is the review's (`pointerEvents="none"`): the sea is only a picture |
| `falls` | The swipe from the edge, or the back button | The review goes, with its slide; the sea ends over Aujourd'hui |
| `falls` | « Faire la revue » again | The review opens plainly, at once, without a second sea |
| any | Reduced motion or VoiceOver turned on | Nothing changes for this one: it ends by the clock |

*Considered*: the sea that takes the touches of what it still covers while it falls, as real water would. The buttons of a card are at the bottom of the screen: they would answer 450 ms later, for a finger that aims at what it does not see yet. Not done; the sea falls without a hand.

### D6 — Not slower to use

Computed from the curves, not measured.

| After the touch (iPhone 18 Pro) | Today | Here |
| --- | --- | --- |
| The read starts | once the review is mounted | at once |
| The review is pushed | at once, 0.35 to 0.5 s of slide | 377 ms, no slide |
| The review takes a touch | after the slide, and after the answer | from the start of the fall, once iOS shows it: some 0.4 s with a server that answers. By the clock, 637 ms; if iOS is later than that, when it shows it, and 1.34 s at the very most, the sea gone |
| The top of the first card is seen | as the slide goes, once answered | some 200 ms after the start of the fall |
| The whole card is seen | the same | some 440 ms after it |

The duration of the slide of iOS is not public: RNS takes 0.5 s for it (`RNSDefaultTransitionDuration`); that it takes no touch meanwhile is unverified. **So the review is not slower to use, and its cards are seen later than today, by some 0.2 to 0.4 s, when the server answers fast.** It is the price of the sea, and of the mock-up Ghislain chose. With a server that takes more than some 0.8 s, they are seen sooner, by the time the screen takes to mount.

### D7 — Reduced motion and VoiceOver: as today

`useOpenReview` calls `go()` at once when iOS reduces motion or a screen reader runs. No sea, no read ahead, no surfacing, the slide of iOS, the focus of VoiceOver where iOS puts it. The read ahead would work there too, but it is not worth a second way to live: these openings stay byte for byte those of today, and their tests with them.

The overlay is a decoration: hidden from VoiceOver, no announcement.

### D8 — Its colours, and the clock

- **The look of the scene, at the touch** (`lookAt(now, scheme)`), kept until the end: the sea that rises is the one that is there. The mock-up paints the near wave of the morning at every hour; here it is that of the hour, or a green sea would come out of a blue one.
- **The near wave ends above the top.** The block of the three waves starts 4 points under the window, and rises until the trough of the near one is at its top: a way of the height of the window + 4 + 88 units of a wave. At its end the clock is over the near wave alone, on which ivory is at 4.5:1 at every minute, in both themes (`moments.test.ts`).
- **The clock keeps the colour it has at the touch while the sea rises and covers**, then takes that of the screen under it as soon as it falls (`StatusBarHeld`, in `ui/statusBar`). It is what was under the clock, and not `look.ground`: the strip of Aujourd'hui may have turned to water. It wins over what is mounted since: a review that opens on its night asks for ivory under the sea.
  - *Why not ivory on the sea.* RNS changes the colour in a fade of 0.4 s (`updateStatusBarAppearance`, `RNSScreenWindowTraits.mm:23-31`). Ivory was asked for 380 ms at most on an iPhone 18 Pro, 398 on the largest window: it never ends its fade, and goes through a grey that is read on nothing.
  - *Computed, not seen*: contrast of the clock, 35 points under the top of a window of 402 × 874, light theme, fade included.

| | Under 2:1 |
| --- | --- |
| Ivory from `covers` until the wave has left the clock, as first coded | 75 to 270 ms, at every hour |
| Ivory asked sooner: at the touch, or 100, 150 or 200 ms after | 55 to 150 ms |
| **Kept, by day**: black on the sea | never; not under 3:1 from 08:40 to 18:30. At worst 2.79 at 07:10, and 2.41 at 19:42, just before the scene turns dark |
| **Kept, over a dark scene** (night, dawn, dusk): ivory, then black from the start of the fall | 55 ms |
| **Kept, by day, over a review that opens on its night**: black, then ivory from the start of the fall | 47 ms |

- **At every text size**, the mascot too: nothing is written there, it takes the room of no text.
- A window wider than 440 points has larger waves (`waveUnit`), and the way counts them.

### D9 — What moves, and what it costs

One rule of Reanimated decides the shape: a curve is played at each step, so what must not stop on its way has a view to itself.

| View | Movement | |
| --- | --- | --- |
| The fall | `ebb`, 700 ms, the curve of `leave` | Outside. Nothing until `falls`: then down by the whole way |
| The rise | `tide`, 760 ms, that of the night of the review | Inside. Its base is under the window, so that nothing flashes before the engine plays; at its place from `covers` on, so that the sea is there even if nothing played. Its last 7 % go on while it already covers |
| The three waves | `driftOf`, theirs | `moves` true: a second and a half |
| The mascot: its way | `sail`, 1,000 ms, the curve of the mock-up | From beyond the left edge to beyond the right one, in one step. 120 points high, `ground="dark"`, over the near wave, its top at 38 % of the window, as on the mock-up |
| The mascot: its arc | the same, two steps, `SWELL` | 120 points lower, 30 higher, 40 lower, and −16°, −6°, 14° (mock-up). It stops at the top of the arc, as one does |
| The mascot: its body | `swayOf`, its own | |
| Six groups of three bubbles | `bubblesOf`, 800 ms | Along its way, each as its tail leaves the place. `BubbleGroup` (`ui/art/`) is the group of `Crossing`, taken out of it: one drawing for both, the tests of `Crossing` untouched |

```ts
export function ebbOf(way: number): CSSAnimationProperties;
export function tideOf(way: number): CSSAnimationProperties;
export function sailOf(width: number): CSSAnimationProperties;
export function archOf(): CSSAnimationProperties;
export function surfacingOf(): CSSAnimationProperties;
```

Each is made once (`useState`): given again, it would play again. The window is that of the touch.

**Cost**: 77 views mounted at the touch, 78 with the page of D3, 23 that move at most, for 1.34 s at most. Only `transform` and `opacity`, no opacity on glass. The waves are images that the scene holds in memory already; the mascot is not: its pose `diving`, on a dark ground, is read at the touch, the scene drawing `awake`, `asleep` or `reading`. It starts beyond the edge and under the window, which leaves it a moment to be there, not measured. Nothing mounted before nor after: no timer, and no listener but those of the two settings of iOS that decide the opening (D7), shared by the whole app. While the sea rises, the scene under it goes on; once covered, it is left by its screen and rests, as today.

*Rejected*: `Slide` with `tide` for the rise and `sheet` for the fall (one view that changes its goal halfway: the end of the rise would be cut); `Crossing` (2.7 s, 190 points, another way); `Bubbles` (tied to the edge of a sea, with its rings).

### D10 — The cards come up out of the water

`ui/motion/Surfacing`, around `CardDeck` in `ReviewDeck`, always there, `pointerEvents="box-none"`. `surface`, 620 ms, the curve `SWELL`: from 240 points lower to 14 higher at 72 % of the time (mock-up), then its place. Soft at both ends: with a curve that starts fast, the cards would be there before the water leaves them.

- **It starts with the fall**, not with the drawing of the cards (`onFall`). They are drawn some 100 ms after `go()`, and the sea may cover until 260: played at once, the movement would be over some 440 ms later, as the water leaves the first card, and nobody would see it. Told by the provider without drawing the review again: `Surfacing` alone changes.
- **Decided once**, at its first drawing: only when the sea covers then, and a card is in front. An answer that comes after the fall has begun shows its cards at their place, as today. So does a review with nothing new, which has no deck.
- **At its place by default**: the movement is laid over it by the engine. Its first image comes a drawing late, which nobody sees: the sea leaves the top of the window some 120 ms after it started to fall (D3), and the cards later.
- **Neither the spring nor the touches of a card are touched.** They are inside: the pan reads how far a finger goes, not where the card is; and iOS looks for what is touched where it is drawn.
- **The place of the deck.** `CardDeck` tells its place in its parent, and `useDock` and the night count from the scroll view: `box.y` becomes the place of the wrapper plus what the deck says. A movement is no layout: neither changes while it plays.

*Rejected*: moving the scroll view (iOS then adjusts its margins again, unverified, and the bar with it); each card with its own wait and tilt, as the mock-up (`CardDeck` has the place and the tilt of each card in its hands: a shared brick would change, for 90 ms of difference); an `Entrance` (8 points, and a fade: nothing that comes out of the water).

### D11 — What differs from the mock-up

| Mock-up | Here | Why |
| --- | --- | --- |
| Starts 560 points down, already in the screen | Under the window | There it would appear all at once over the page |
| Rise 640 ms, the curve of `move` | 760 ms, that of `tide`: covered at 377 | `move` waits 200 ms before it is seen to leave: here the finger is answered at once |
| Then 260 ms, always | 260 ms at most | The review is there sooner, most of the time |
| Fall 820 ms | 700 ms | D6 |
| 1.72 s in all | 1.1 s to 1.35 s | D6 |
| The near wave of the morning at every hour | That of the hour | D8 |
| 18 bubbles, once covered, over 380 points | 18, in six groups, along the way of the mascot, over 90 | They would come up through cards that one touches |
| The mascot, 1.5 s | 1 s | It goes with the sea, which falls sooner |
| Cards one after the other, tilted, from 700 points | Together, straight, from 240 | D10 |

### D12 — No ADR, no rule

A provider, three movements, an option of a screen: nothing hard to undo. ADR-0051 and ADR-0057 apply as they are. No `RG-xx` says how a screen opens, and none is needed.

`app-motion` says « An action SHALL run as soon as the finger lets go, whatever moves ». This change is its first exception, so it is written there, with its bound, rather than left to be found.

## Vocabulary

To add to `docs/glossary.md`:

- **Mer qui monte**: `RisingSea`, `RisingSeaProvider`, folder `features/review/opening/`. The sea that covers the screen between « Faire la revue » and the review. Not « marée »: `tide` is the movement, already used by the night of the review.

`Surfacing`, `ebb`, `sail`, `surface` are bricks and movements: conventions-app, not the glossary. Not `dive` nor `plunge` for the mascot of the sea: `dive` is « Plonger »; nor `swim`: that is a body led by the scroll (`useSwim`, `SwimmingBody`, change `living-dive`).

## What crosses `hundredth-item`

It is merged first: this branch starts from its own, archived there, and takes `main` in before its pull request. Nothing here depends on what it does, but for `bubblesOf`.

| File | It | This change |
| --- | --- | --- |
| `ui/motion/movements.ts` | adds `flood`, `crossing`, `bubble` | adds `ebb`, `sail`, `surface`, and uses `bubble` and `bubblesOf`. |
| `ReviewScreen` | `HundredMoment`, `finished`, the clock ivory for it | one line in the options, `useUnderSea`. Both conditions of the clock stay: the sea holds it by itself (`StatusBarHeld`) |
| `ReviewDeck` | `covered`, `finished` | the wrapper of the deck, `box.y` |
| `ui/art/Crossing`, `useAppActive` | new | `Crossing` gives its group of bubbles to `BubbleGroup` (D9); `useAppActive` not used (D3) |
| `ink-drawings`, « The mascot keeps to a few places » | rewritten | the delta here **starts from its text**. Compared with `openspec/specs/` when the branch started: it holds that text whole |
| `docs/dev/conventions-app.md`, `docs/glossary.md`, `docs/backlog.md` (E10-17) | lines | lines beside |

## Risks / Trade-offs

- [The native slide still shows under the sea, or the push comes late: RNS puts it off while another transition runs, `RNSScreenStack.mm:697`] → the sea covers it for 120 ms more at least; the way out is in D2. Second point of the simulator list.
- [An action that waits for a movement] → bounded at 0.4 s, the read does not wait, written in `app-motion`. A finger in a hurry has nothing else to touch: it is the only thing asked.
- [The sea is seen every day, and tires] → it is short, and reduced motion takes it away. No setting is added: Ghislain says it by use.
- [Eleven test files press « Faire la revue » and wait 50 ms] → one helper in `src/testing/`, that presses and lets the sea pass; their expectations do not change (tasks, group 5).
- [Two mascots at once, that of the scene and that of the sea] → for some 0.2 s, as on the mock-up; written in `ink-drawings`.

## What to look at on the simulator

One pass, once all is there. iPhone 18 Pro, then the smallest.

1. The touch: the sea leaves the bottom at once, without a flash, over the tabs, the bar and the clock.
2. Under the sea: no slide of iOS is seen, neither at the start of the fall nor after. By day in the light theme, then at 23:00.
3. The colours: the sea that rises is that of the scene, at 09:00, 18:00 and 23:00, in both themes.
4. The clock: one colour while the sea rises and covers, then that of the review, faded in as the water leaves it. By day in the light theme it stays black: is it read on the sea? At 23:00 in the light theme: ivory, then black. Between the sea and the review: never Aujourd'hui, and a plain page as short as can be.
5. The cards: they come up as the water goes down, not after; a card swiped while the sea still falls goes off as usual; « Bien rangé » touched then answers.
6. The way back: the button, with its slide; the swipe from the edge, that follows the finger, during the fall, then after, then let go halfway.
7. A quick double tap on « Faire la revue »; a swipe back, then the button again while the sea falls.
8. A slow server, then none: the sea falls on the wait, then on the message.
9. The mascot: it crosses in front of the near wave, and is gone before the sea is. The first time after a launch too, when its images are not in memory: whole as it comes in, not in pieces.
10. Reduced motion, then VoiceOver: as today, the focus included.
11. The smallest iPhone, and the largest text size: covered to the top, the cards at their place.
