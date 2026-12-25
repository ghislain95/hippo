# Design

## Context

- `BottomBar` (review), `ReviewBar` (fiche opened from it), `StoryPager` (event) and `CategoryDock` are laid at `bottom: insets.bottom` on `colors.background`. In a tab that inset counts the tab bar, which floats since iOS 26: the content is hidden by the band and seen again around the glass.
- `FicheFooter` lays « Reprendre à N % » and the round `ContentsButton` over the text.
- `NativeTabs` takes `hidden` (`expo-router/build/native-tabs/types.d.ts:289`), given to iOS as `tabBarHidden` (`NativeTabsView.ios.js:95`): the navigator stays mounted, unlike a hidden trigger, which remounts it (`types.d.ts:524`). `disableHiddenAnimation` takes the slide away (`types.d.ts:366`, `NativeTabsView.ios.js:91`).
- `expo-glass-effect` 58.0.6 is in `ios/Podfile.lock` through `expo-router`. ESLint refuses it until it is declared (`eslint.config.js:7`, conventions-app, « Dépendances »).
- `useSeen` already says whether a screen is the one its tab shows, itself shown, even behind a sheet; `useToastRoom` is the model of a screen that tells something above it what it needs.

**Touched**: `app/src/ui/` (`glass/` new, `tabBar.tsx` new, `ProgressRing.tsx` new, `Toast.tsx`), `app/src/features/fiche/`, `app/src/features/review/`, `app/src/features/edition/` (`StoryPager`, `StoryScreen`), `app/src/app/_layout.tsx`, `app/src/app/(tabs)/_layout.tsx`, `app/package.json`, `app/eslint.config.js`. **No change** to `api/openapi.yaml`, the backend, the schema of the copy, a prompt or a fiche schema; no migration. No request is added: `user_id`, private items and the budget are not on the paths touched.

## Goals / Non-Goals

**Goals:** one bar at a time at the bottom of a screen; nothing opaque from side to side; one place in the code that knows how a bar floats; the reader knows where they are in a fiche without opening anything.

**Non-Goals:** those of the proposal.

## Decisions

### D1 — A screen says that it takes the tabs' place

`ui/tabBar.tsx`: `TabBarProvider` (root layout, around `ToastProvider`), `useWithoutTabs()` for a screen, `useTabsHidden()` for `TabsLayout` and the message. The provider keeps the set of the screens that ask; `useWithoutTabs` asks, in a layout effect, while `useSeen()` is true, and withdraws otherwise: a sheet changes nothing, and a screen left in the other tab does not count. When a fiche opens a fiche, the withdrawal of one and the request of the other are in the same commit: `hidden` is never false between them.

`FicheScreen`, `ReviewScreen` and `StoryScreen` call it first, whatever they then show. `TabsLayout` gives `disableHiddenAnimation={reducedMotion}`.

**The inset.** A pushed screen is mounted with the inset of the tab, 83 points; 34 only comes once iOS has hidden the tabs. The provider therefore gives the inset of the root, the one `Toast` already reads, by `useBottomInset()`: it does not move. Everything that measures the bottom of these three screens reads it: `FloatingBar`, `PageFade`, `FicheFooter`, `useVisibleHeight`, `useDock`, `useReadingPosition`, `useReveals`.

**Going back.** iOS tells that a screen has left at `viewDidDisappear` only (`RNSScreen.mm:1694`): the tabs come back once the transition is over, not with it. Accepted: `transitionStart` would show them during a back gesture then given up.

*Not chosen*: reading the route in `TabsLayout` (`useSegments` gives the sheet's route when one is open, and the tabs would come back behind it); `hidesBottomBarWhenPushed`, which this navigator does not offer.

### D2 — One component knows the glass

`ui/glass/Glass.tsx`, the only importer of `expo-glass-effect`, held by ESLint: `GlassView` with `colorScheme={theme.scheme}` when `isGlassEffectAPIAvailable()`, else a `View` on `colors.surface` with a hairline edge. Same props: `radius`, `style`.

`GlassView` waits for an opacity above 0.02, its own and that of its parents (`GlassView.swift`, `isEffectRenderable`). What comes or goes over the page moves by a transform, never by its opacity alone. A pressed control shrinks as anywhere else (`ui/motion/Pressable`); with reduced motion, where nothing shrinks, its content is paler. `isInteractive` is not used: iOS would scale and bounce the glass under a control that already shrinks, and the whole pill of an event under one of its two buttons.

« Réduire la transparence » is followed as « Réduire les animations » is (`ui/useReducedMotion`): the plain surface then, rather than what iOS makes of its glass, which no test sees.

*Not chosen*: `expo-blur`, one more dependency for something that is not the material of the bars next to it.

### D3 — `FloatingBar` floats, `PageFade` is behind all that floats

- `ui/glass/FloatingBar.tsx`: absolute, `lg` from the sides, `floatingBottom()` from the bottom: the root inset, or `lg` where there is none. One function, read by the row of categories too. `box-none`. It rises into place each time it appears, by a transform, as the tabs go down; in the review it goes down after the last card, `lg` past the edge of the screen for the edge and the shadow of the glass, with the curve and the time of the row of categories (`leave`), still mounted but neither touched nor read, and comes back with them; at once with reduced motion. Until it is laid out, its height is the one its controls are known to have (`useBarControlSize`), never 0: what stands above it does not jump. It tells its height **above the root inset**: what depends on it (end of the content, what counts as seen, room of the message) keeps its path.
- `ui/glass/PageFade.tsx`: a view of its own, drawn right after the scroll view and before anything that floats, `pointerEvents="none"`. Two stops: the page's colour at zero alpha, `xxl` above what floats; the same colour, full, at the lower edge of the bar, and down to the bottom of the screen. The review gives it the height of the row and of the buttons, whichever are there: the last page keeps the row alone, and its fade, lower at once: sliding it would show the page under the row while the bar goes down. Without a row, it goes down with the bar (`gone`).
- `BarButton` (`kind: 'glass' | 'ink'`, an icon and a label, a pill higher than a target) replaces `Button` in these bars. `Button` stays in the pages, and in the bars that end a page at the accessibility text sizes.

### D4 — The reading bar

`ReadingBar` replaces `ContentsButton`: a ring, the title of the section, « Sommaire · 2 sur 5 ». `compact`: the ring alone, a target or more with the text size, with the list icon in it; from the review and at the accessibility text sizes.

- **From side to side, it covers the fiche**: its height joins `covered`, as that of the review's bar does. Without it, a short fiche would be « Lu » with its end behind the bar. Alone in a corner at the accessibility sizes, the round one still counts as seen, as today.
- The section is `hereOf`, which « Tu es ici » already uses: same answer in the bar and in the sheet. It is computed in `onScroll` and at each layout that `serve` follows, kept in a `Live` value; only the bar listens to it, and it changes a few times a fiche. A scroll the app makes by itself holds it until `onMomentumScrollEnd`, which iOS tells after an animated scroll too, until a finger takes the fiche, or for a second at most, then until the next scroll, since a jump cut short may never tell its end: a jump over ten sections would play ten slides at once. Nothing else of the fiche is drawn (« A scroll does not redraw the fiche »). The name slides to the next one.
- The ring is two half discs that turn behind two masks (`transform` alone): no drawing library is needed (ADR-0056). It is drawn again when the whole percentage changes, as the bar was, in the colour of the category; its track is `textMuted` at half, since `border` is not seen on dark glass.
- `ReadingProgress`, under the native bar, is kept for a fiche without a reading bar; `above`, in `useContents`, loses the height of the thin bar.
- The offer to resume keeps `FicheFooter`, above the bar.

### D5 — The review and the event

- The review: « Corriger » in glass, « Bien rangé » in ink, in a `FloatingBar`. The row of categories loses its ground from side to side and its edge, and stands on the fade; each tile keeps its own ground, its place, and where a card goes does not change (E10-14 redoes it).
- The two buttons of the review have the same width when the ring is not beside them.
- The event: one glass pill, « Précédente », the place, « Suivante »; the arrows alone at the accessibility text sizes, where the words would go to eight lines. E10-15 redoes it.

### D6 — The message

`ToastView` adds the height of the tabs only when they are there. `useToastRoom` keeps its meaning: a height above the inset, or above the tabs.

## Risks / Trade-offs

- [The inset still changes under the scroll view of iOS while the fiche opens] → nothing of Hippo reads it any more; checked on the simulator with a fiche in progress, resumed, and with a list left at its very bottom.
- [Going back, the tabs come after the transition] → accepted (D1); looked at on the simulator.
- [One more touch to change tab from a fiche] → chosen by Ghislain; the back button and its gesture stay.
- [In jest, the glass is there: `isGlassEffectAPIAvailable()` answers true with the `jest-expo` preset, and cannot be spied on] → the glass is the default case of the tests; the surface without it is tested with `jest.mock('expo-glass-effect')` in the test of `Glass` alone.
- [Tests that measure the height of the tabs under a message] → four files, named in the tasks: what they expect changes with the spec, not to make them pass.

## To check on a device

Once, on the iPhone 18 Pro simulator, light then dark, all together: a fiche from the library (long, with « Reprendre »), from the review, an event, the review; back by the button, by the edge gesture, and by a gesture given up half way; a sheet over a fiche; the message of an event dismissed, over the next one opened; the text at an accessibility size. Also: the texts on the glass over a dark image, then a light one, in both themes; the ring at 0 %; the margins of the bar beside those of the tab bar it replaces; whether the rise is seen, or played under the transition of the screen.

### Seen on 25 December 2026

iPhone 18 Pro simulator, iOS 27, development build, invented contents, light and dark. Good: the tabs leave and come back with the screen, by the button, by a gesture given up half way; the reading bar, its sheet, a jump over three sections, whose name changes once; the review, its two equal buttons, its end and « Précédente »; an event, its message above the bar, then above the tabs; four text sizes. The rise is seen under the transition of the screen.

Put right after it: a grey line of the glass left at the edge of the screen once the bar of the review was gone; the small text on the dark glass, at 4.2:1; the track of the ring, unseen in dark.

Not seen: « Reduce Transparency », which could not be set from outside the simulator (held by a test); VoiceOver; the glass over a photo; 120 Hz.
