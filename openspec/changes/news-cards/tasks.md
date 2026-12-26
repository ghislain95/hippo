# Tasks

No contract, no migration, nothing to generate. After `filing-sheet` is merged: rebase first. Before each group: `graphify affected` on the brick it changes. Each group leaves `make check` green and is a commit of its own. One jest at a time, on the files of the group; the whole suite by `make check` only.

The words of the rules come first (2.1): they are in `design.md`, « Rules to write ». Until group 3, the bar, the envelope and the buttons of today stay, on the card in front; until group 4, the last event has nothing after it.

## 1. The rules, and what moves without changing

- [x] 1.1 `docs/metier.md`: RG-122 completed, dated, in the words of `design.md` (« Rules to write »); RG-123 only once Ghislain has answered. `docs/glossary.md`: « Carte d'un événement », « Devant », « Carte de fin », « Écran de l'événement » completed (skill `domain-modeling`).
- [x] 1.2 `drawnPages.ts` and its test to `ui/motion/`, `ClosingWatch.ts` to `ui/motion/`, `Wave.tsx` and its test to `ui/art/`, `Look`, `ON_WATER` and `WATER` to `ui/art/water.ts` (D3, D9, D15). Imports only; as they are: every test of « Pas à pas », of the fiche and of the scene.
- [x] 1.3 `Landing` split into `Settling` and `Landing` (D10). As they are: `Landing.test.tsx`, `landing.test.tsx`.
- [x] 1.4 Documentation: `docs/dev/conventions-app.md` (the paths of « Pas à pas » and of the scene, « Atterrissage »).

## 2. The cards side by side

- [x] 2.1 `docs/metier.md`: RG-122, RG-123, RG-125, RG-128, RG-133, dated 26 December 2026, in the words of `design.md` (« Rules to write »). `docs/glossary.md`: « Écran de l'événement », « Carte d'un événement », « Devant », « Garder », and « Barre d'actions » (skill `domain-modeling`). `docs/backlog.md`: E10-15.
- [x] 2.2 Failing tests, pure, on `cardsOf`, the neighbours and what is passed between two stops: the three sections in order, the folded ones, the dismissed ones left out, the one asked for kept; from a stop to one three cards further, back, to itself. They replace those of `walkOf` and `hasPager` in `navigation.test.ts`.
- [x] 2.3 `cards.ts`, `StoryCards.tsx`, `StoryCard.tsx` without its colours nor its foot, by the push of today (D1 to D4), under the bar of today. The helper `turnTo`; the existing tests of `StoryScreen.test.tsx` go through it and say the same. The two tests of the bar that goes, or is not there, without a neighbour leave, with `hadPager`.
- [x] 2.4 Failing tests: « A swipe brings the next event, then the one before », « A swipe files nothing », « A card left is at its top when it comes back », « The cards stay the same while the screen is open », « A link to a dismissed event shows its card » (« Écartée » is in the head from here), « An edition made again closes the cards »; then the code.
- [x] 2.5 Failing tests: « Three cards are drawn whole at most », « The neighbours wait for the screen to be open »; then the code.
- [x] 2.6 Failing tests: « A card passed without stopping is read », « A card let back stays unread », « A card reached as the screen closes is read »; then in front, stopped and passed (D5). As they are: « An event opened is read », « A read event opened again sends nothing ».
- [x] 2.7 Failing tests: « The title gives the way to the neighbours », without « Fin », and « VoiceOver reads the card in front alone »; then the code (D14). As it is: « A tag and an article say where they go ».
- [x] 2.8 Documentation: `docs/spec-v1.md` (« L'écran de l'événement »: the cards, what is read), `docs/dev/conventions-app.md` (the cards beside « Pas à pas », the route of an event), `docs/dev/testing.md` (`turnTo`).

## 3. The bar of actions

- [x] 3.1 Failing tests on the hook: an « Annuler » after the event of the hook has changed, after it has left, and while the capture is on its way; then « Annuler » that carries what it undoes: `pageOf` in `useKept.ts`, the follow found again by the place of its event, no more `undoBy` nor `awaited` in `useStoryActions` (D12). Also « « Annuler » stops a follow the other iPhone had made » and « A keeping without network says so » as the delta has it. As they are: the rest of `gestures.test.tsx`, `undoKeep.test.tsx`, `replay.follows.test.ts`.
- [ ] 3.2 Failing tests: « The place gives the way to who does not swipe », without « Fin », « Suivante skips a dismissed event » and « Suivante crosses the folded events » as the delta has them; then `headerPlace` and its menu (D6). `StoryPager.tsx` leaves, with « The bar of an event stays low with a large text ».
- [x] 3.3 Failing tests, pure: `cardActions`, the four places for each state of an event, their words, icons, labels, hints and reasons, an event without identifier, a server without follows, the medium chosen. Then `cardActions.ts`; `useStoryActions` learns the medium chosen and to put a dismissed event back.
- [ ] 3.4 `ui/glass/BarAction.tsx` and `ActionBar.tsx` (D7), `Swell` that may not wait, `UNDO_AFTER_MS` in `ui/`. Failing tests first: « The bar acts on the card in front », « Each action shows that it is done, and the same touch undoes it », « An action that cannot be done says why », « An action done is felt once », « The second of a double touch does nothing », « The actions of an event share one glass », « An older server gives fewer actions ». As they are: `Swell.test.tsx`, the tests of the review and of the filing sheet.
- [ ] 3.5 The envelope leaves the native bar. Failing tests: « An event made unread is read when its card comes back », « An event made unread on its screen stays unread » as the delta has it.
- [ ] 3.6 The buttons leave the card: `KeepRow`, `KeepOffer`, `KeptLine` and `FollowRow` say, `StoryCards` holds the medium chosen. Failing tests: « A medium chosen stays chosen », « An event told only by media that refuse the AI », « A page captured before is already there », « An item with something to lose is not undone here », « Without network an item already sent is not undone », « An event of media that refuse the AI cannot be followed », « Ten follows leave no room », « A follow is stopped from its event » as the deltas have them. What is touched changes, and nothing of the server nor of the texts, in « Keeping is undone before it was sent », « Keeping is undone after it was sent », « A capture whose answer was lost is undone whole », « An annotation made on the other iPhone is not lost », « An event is followed in one gesture », « An event followed on the other iPhone is followed here ». As they are: the other scenarios of keeping and of following. `library/drop.test.tsx` keeps the rows, without the ink drop of the buttons that left.
- [ ] 3.7 Failing tests: « A dismissed event gives way to the next », « A dismissal is undone from its card », « « Annuler » undoes the event it names », « « Annuler » works once the cards are closed »; then the code (D4, D12).
- [ ] 3.8 Failing tests: « The four actions hold at every standard text size », « At the largest texts the actions end the card », « An action says what it is, what it does and why it cannot », « The focus follows the gesture » (keeping, then following), « The focus follows Suivante », « Every control of the screen is tall enough », « Every control to keep is tall enough », « Every control to follow is tall enough »; then the code. As the deltas have them: « No opaque band at the bottom », « The end of the page is above the bar », « A message still shown when an event is opened is above its bar ».
- [ ] 3.9 Documentation: `docs/spec-v1.md` (« L'écran de l'événement », « L'écran d'une suite », « Garder », « Suivre », « Message »), `docs/dev/conventions-app.md` (« Garder une nouvelle », « Suivre une nouvelle », « Une seule liste d'actions », the bars of glass with `BarAction`, `headerPlace`).

## 4. The last card

- [ ] 4.1 Failing tests: « Reaching the last card marks nothing », « The edition is finished from its last card », « An edition that could not be kept as read is still to read », « A previous morning ends without « J'ai terminé » », « An edition already read ends without « J'ai terminé » »; « Reaching the end does not make the edition read » as the delta has it.
- [ ] 4.2 `EndCard.tsx`, its words, `cardInFront.ts` with what was finished here, the focus in `MorningEdition` (D8). As they are: the tests of « J'ai terminé » in the list.
- [ ] 4.3 Failing tests: « The only event of an edition leads to its end », « The bar goes down on the last card », « The last event dismissed gives way to the end »; « Fin » in « The place gives the way to who does not swipe », « Suivante skips a dismissed event » and « The title gives the way to the neighbours »; then the code.
- [ ] 4.4 Documentation: `docs/spec-v1.md` (« J'ai terminé », « Matins précédents »).

## 5. The line grows

- [ ] 5.1 Failing tests: « The line of an event grows into its card », « A line that grows keeps its gestures », « A line touched at the end of a return opens », « The edition keeps still while a line grows ». As they are: `gestures.test.tsx`, but for how a line opens.
- [ ] 5.2 `opens` of `StoryRow`, `AppleZoomTarget` around the head of the card opened, `useStillWhileOpening` in `TodayScreen` and `PastEditionScreen` (D9).
- [ ] 5.3 « The tabs come back as the cards of an edition close », failing, then `ClosingWatch` in `StoryScreen`. As they are: the other scenarios of the tabs.
- [ ] 5.4 Documentation: `docs/dev/conventions-app.md` (« Ouvrir avec le zoom natif »: the line of an event, `AppleZoomTarget`), `docs/spec-v1.md` (« Toucher une ligne »).

## 6. The return

- [ ] 6.1 Failing tests: « The cards never go back into the line of another event », « A dismissed event takes its card back into no line »; `fakeZoom` learns `aims`; then `aims` in `ui/zoom.ts` and `ContextMenu` (D10). As they are: every test of `cards-that-open`.
- [ ] 6.2 Failing tests: « The list is at the line of the event read last », « The line touched is where it was left », « The list is at its end after the last card », « A list folded meanwhile is not moved », « A folded event read in its card is shown by the list ».
- [ ] 6.3 `bring` in `TodayScreen` and `PastEditionScreen`, the measure in `EditionView`, the fold in `EditionSection`.
- [ ] 6.4 Failing tests: « The line of the event read last settles », « The cards closed on no event settle nothing »; then `Settling` around a line and one `LandingWatch` for the list. As they are: « Nothing more moves by itself », the tests of the thread and of the places of Aujourd'hui.
- [ ] 6.5 Documentation: `docs/dev/conventions-app.md` (`aims`, `cardInFront`, the list that follows), `docs/dev/testing.md` (`closesInto` after a swipe), `docs/glossary.md` (« Atterrissage » completed).

## 7. The look and the movements of a card

- [ ] 7.1 Failing tests: « Each section has its colour, and its title is readable », « The event that leads keeps its curves », « At the largest texts the card is its text »; then the head and the foot (D11).
- [ ] 7.2 `followNativeScroll` extended to `x`. Failing tests, real engine: « A neighbour grows as it comes in front », « One vibration for each card under the finger », « With reduced motion the menu shows its card at once »; then `useCardPlace.ts`, its values in `movements.ts`, `tick()` (D13).
- [ ] 7.3 « A text brought in front is simply there », failing, then the entrance of the card opened.
- [ ] 7.4 Failing tests: « The mascot reads at the foot of an event and sleeps at the end », « The cards never show two mascots at once », « The cards at the largest texts have no mascot »; then the mascot, the sea of the last card, what moves by itself named by a test. As they are: the other scenarios of the places of the mascot.
- [ ] 7.5 Documentation: `docs/dev/conventions-app.md` (table of movements, where the mascot is, the colours of the heads), `docs/spec-v1.md` (the card).

## 8. The sea at the end of the list

- [ ] 8.1 Failing tests: « The sea rises with the scroll », « With reduced motion the sea is at its place », « What is written on the sea is readable »; then `EditionEnd` (D13, D15). As they are: the texts and the button of the end, `moving()` on Aujourd'hui, « Aujourd'hui never shows two mascots at once ».
- [ ] 8.2 Documentation: `docs/spec-v1.md` (the end of the edition), `docs/dev/conventions-app.md` (« Ce que coûte une boucle », if its count changes).

## 9. Integration checks

- [ ] 9.1 `make check` is green.
- [ ] 9.2 `code-reviewer` on the uncommitted diff, `/web-design-guidelines` and `/review-animations`, findings settled.
- [ ] 9.3 One pass on the simulator, iPhone 18 Pro, both themes, then it is shut down: the line that becomes the head, and the line of the event that leads; the pull that closes, on a short card and on a long one scrolled then back at its top; the left edge on a card in the middle; a quick swipe passes one card, two quick ones two; the first card pulled to the right; the bar over a text, its four words from the smallest to the largest standard size, done and not, one muted; the place at the top, its menu; « Pas pour moi », the next card, « Annuler »; the return after a swipe, over the right line, from Aujourd'hui and from a previous morning, then after a swipe and back; the height of the bar at the top as the screen opens; the last card and « J'ai terminé »; the largest texts; reduced motion. What fails takes the way back of `design.md`, « Risks », and the design says so.
- [ ] 9.4 `/opsx:verify`: every scenario of the deltas named by a test. For the post-archive: the « Purpose » of `follow-screens`, which says « under « Garder » ».
- [ ] 9.5 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
