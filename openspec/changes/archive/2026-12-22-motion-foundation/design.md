# Design

## Context

See `proposal.md` for the why. Today (`main` at 43c92b1):

- What moves uses React Native's `Animated` and responder system: `ui/FoldArrow`, `ui/Toast`, `ui/SwipeRow` with `ui/useSwipe`, « Organiser ». They work and are tested: they stay (non-goal).
- `react-native-reanimated` 4.7.1, `react-native-gesture-handler` 3.4.0 and `react-native-worklets` 0.13.0 are in `node_modules` and in the last build (`app/ios/Podfile.lock`) through `expo-router` only; ESLint refuses their import.
- `ui/useReducedMotion` opens one listener and asks iOS once for each component that calls it.
- 68 files draw a React Native `Pressable`; most change a colour or an opacity when pressed, some change nothing.

## Goals / Non-Goals

**Goals:** the bricks of movement every redrawn screen will use, each with reduced motion inside; a press on the existing controls; one source for reduced motion.

**Non-Goals:** colours, type, drawings and Skia (art direction); redrawing a screen; rewriting the swipe or « Organiser »; a gesture made with Gesture Handler: nothing needs one yet.

## What it touches

- **App**: new `src/ui/motion/`; `src/ui/useReducedMotion.ts`, `Screen.tsx`, `Button.tsx`, `ValueRow.tsx`; the import of `Pressable` in the cards and rows of `src/features/` (D3); `src/testing/` (`motionMocks.ts`, `motion.ts`, `press.ts`); `jest.config.js`, `eslint.config.js`, `package.json`.
- **Contract, migration, prompt, fiche schemas**: none. No eval run. No path touches `user_id`, a private item or the budget.
- **Docs**: ADR-0051, `docs/dev/conventions-app.md` (Interface, Dépendances), `docs/dev/testing.md`, `app/CLAUDE.md`, `docs/spec-v1.md` (libraries), `docs/backlog.md` (E10).

## Decisions

### D1. Three declared dependencies, at the versions of SDK 58

`npx expo install`: Reanimated 4.7.1, Gesture Handler `~3.3.0`, Worklets 0.13.3 (`expo/bundledNativeModules.json`). `expo-router` accepts any version (`*`, `expo-router/package.json`): `npm ls` shows one copy of each, shared with it. The Babel plugin of Worklets is added by `babel-preset-expo` when the package is there (`babel-preset-expo/build/configs/expo.js:104`): no Babel file.

Gesture Handler goes from 3.4.0 to 3.3.0 and Worklets from 0.13.0 to 0.13.3: the development build installed before this change holds the former native parts. It must be built again before `make app`: nothing would tell of the difference (see Risks).

### D2. One table of movements

`ui/motion/movements.ts`, from the plan of the redesign:

| Name | Curve | ms | Use |
| --- | --- | --- | --- |
| `press` | .23, 1, .32, 1 | 140 | a control under the finger |
| `enter` | .23, 1, .32, 1 | 240 | what comes in; 8 points, 40 ms between two, 5 waits at most |
| `move` | .77, 0, .175, 1 | 280 | from a place on screen to another |
| `sheet` | .32, .72, 0, 1 | 420 | a large surface |
| `fade` | .23, 1, .32, 1 | 160 | what is left of an entrance with reduced motion |

`fade`, the limit of 5 waits and the spring (400 ms, damping ratio 1, never past its place) are choices of this design: the plan gives them no number. `timingOf(name)` serves `withTiming`, `transitionOf(name, property)` a CSS transition. Only `transform` and `opacity`.

### D3. The press is a CSS transition of Reanimated

`ui/motion/Pressable` wraps React Native's in `createAnimatedComponent` and changes `transform` with a `pressed` state. Reanimated then animates it natively, from where it is when interrupted. A shared value would cost each row of a list a mapper on the UI thread for a gesture most rows never get.

- Same props as React Native's, `style` and `children` as functions of `pressed` included, so a caller changes one import. Its own state is needed: an animated component takes no style function.
- **50 ms before the press shows** (`unstable_pressDelay`): a scroll that takes the touch before then never makes the control pressed. The pressed colour waits too, and no longer blinks when a list is scrolled. A finger that rests longer, then scrolls, does show the press. A tap shorter than the wait is still seen: React Native presses the control when the finger lifts and holds it 130 ms (`Pressability.js:264` and `_performTransitionSideEffects`). A long press keeps its 500 ms, the wait included; a caller's own `delayLongPress` would come after the wait, none exists. Rejected: a delay of the CSS transition alone. The pressed state already on when the scroll takes the touch lasts 130 ms, so the card still gave way.
- **The caller's `ref` is handed over by `useImperativeHandle`**. An animated component gives its view to the ref it is mounted with (`_setComponentRef`, `src/css/component/AnimatedComponent.native.tsx`) and ignores a later one. « À lire » and the edition give `lines[index]` to rows keyed by id: once a row is gone, the next one must fill its place, or VoiceOver gets no focus (RG-122, RG-133, RG-137). The mock hides it.
- **Who takes it**: `Button`, `ValueRow`, and the cards, rows and full buttons of the features, 29 files in all. In two of them the small text button beside takes it too (« Réessayer » of `FailureRow`, the link to the list of `RecipeShopping`). **Who does not**: what is ticked or switched, `ChoiceRow` and `OptionRow` included, a line that unfolds in place, segments, swatches, icon pickers and chips, other text links, native bar buttons, « Organiser », `Toast`. Two exceptions take it: a row of the library's shelves, although it may unfold, and the chips of its tags, because they open a list.
- Inside `ContextMenu`, the caller still gives one plain style: the link's `Slot` sees our component's props, not what it draws.

### D4. An entrance belongs to a scope

`EntranceScope` goes around what enters together; each `Entrance` drawn in the first commit under it plays, and an effect then closes the scope for good. A row a list draws again, or a page that comes later, finds it closed. Without a scope nothing plays: the safe default for a long list. Rejected: Reanimated's `entering`, which plays at every mount, so at every return of a row on screen; a set of the ids already entered, which must be kept and emptied.

The entrance uses a shared value, not a CSS animation: its first drawing is already unseen, without depending on when the native side attaches the animation.

### D5. The scroll position is a shared value the screen owns

`useScrollPosition()` makes it, `Screen` writes it when given `position`, `useParallax(position, share, from)` moves what follows. `useScrollWriter` gives the same `onScroll` to a list of Reanimated's. Nothing redraws in React. A `Screen` without `position` keeps React Native's `ScrollView`: no existing screen changes. The value is iOS's own offset, minus the height of the bar at the top: `from` gives that rest (`useUnfoldedHeader` knows it).

### D6. One source for reduced motion

`ui/useReducedMotion` keeps its signature, on a store: one listener and one question to iOS for the whole app, needed now that every row reads it. Before iOS answers, it gives what Reanimated read at launch, so that nothing moves at the first drawing. Reanimated's own hook « doesn't cause your components to rerender » (`src/hook/useReducedMotion.ts`): ESLint keeps it, and `ReducedMotionConfig`, to that file, and refuses the inner files of the package. CSS transitions ignore the setting: the brick leaves them out. `timingOf` keeps Reanimated's own check for every movement but `fade`, as a net.

### D7. ESLint

The three packages leave the banned list; `expo-glass-effect` stays. They are refused in `src/app`, `src/api` and `src/features/offline`. The rule is replaced by each block that matches: the files of `api` and `offline` that have their own block hold the ban too. Checked by hand with `eslint --stdin --stdin-filename` on 36 pairs of a path and an import.

### D8. Jest

`src/testing/motionMocks.ts` loads the mocks the three packages ship, for every test. Under Reanimated's mock an animated component is the plain one, and a style keeps its CSS transition: enough for the press. A test of a brick that animates calls `jest.unmock('react-native-reanimated')` and runs the real engine on fake timers; this needs the resolver Reanimated ships (`react-native-reanimated/jest/resolver`). In a test of a screen the unmock is not enough: `expo-router/testing-library` sets the mock again when it is loaded (`build/testing-library/mocks.js`). What depends on the real component is proven on the brick.

## To check on a device

Grouped check of the redesign, no simulator for this change:

- The press: smooth on a card and a row; no dip when a scroll starts on a card, and the 50 ms before the size and the colour not felt as a lag on a button.
- The long press on a card: the native menu lifts a card that is giving way, then lets it come back.
- A swiped card (« À lire », edition) does not stay small.
- Reduced motion changed while the app runs.
- The size of the app: the three modules were already linked, no change is expected. Unverified.

## Risks

- **A native part older than its JavaScript**: Worklets refuses it at launch only in development, and only when the major or minor number differs (`src/debug/checkCppVersion.ts`). The difference of this change (0.13.0 and 0.13.3) would go unsaid. Every version change of the three asks for a new build (ADR-0051).
- **The bricks not used yet** (`Entrance`, `useParallax`, `move`, `sheet`, the spring) are proven in jest only; the first redrawn screen is their real test.
