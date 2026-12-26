# Tasks

No contract, no migration, nothing to generate. After `filing-sheet` is merged: rebase first. Before each group: `graphify affected` on the brick it changes. Each group leaves `make check` green and is a commit of its own. One jest at a time, on the files of the group; the whole suite by `make check` only.

Group 2 waits for the answer to open question 1 of `proposal.md` (RG-123). Group 1 does not.

## 1. The rules, and what moves without changing

- [ ] 1.1 `docs/metier.md`: RG-122 completed, dated, in the words of `design.md` (« Rules to write »); RG-123 only once Ghislain has answered. `docs/glossary.md`: « Carte d'un événement », « Devant », « Carte de fin », « Écran de l'événement » completed (skill `domain-modeling`).
- [ ] 1.2 `drawnPages.ts` and its test to `ui/motion/`, `ClosingWatch.ts` to `ui/motion/`, `Wave.tsx` and its test to `ui/art/`, `Look`, `ON_WATER` and `WATER` to `ui/art/water.ts` (D3, D9, D15). Imports only; as they are: every test of « Pas à pas », of the fiche and of the scene.
- [ ] 1.3 `Landing` split into `Settling` and `Landing` (D10). As they are: `Landing.test.tsx`, `landing.test.tsx`.
- [ ] 1.4 Documentation: `docs/dev/conventions-app.md` (the paths of « Pas à pas » and of the scene, « Atterrissage »).

## 2. The cards side by side

- [ ] 2.1 Failing tests, pure, on `cardsOf` and the way to the neighbours: the three sections in order, the folded ones, the dismissed ones left out, the one asked for kept, the last card. They replace those of `walkOf` and `hasPager` in `navigation.test.ts`.
- [ ] 2.2 `cards.ts`, `StoryCards.tsx`, `StoryCard.tsx` without its colours nor its foot, by the push of today (D1 to D4). The helper `turnTo`; the existing tests of `StoryScreen.test.tsx` go through it and say the same.
- [ ] 2.3 Failing tests: « A swipe brings the next event, then the one before », « A swipe files nothing », « A card left is at its top when it comes back », « The cards stay the same while the screen is open », « A link to a dismissed event shows its card », « An edition made again closes the cards »; then the code.
- [ ] 2.4 Failing tests: « Three cards are drawn whole at most », « The neighbours wait for the screen to be open »; then the code.
- [ ] 2.5 Failing tests: « A card let back stays unread », « A card that goes by without stopping stays unread », « An event made unread is read when its card comes back »; then in front and at rest (D5). As they are: the three scenarios of today on the reading.
- [ ] 2.6 Failing tests: « Suivante skips a dismissed event » and « Suivante crosses the folded events » as the delta has them, « The only event of an edition leads to its end »; then the bar (D6). The two tests of the bar that goes down leave, with `hadPager`.
- [ ] 2.7 Failing tests: « The title gives the way to the neighbours », « VoiceOver reads the card in front alone »; as they are: « A tag and an article say where they go », « Every control of the screen is tall enough », « The focus follows Suivante » (D14).
- [ ] 2.8 Documentation: `docs/spec-v1.md` (« L'écran de l'événement »), `docs/dev/conventions-app.md` (the cards beside « Pas à pas »), `docs/dev/testing.md` (`turnTo`).

## 3. The last card

- [ ] 3.1 Failing tests: « Reaching the last card marks nothing », « The edition is finished from its last card », « An edition that could not be kept as read is still to read », « A previous morning ends without « J'ai terminé » », « An edition already read ends without « J'ai terminé » »; « Reaching the end does not make the edition read » as the delta has it.
- [ ] 3.2 `EndCard.tsx`, its words, `cardInFront.ts` with what was finished here, the focus in `MorningEdition` (D8). As they are: the tests of « J'ai terminé » in the list.
- [ ] 3.3 Documentation: `docs/spec-v1.md` (« J'ai terminé », « Matins précédents »).

## 4. The line grows

- [ ] 4.1 Failing tests: « The line of an event grows into its card », « A line that grows keeps its gestures », « A line touched at the end of a return opens », « The edition keeps still while a line grows ». As they are: `gestures.test.tsx`, but for how a line opens.
- [ ] 4.2 `opens` of `StoryRow`, `AppleZoomTarget` around the head of the card opened, `useStillWhileOpening` in `TodayScreen` and `PastEditionScreen` (D9).
- [ ] 4.3 « The tabs come back as the cards of an edition close », failing, then `ClosingWatch` in `StoryScreen`. As they are: the other scenarios of the tabs.
- [ ] 4.4 Documentation: `docs/dev/conventions-app.md` (« Ouvrir avec le zoom natif »: the line of an event, `AppleZoomTarget`), `docs/spec-v1.md` (« Toucher une ligne »).

## 5. The return

- [ ] 5.1 Failing tests: « The cards never go back into the line of another event », « A dismissed event takes its card back into no line »; `fakeZoom` learns `aims`; then `aims` in `ui/zoom.ts` and `ContextMenu` (D10). As they are: every test of `cards-that-open`.
- [ ] 5.2 Failing tests: « The list is at the line of the event read last », « The line touched is where it was left », « The list is at its end after the last card », « A list folded meanwhile is not moved », « A folded event read in its card is shown by the list ».
- [ ] 5.3 `bring` in `TodayScreen` and `PastEditionScreen`, the measure in `EditionView`, the fold in `EditionSection`.
- [ ] 5.4 Failing tests: « The line of the event read last settles », « The cards closed on no event settle nothing »; then `Settling` around a line and one `LandingWatch` for the list. As they are: « Nothing more moves by itself », the tests of the thread and of the places of Aujourd'hui.
- [ ] 5.5 Documentation: `docs/dev/conventions-app.md` (`aims`, `cardInFront`, the list that follows), `docs/dev/testing.md` (`closesInto` after a swipe), `docs/glossary.md` (« Atterrissage » completed).

## 6. The look and the movements of a card

- [ ] 6.1 Failing tests: « Each section has its colour, and its title is readable », « The event that leads keeps its curves », « At the largest texts the card is its text »; then the head and the foot (D11).
- [ ] 6.2 `followNativeScroll` extended to `x`. Failing tests, real engine: « A neighbour grows as it comes in front », « One vibration for each card under the finger », « With reduced motion a button shows its card at once »; then `useCardPlace.ts`, its values in `movements.ts`, `tick()`, `Relay` in the bar (D13).
- [ ] 6.3 « A text brought in front is simply there », failing, then the entrance of the card opened.
- [ ] 6.4 Failing tests: « The mascot reads at the foot of an event and sleeps at the end », « The cards never show two mascots at once », « The cards at the largest texts have no mascot »; then the mascot, the sea of the last card, what moves by itself named by a test. As they are: the other scenarios of the places of the mascot.
- [ ] 6.5 Documentation: `docs/dev/conventions-app.md` (table of movements, where the mascot is, the colours of the heads), `docs/spec-v1.md` (the card).

## 7. The sea at the end of the list

- [ ] 7.1 Failing tests: « The sea rises with the scroll », « With reduced motion the sea is at its place », « What is written on the sea is readable »; then `EditionEnd` (D13, D15). As they are: the texts and the button of the end, `moving()` on Aujourd'hui, « Aujourd'hui never shows two mascots at once ».
- [ ] 7.2 Documentation: `docs/spec-v1.md` (the end of the edition), `docs/dev/conventions-app.md` (« Ce que coûte une boucle », if its count changes).

## 8. Integration checks

- [ ] 8.1 `make check` is green.
- [ ] 8.2 `code-reviewer` on the uncommitted diff, `/web-design-guidelines` and `/review-animations`, findings settled.
- [ ] 8.3 One pass on the simulator, iPhone 18 Pro, both themes, then it is shut down: the line that becomes the head, and the line of the event that leads; the pull that closes, on a short card and on a long one scrolled then back at its top; the left edge on a card in the middle; a quick swipe passes one card; the first card pulled to the right; the return after a swipe, over the right line, from Aujourd'hui and from a previous morning, then after a swipe and back; the height of the bar as the screen opens; the last card and « J'ai terminé »; the largest texts; reduced motion. What fails takes the way back of `design.md`, « Risks », and the design says so.
- [ ] 8.4 `/opsx:verify`: every scenario of the deltas named by a test.
- [ ] 8.5 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
