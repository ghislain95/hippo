# Design

## Context

`FicheScreen` (`app/src/features/fiche/`, `main` at `425c54f`) is one scroll view under a translucent native bar, with `contentInsetAdjustmentBehavior="automatic"`. Its child 0 is a strip made sticky by `stickyHeaderIndices={[0]}`: the progress bar, and `ResumeOffer` while it is offered.

React Native computes where a sticky child sticks from the `contentInset` prop alone (`_scrollAnimatedValue.setOffset(this.props.contentInset?.top ?? 0)`, `Libraries/Components/ScrollView/ScrollView.js:849`, `react-native` 0.88.2). iOS adds the height of the native bar to another inset, which it never reads. `docs/dev/conventions-app.md` (« Routes et navigation ») already forbids `stickyHeaderIndices` under a native bar for that reason.

`useReadingPosition` takes the offer from `openedWith`, the reading at the opening, taken once. Its effect on `analyzedAt` forgets what was measured on a fiche replaced by a sync, but the offer is not part of it.

Touched: `app/src/features/fiche/` (`FicheScreen.tsx`, `useReadingPosition.ts`). No operation of `api/openapi.yaml`, no migration, no prompt nor schema. No query, no path to the AI, no budget.

## Decisions

### D1. The progress bar is laid over the scroll view, at the height of the native bar

The bar leaves the content: a view after the scroll view, `position: 'absolute'`, `top: useHeaderHeight()`, full width, without touches. Nothing has to follow the scroll, so nothing can lag or drift.

It comes **after** the scroll view: `react-native-screens` looks for the scroll view of a screen by going down the first subviews only (`RNSScrollViewFinder.mm`, 4.31.0). « Le premier enfant d'un écran est sa vue qui défile » still holds; « et le seul à la racine » is relaxed in the conventions to allow a view laid over it, after it.

Rejected: giving the height of the bar as `contentInset` with the automatic adjustment off, which gives up the insets iOS keeps right for both bars; moving the bar with an animated value bound to the scroll, which does by hand what a fixed view does for free.

### D2. The offer stays in the content, and the content keeps its layout

`ResumeOffer` stays the first thing of the content, no longer sticky: any scroll by the user removes it (RG-76), so it never had to stick. The target of « Reprendre » is computed as before: the height measured by `onOfferLayout` still counts in the bottom of the template while the offer is shown. With a fiche, the first child of the content keeps the height of the progress bar as its top padding: nothing moves at rest, and the bar covers nothing of the offer.

Rejected: the offer laid over the content with the progress bar, which would hide the top of the fiche (already rejected by the design D2 of `fix-fiche-title-and-resume`) and make its height leave the target.

### D3. The offer belongs to the analysis it was made for

`offer` is null unless the `analyzedAt` of the opening is still the one of the fiche shown. It is derived while rendering, with no state to reset: there is no render where the new fiche shows the former offer. The new fiche has a position of 0 (RG-62), so it has nothing to offer instead.

## Risks / Trade-offs

- The height of the native bar is told by an event: for the first frames the progress bar may be at the default height `expo-router` assumes. Checked on the simulator.
- Jest draws no native bar: the test proves that the progress bar is out of the content and placed at the height of the bar, the simulator proves that it shows.
