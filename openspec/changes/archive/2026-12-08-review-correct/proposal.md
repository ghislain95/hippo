## Why

The review lets the user act only on what is wrong (RG-71), but today an item of the review cannot be corrected from it: the change `review` (E5-06) left « Corriger… » aside until the Fiche's Corriger sheet existed. That sheet is now on `main` (change `item-fiche`, PR #61), opened by an item id through `correctionHref(id)`, so the review can offer it and E5-06 can be closed.

## What Changes

- A long press on an item of the review's « Rangés cette nuit » list opens the native iOS context menu (mockup S2) with « Ouvrir » and « Corriger… »; « Ouvrir » does what a touch does, « Corriger… » opens the existing Corriger sheet (`/correct/<id>`, mockup S3) above the review.
- The same two gestures are offered to VoiceOver as accessibility actions of the item's card, as Explorer's rows do (`ui/menuAccessibility`).
- The correction goes through the item writes queue, with or without network (RG-102), exactly as from the fiche: nothing new is written by the review itself. Closing the sheet comes back to the review, which keeps the review it read (no new `GET /api/review`) and whose card shows the correction at once, as the copy shows it with the pending writes.
- The card keeps its look; its style becomes one flattened object and its role `role="button"`, as required by `ui/ContextMenu`.

The gesture is fully decided: long press, native menu, label « Corriger… », sheet titled « Corriger » with category, type and tags (Ghislain, 7 December 2026; mockups S2 and S3 of `review-mockups.html`, validated with the change `review`). No question is open.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `review-screen`: a new requirement, « An item of the review can be corrected from its context menu ».

## Impact

- Story: E5-06 (Revue), its last open point. Rules: RG-60, RG-70, RG-71, RG-73, RG-102. ADRs: ADR-0012 (Expo app), ADR-0018 (online review, unchanged), ADR-0027 (no content in logs).
- Code: `app/src/features/review/ReviewItemRow.tsx` (context menu, accessibility actions), its texts and tests. The Corriger sheet (`features/classification/CorrectSheet.tsx`) and the writes queue are reused unchanged.
- AI cost: none. Private items: none (a correction is a manual write, never sent to the AI; a private item is corrected like the others, RG-102). Persisted data: none beyond the existing writes queue; no migration of the copy. API contract: none. Prompt and fiche schemas: none. Dependencies: none.
- User QA: yes (deferred to the grouped QA): the long press on an item of the review, the menu, the sheet and the card after the correction, online and offline.

## Non-goals

- Any change of the Corriger sheet itself, of the writes queue or of `backend/`, `api/openapi.yaml` and generated code.
- Correcting a proposal (category or type) from the review: its gestures stay Accepter, Renommer, Fusionner.
- Other gestures on an item of the review (pin, delete, mark private): not in the mockups.
- Reading the review again after a correction: the review shown stays the one read at opening (ADR-0018).
