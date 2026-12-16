# Design

## Context

`FicheScreen` (`app/src/features/fiche/`, `main` at `15886ef`) is one scroll view under a translucent native bar. At rest its offset is `-useHeaderHeight()`, and no scroll event carries that inset: the `contentInset` of the event is the scroll view's own, zero here (`_scrollViewMetrics`, `RCTScrollViewComponentView.mm`, `react-native` 0.88.2; `docs/dev/conventions-app.md`, « Routes et navigation »). `useReadingPosition` already reads `useHeaderHeight()`; the title of the bar still reads `contentInset`.

Child 0 of the scroll view is the sticky strip: the progress bar, and `ResumeOffer` while it is offered. `ResumeOffer` is in the flow, so everything below it, the template included, moves up by its height when it goes.

Touched: `app/src/features/fiche/` (`FicheScreen.tsx`, `ResumeOffer.tsx`, `useReadingPosition.ts`) and `app/src/testing/renderApp.tsx`. No operation of `api/openapi.yaml`, no migration, no prompt nor schema. No query, no path to the AI, no budget.

## Decisions

### D1. The bar's height comes from `useHeaderHeight()`

`titleShown` is `offsetY + headerHeight > titleBottom`. Same source as the reading position, same meaning: the end of the header is under the bottom of the bar.

### D2. The target leaves out the measured height of the offer

`ResumeOffer` tells its height by `onLayout`; `acceptOffer` takes it off `templateBottom`, which still counts it at that time. The height is measured, never a constant: it follows Dynamic Type.

Rejected: an offer laid over the content (`position: absolute`), which changes the screen and hides the top of the fiche; scrolling only once the template is laid out again, which makes the command depend on an event to come, for the same target.

### D3. The position resumed is the recorded one, not the percentage shown

The offer shows `round(progress × 100)`. From 94.5 % it reads « 95 % », and scrolling to 95 % reaches the threshold of « Lu » (RG-75). `acceptOffer` uses the recorded `progress`; the text does not change.

## Risks / Trade-offs

- Between the press and the next layout, scroll events are measured with the old bottom of the template, 60 points too low: the position reads a little short for a few frames, never too far, so it cannot reach the threshold by itself.
