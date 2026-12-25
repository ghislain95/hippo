# Tasks

Ghislain chose on the mock-up on 25 December 2026 (`proposal.md`, « Decided by Ghislain »).

## 1. Decision and dependency

- [x] 1.1 `docs/adr/0057-barres-flottantes-en-verre.md` and the index; stories E10-12 to E10-17 in `docs/backlog.md`.
- [x] 1.2 `npx expo install expo-glass-effect`: declared at the version already compiled, the lock file unchanged but for it; ESLint allows it in `ui/glass/Glass.tsx` alone, in each `no-restricted-imports` block.

## 2. The tabs leave

- [x] 2.1 Failing tests: the six scenarios of « The tabs leave where one reads or sorts » (« stayed hidden all along »: every value given to `hidden` is recorded, not the last one), « A tab keeps its place », « A message still shown when an event is opened is above its bar », « The bar is at its place before the tabs are gone ».
- [x] 2.2 `ui/tabBar.tsx`, `TabsLayout`, the three screens, `useBottomInset` in all that measures their bottom, `Toast` (D1, D6). The tests that count the tabs under a message follow the new spec: `StoryScreen`, `CategoryDock`, `review/fiche`; `FilingSheet` if its screen is a fiche.

## 3. What floats

- [x] 3.1 Failing tests: « Glass where iOS has it », « A plain surface without the glass », « A press is seen with reduced motion », « No opaque band at the bottom », « The row of categories stays over the fade », « Large texts end the page with the buttons ».
- [x] 3.2 `Glass`, `FloatingBar`, `PageFade`, `BarButton` (D2, D3).

## 4. The review and the event

- [x] 4.1 Failing test: « The end of the page is above the bar »; the texts, roles and actions of the review and of the event unchanged, and all that is alive on them (cards, flights, mascot): their tests kept as they are.
- [x] 4.2 `ItemButtons`, `ProposalButton`, `ReviewDeck`, `ReviewBar`, `CategoryDock`, `StoryPager`; `BottomBar` deleted (D5).

## 5. The reading bar

- [x] 5.1 Failing tests: « The reading bar names the section reached », « What the reading bar covers is not read yet », « A short fiche whose end is under the reading bar is not read », « Below the last section the bar says where one is », « The ring alone leaves its room to a large text », « One progress at a time ». `ficheProgress()` of `renderApp` reads the ring, or the thin bar without one.
- [x] 5.2 `ProgressRing`, `ReadingBar`, the live section in `useContents`; `ContentsButton` deleted (D4).

- [x] 5.3 What the reviews found, failing tests first: « What stands above the bar does not jump », « The bar goes down after the last card », « Reduced transparency takes the glass away », « The bar of an event stays low with a large text », « A jump over several sections changes the name once », the value VoiceOver reads; a true test of « A tab keeps its place », and `pressTab` refused while the tabs are hidden; the inset of the tabs ignored by each screen that measures its bottom.
- [x] 5.4 What the simulator and the second review found, failing tests first: nothing of the bar left at the edge once it is gone, the texts and the ring readable on dark glass, the name of the section freed when a jump is cut without an end, « An event without neighbour nor place has no bar », the height known beforehand on an iPhone without a home indicator.

## 6. Documentation

- [x] 6.1 `docs/spec-v1.md` (navigation, revue, événement and its message, fiche, « Sommaire »), `docs/dev/conventions-app.md` (« Interface »: a bar at the bottom of a screen; the insets, the bar of progress; « Dépendances »), `app/CLAUDE.md`, `docs/glossary.md` if a word is new.

## 7. Integration checks

- [x] 7.1 `make check` is green.
- [x] 7.2 `code-reviewer` on the uncommitted diff and `/web-design-guidelines`, findings settled.
- [x] 7.3 The grouped check of `design.md` (« To check on a device »), once.
- [x] 7.4 `/opsx:verify`: every scenario of the deltas named by a test.
- [x] 7.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)
