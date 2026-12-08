# Design

## Context

See proposal.md, « Why ». What exists on `main`:

- `features/review/ReviewItemRow.tsx` draws an item of the review as one `Pressable` (`accessibilityRole="button"`, a style function of `pressed`) whose touch does `router.navigate('/item/[id]')` in the Aujourd'hui tab (review design D6). No context menu.
- `features/classification/index.ts` exports `correctionHref(itemId)` → `/correct/<id>`, the root formSheet `app/correct/[id].tsx` that renders `CorrectSheet`. The sheet reads the item through the copy, writes each changed field through `useItemWrites` and the queue (RG-102), and closes itself (`useCloseSheet`).
- `ui/ContextMenu` is the only user of `Link.Menu`; its child must be one `Pressable` with a flattened style and `role`, not `accessibilityRole` ([conventions, « Écritures de gestion »](../../../../docs/dev/conventions-app.md#écritures-de-gestion); explore design D4). `ui/menuAccessibility` turns the same actions into VoiceOver actions. Explorer's `ExploreRow` is the reference use.
- The review reads `GET /api/review` once per opening (`useReview`, no refetch on focus or reconnect); the cards come from the copy (`useReviewEntries`, `reviewEntries`), whose `items.summary` carries the overlay of the pending writes (`features/offline/overlay.ts`), so a correction shows on the card as soon as the queue has it.

Folders touched: `app/src/features/review/` only. No Go package, no `api/openapi.yaml` operation or schema, no migration of the copy or of the queue, no prompt or fiche schema change. `user_id` filtering, the private-item guarantee and the budget check are not on any path touched: the correction is the existing `PATCH /api/items/{id}` of the queue, a manual write never sent to the AI.

## Goals / Non-Goals

**Goals:** the requirement « An item of the review can be corrected from its context menu » of the delta spec, with the sheet and the queue reused as they are.

**Non-Goals:** any edit of `features/classification/` or `features/offline/`; a menu on the proposals; disabling the menu while a proposal write waits (below, D3).

## Decisions

### D1 — The card is the child of `ui/ContextMenu`, as Explorer's rows

`ReviewItemRow` wraps its `Pressable` in `ContextMenu` with two `MenuAction`s and spreads `menuAccessibility(actions)` on it. Following the `ContextMenu` contract: `role="button"` instead of `accessibilityRole`, the style passed through `StyleSheet.flatten`, the pressed background kept by `onPressIn`/`onPressOut` in a `useState`. The look of the card does not change.

Alternative: a separate « ⋯ » button on the card. Rejected: mockup S2 is a long press, and Explorer already set the pattern.

### D2 — « Ouvrir » is the touch, « Corriger… » pushes `correctionHref(id)`

« Ouvrir » calls the same function as `onPress` (`router.navigate` to `/item/[id]`), so the two cannot drift. « Corriger… » calls `router.push(correctionHref(summary.id))`, the only entry `features/classification` gives other features (item-fiche design D16), as the fiche does. The sheet is a root formSheet: it opens above the tabs and its close goes back to the review with its state (the review is not unmounted, so `useReview` does not read again). Icons: `arrow.up.forward.app` for « Ouvrir » (checked at build by the `IconName` type of `ui/Icon`), `slider.horizontal.3` for « Corriger… » as the fiche's menu. Texts in `features/review/texts.ts` (`Ouvrir`, `Corriger…`), the fiche's label repeated rather than imported across features.

### D3 — The menu is never disabled

A correction is an item write of the queue (RG-102): it works offline and does not wait for the management write in progress (`useClassificationWrites` lock). So « Corriger… » stays enabled while « Envoi au serveur… » is shown and without network. Alternative: disable it with the proposal buttons; rejected, it would refuse a gesture RG-102 allows.

### D4 — An item the copy does not hold yet

An item answered by the review but not yet in the copy (the sync requested at opening has not brought it) opens a sheet that says « Cet élément n'est plus dans ta bibliothèque. » until the sync brings it, then shows its values (`CorrectSheet` reads the copy reactively). A touch on such a card shows the same on the fiche. Kept as is: the case is transient (sync requested at the opening of the review) and the sheet is out of scope.

## Tests

Route tests in jest on the real routes (`renderApp`), real SQLite copy and queue, fake servers ([testing.md](../../../../docs/dev/testing.md)). The native menu is replaced by its child in jest (`testing/renderApp.tsx`), so the gestures are reached through the card's accessibility actions; `menuChildStyles()` guards the flattened style. One test per scenario of the delta, in `features/review/correct.test.tsx`.

## Risks / Trade-offs

- [The `Link` of the menu changes the card's accessibility or layout on iOS] → D1 follows the contract proven on Explorer; checked on the iPhone 18 Pro simulator; `menuChildStyles()` guard.
- [A long press on a card inside a `FlatList` conflicts with scrolling] → same as Explorer's list, checked on the simulator.
- [D4's message is misleading for a few seconds] → transient; noted for the grouped QA.

## Migration Plan

None: app only, no data change. Rollback is reverting the commit.

## Implementation notes

- Simulator check (iPhone 18 Pro, iOS 27, local test backend with three fictitious items marked analysed, 2026-12-08): the cards keep their R2 layout; a long press opens the native menu « Ouvrir » / « Corriger… » with their icons (mockup S2); « Corriger… » opens the sheet « Corriger » above the review; changing the type to Article technique and « OK » shows it on the card at once, the server stored the `PATCH` (`user_edited` `content_type`) and the review was read once; « Ouvrir » opens the item with « ‹ Revue de la nuit » as back. Not checked on the simulator: the offline correction and VoiceOver; covered by jest, left to the grouped QA.
- Review: the jest mock of `ui/ContextMenu` (`testing/renderApp.tsx`) now records the titles of each menu by its child's `testID` (`menuTitlesOf`) and the styles per child (`menuChildStylesOf`), so the native menu's actions are asserted, not only the VoiceOver ones.
