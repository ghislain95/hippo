# Tasks

Ghislain chose on the mock-up on 25 December 2026 (`proposal.md`, « Decided by Ghislain »). No contract, no migration, nothing to generate. After PR 142 is merged. Before each group: `graphify affected` on the brick it changes. Each group leaves `make check` green and is a commit of its own.

## 1. The trial

- [x] 1.1 The throwaway patch of `design.md` (« The trial »), in the working tree only, never committed.
- [x] 1.2 One pass on the simulator, iPhone 18 Pro, over Q1 to Q9; then it is shut down.
- [x] 1.3 The nine answers in the table of `design.md`; what a « no » drops is removed from the deltas and from the groups below; `openspec validate cards-that-open --strict`; the patch is thrown away.

## 2. The cards of Aujourd'hui grow

- [x] 2.1 `renderApp`: the doubles of `ZoomLink` and `ContextMenu` on the real `useZoom`, noting how a screen was opened; `startReturn()` and `endReturn()` (D9). Every existing test stays as it is.
- [x] 2.2 Failing tests: « A card that grows keeps its gestures », « With reduced motion a card opens by a push », « The card of an item read further takes its fiche back », « A fiche never goes back into the card of another item », « Aujourd'hui is up to date before the fiche closes », « The page keeps still while a card grows », « The cover still stretches in a fiche opened by a push ».
- [x] 2.3 `ui/zoom.ts`, `ZoomLink` on it, `opens` of `ContextMenu` (D2). As they are: the tests of the six other rows with a menu.
- [x] 2.4 `ItemCard` and `ForgottenBlock` open by growing; `ResumeCard` and `ForgottenBlock` keyed by item; the comments that say « push » corrected (D1, D3).
- [x] 2.5 `ui/useStillWhileOpening.ts` around `useToday` in `TodayScreen` and `useStops` in `DiveScreen` (D3).
- [x] 2.6 Documentation: `docs/dev/conventions-app.md` (« Ouvrir avec le zoom natif », « Menu contextuel »), `app/CLAUDE.md` if its line on `ContextMenu` changes, `docs/dev/testing.md` (the return of a screen), `docs/spec-v1.md` (Aujourd'hui).

## 3. A touch right after a return

- [x] 3.1 Failing tests: « A card touched at the end of a return opens », « A return called off keeps no touch ».
- [x] 3.2 The three cases of a press in `useZoom`, and its one slot (D7).
- [x] 3.3 Documentation: `docs/dev/conventions-app.md`, with the pull request of react-native-screens that would make it useless.

## 4. The tile and the fiche

- [x] 4.1 Failing tests: « Each card opens its screen by growing from itself », « What is not a card opens by a push », « Two touches open one screen », « A page opened from its tile is pulled to sync ». As they are: the tests of `useOpenLibrary` and of `CategoryTile`.
- [x] 4.2 `opens` of `CategoryTile`, its function in `openLibrary.ts`, `ClosesFromEdge` on the page of a list (D4).
- [x] 4.3 Failing test: « A fiche never read arrives as its card grows », in place of « A fiche opened by the zoom does not arrive »; « The titles of a fiche already read are simply there » on the review.
- [x] 4.4 `plays` without `!zoomed` (D8).
- [x] 4.5 `ui/motion/useTransitionValues.ts`; failing tests: « The tabs come back as a fiche goes into its card », « A fiche closed over a screen without tabs does not bring them back », « What covers a whole fiche does not bring the tabs back »; then the watch of the closing in `FicheScreen` (D10). As they are: the other scenarios of the tabs.
- [x] 4.6 Documentation: `docs/dev/conventions-app.md` (`openLibrary`, the pull and the edge, the tabs at a return), `docs/spec-v1.md` (Bibliothèque, Fiche).

## 5. The neighbours make room

- [x] 5.1 Failing tests, pure, on `partingOf`: the side, the way and the share of each place, one or two tiles a line.
- [x] 5.2 Failing tests on the shelves: « The neighbours part as a tile opens », « The neighbours come back with the shelves », « The neighbours are never left apart », « A tile that unfolds moves no neighbour », « The neighbours stay still with reduced motion ».
- [x] 5.3 `aside` in `movements.ts`, `parting.ts`, the lines, the panels and the tile beside in `CategoryTiles` (D6). As they are: the tests of the curves that glide and of the shadows.
- [x] 5.4 Documentation: `docs/glossary.md` (« Place faite »), `docs/dev/conventions-app.md` (table of movements), `docs/spec-v1.md` (Bibliothèque).

## 6. The card settles

- [x] 6.1 Failing tests on the brick, with the real engine (`ui/motion/Landing.test.tsx`), then on the screens: « A card settles once », « A card settles when it lands, not when the finger lets go », « A card that settles can be touched », « What did not come back settles nothing ».
- [x] 6.2 `settle` and `ring` in `movements.ts`, `Landing` and its signal (D5).
- [x] 6.3 `Landing` around `ResumeCard`, `DiveCard` and `CategoryTile`. As they are: the tests of the thread and of the places of « Plonger ».
- [x] 6.4 « VoiceOver is on the card again », failing, then the focus at `transitionEnd`.
- [x] 6.5 « Nothing more moves by itself », against the lists of `living.test.tsx`, which do not change.
- [x] 6.6 Documentation: `docs/glossary.md` (« Atterrissage »), `docs/dev/conventions-app.md` (« Mouvement »), `docs/spec-v1.md` (Aujourd'hui, « Plonger », Bibliothèque). `docs/backlog.md` (E10-13, E10-17) at the archive only.

## 7. Integration checks

- [x] 7.1 `make check` is green.
- [x] 7.2 `code-reviewer` on the uncommitted diff, `/web-design-guidelines` and `/review-animations`, findings settled.
- [x] 7.3 One pass on the simulator, iPhone 18 Pro, over what `design.md` lists under « Seen on the simulator, at the end »; then it is shut down.
- [x] 7.4 `/opsx:verify`: every scenario of the deltas named by a test.
- [x] 7.5 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
