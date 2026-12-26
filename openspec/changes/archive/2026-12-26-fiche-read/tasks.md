# Tasks

No contract, no migration, nothing to generate. This worktree has no graph: `graphify update .` first, then `graphify affected` on what each group changes. Each group leaves `make check` green and is a commit of its own. Each test is named after its scenario. The PR is opened after the last task, without automatic merge: the parent session merges. One jest at a time, on the files of the group; the whole suite by the main session only.

« Changes » lists the tests of today that say otherwise, and why. A fixture `in_progress` without `read_progress` is at 0: it has no place any more, and is given one where the test needs it.

Paths are under `app/src/`.

## 1. What « read » and « a place is kept » mean

- [x] 1.1 Failing tests, pure, in `features/offline/reading.test.ts`: `isRead` for the three states; `placeKept` at 0, 0.004, 0.005, 0.45 for each; `PLACE_THRESHOLD` says the same as the rounded percentage, on every thousandth from 0 to 1 and just below 0.005. Then the three of them (design D2).
- [x] 1.2 Failing tests in `features/offline/queries.list.test.ts`: « What is in progress is read too », « An item opened without being scrolled is not the one to resume »; in `queries.overlay.test.ts`: « A fiche opened without network becomes the item to resume ». Then `selectionOf` and `itemToResume` (D3).
- [x] 1.3 `hasPlaceRead` and the offer of `useReadingPosition` take the threshold, without any change seen.
- [x] 1.4 Changes: `queries.list.test.ts` (« The count equals the list for every filter », « The item read last is the one to resume », « An item in progress without a date comes last », « without any date… »: a place in the fixtures); `itemWrites.test.ts` « The reading shown follows RG-75 » (`readStatus: 'read'` now lists the three); `queries.overlay.test.ts` (opened, then scrolled to 20 %).
- [x] 1.5 Changes on the screens that read these queries: `features/library/ListScreen.test.tsx` (« A list holds what it names… » and « Reading statuses replace each other »: a place in the fixtures), `features/library/shelves/ShelvesScreen.test.tsx` « Each number is that of its list » (three at 45 %, one more at 0 %, counted in « Tous les éléments » and not in « En cours »), `features/today/scene/motion.test.tsx:482` (a place). « Lu holds the fiches left in the middle too » in `ListScreen.test.tsx`.
- [x] 1.6 Changes where a fiche just opened, at 0 %, was in « Reprendre la lecture »: `features/today/opening.test.tsx` (« Aujourd'hui is up to date before the fiche closes », « it is up to date once the fiche covers it »: no « Reprendre »; « With reduced motion a card opens by a push » scrolls before it closes, to find it again); `features/today/forgotten.test.tsx` « An item opened gives its place » (the first is in neither block); `features/review/fiche.test.tsx` « Opening a fiche from a card starts its reading » (no « Reprendre la lecture »); `features/navigation/landing.test.tsx` « a fiche opened from a card of the review » (scrolled to 20 %, to have a card in « Reprendre » that must not settle); `features/fiche/motion.test.tsx` « A fiche never read arrives as its card grows » (two cards: a fiche at 0 % has none in « Reprendre »); `features/today/scene/words.test.tsx` « An item just begun is said without a share », which gives way to « A fiche left at its very top is not offered », and `sceneText.test.ts:63-70`, with the sentence « Tu as commencé ».
- [x] 1.7 Documentation: `docs/glossary.md` (« Statut de lecture », « Place gardée »), `docs/metier.md` (RG-131), `docs/spec-v1.md` (« Accès », « Filtrer », the column `read_status`), `docs/dev/conventions-app.md` (« Copie locale »: read is not `to_read`; the threshold in one place).

## 2. What the lists and the cards say

- [x] 2.1 Failing tests, then `itemText.ts`, `ItemRow.tsx`, `SmallCard.tsx`, `ItemCard.tsx` (D4): `features/library/ItemRow.test.tsx` (« A row shows reading, pin and lock », « A row is read as one button »), `features/today/ItemCard.test.tsx` (« A card shows pin, lock, read and progress », « A card is read as one button »), `features/library/dive/DiveScreen.test.tsx` (« A card says where its item stands »). « A shortcut is one button… » and « VoiceOver reads a stop in order » as they are.
- [x] 2.2 Failing tests, then `ResumeCard.tsx` (its label) and `scene/sceneText.ts`: `features/today/ResumeCard.test.tsx` « A fiche left at its very top is not to resume »; `scene/words.test.tsx` « A private item in progress has its lock ».
- [x] 2.3 Changes: `ItemRow.test.tsx` (« Commencée » now has « Lu » and a muted title; label « lu, laissé à 45 % »; one more row at 0 %); `ItemCard.test.tsx` (the same); `DiveScreen.test.tsx:262-283` (« Lu, laissé à 45 % »); `ResumeCard.test.tsx:202-225,268` (« laissé à 45 % »); `sceneText.test.ts:56-79` (« laissé à 42 % »). The three `describe` « The scene says the date and one thing to do » (`sceneText.test.ts`, `words.test.tsx`, `TodayScene.test.tsx`) take the new title of the requirement.
- [x] 2.4 Changes, for the words of a row only: `features/fiche/readingPosition.test.tsx:105,213,290,462,477` (« Opening a fiche to read puts it in progress », « Leaving the fiche records its position », whose row has its check too), `features/today/opening.test.tsx:159`, `features/fiche/jumps.test.tsx:113`, `features/fiche/templates/stepByStep.test.tsx:479`, `features/fiche/FicheScreen.test.tsx:517`, `ListScreen.test.tsx:702` (« A row opens the fiche of its item »): « lu » at 0 %, « lu, laissé à N % » otherwise.
- [x] 2.5 Documentation: `docs/spec-v1.md` (« Reprendre la lecture », the card of « Plonger », the row, the scene).

## 3. Opening a fiche reads it, and its place is known at once

- [x] 3.1 Failing tests in `features/fiche/readingPosition.test.tsx`: « The first lines scrolled keep the place at once » (its last clause in 4.3), « A fiche left back at its very top has no place any more », « A fiche opened and left at once is read », « A fiche left in the middle is read and keeps its place », « A fiche finished then opened again has no place to go back to », « Another analysis takes the place away, not the reading ». Then `onScroll` (D5), upwards only.
- [x] 3.2 Failing tests with the app started again (`renderApp({ relaunch })`), same file: « A fiche is read even when the app is closed on it », « The fiches opened before the update are read with their place » (no write queued).
- [x] 3.3 Failing test in `features/today/opening.test.tsx`: the second half of « Aujourd'hui is up to date before the fiche closes », scrolled to 20 %: « Reprendre la lecture » is there under the fiche, and closing it moves nothing. « The page keeps still while a card grows » as it is.
- [x] 3.4 Changes: `features/fiche/motion.test.tsx`, « A fiche already read does not arrive again », whose last case is named « left unread » (« left at once »); `redraws.test.tsx` « Scrolling redraws no section », also for an item to read, from 0: the place kept on the way draws no section. Any other fiche to read scrolled in a test keeps its list of writes: the position is sent sooner, not twice.
- [x] 3.5 The comments that say « En cours »: `useStillWhileOpening.ts`, `useReadingPosition.ts`.
- [x] 3.6 Documentation: `docs/metier.md` (RG-75, RG-76, the diagram and what is under it), `docs/spec-v1.md` (« Lecture », « Toucher une carte », « Remonté à la surface », « Le bas de la fiche », « Position de lecture »), `docs/dev/conventions-app.md` (« Lecture », « Une page immobile »).

## 4. « Ne plus reprendre » and « Marquer comme non lu » in the fiche

- [x] 4.1 Failing tests, pure, in `features/fiche/menu.test.ts`: `stopResuming` right after `read`, only while a place is kept; its title and its icon. Then `ficheActions` and `menuTexts` (D7).
- [x] 4.2 Failing tests in `features/fiche/actions.test.tsx`: « Marquer comme lu reads the item », « A fiche opened by mistake goes back to À lire », « Ne plus reprendre is in the menu of a fiche left in the middle ». Then the handler of `FicheScreen`.
- [x] 4.3 Failing test in `readingPosition.test.tsx`: « The offer goes once the place is no longer kept »; the last clause of « The first lines scrolled keep the place at once ».
- [x] 4.4 Changes: `menu.test.ts:83` (`in_progress` offers « Marquer comme non lu »); `actions.test.tsx` « Marquer comme lu reads the item » (an item opened is no longer offered it: put back to read first). « Offline the network actions are greyed » already reads « Marquer comme non lu ». As they are: « Marquer comme non lu stops the recording until the fiche is opened again », « An item without fiche changes its status only by the gesture ».
- [x] 4.5 Documentation: `docs/glossary.md` (« Ne plus reprendre »), `docs/spec-v1.md` (the menu of the fiche).

## 5. A place can be given back

- [x] 5.1 Failing tests with the real queue and copy, in `features/offline/queue/` and `itemWrites.test.ts`: the two rows in one transaction, in their order, in place of every reading row of the item; the copy told once, never showing the item to read; `placeOf` with its analysis date, null without one. Then `WriteQueue.restorePlace`, `placeOf`, `restorePlace`, `analysisDateOf` shared (D6).
- [x] 5.2 Failing tests in `features/offline/replay.test.ts`: « A replay cut in the middle of Annuler loses no place » (the first accepted, no answer for the second, then a server that answers; the copy reads 45 % all along), « Annuler does not give an old place to a new fiche ».
- [x] 5.3 Documentation: `docs/spec-v1.md` (« File d'écritures »: « Annuler » after « Ne plus reprendre »), `docs/dev/conventions-app.md` (« Écritures d'un élément »: a place is read when the gesture is made).

## 6. « Reprendre la lecture » is taken out by a swipe

- [x] 6.1 Failing tests, pure, in `features/today/itemActions.test.ts`: `stopResuming` (word, colour, icon, `leaves`, no side of the setting), `unread` leaves when a place was kept. Then `itemActions.ts`, `useItemActions.ts` (D7). Changes: `:76-110` (the order with one more key; `unread` at 0 % still does not leave).
- [x] 6.2 Failing tests in a new `features/today/resume.test.tsx`, whole app: « A swipe takes a fiche out of Reprendre la lecture », « Both sides take it out whatever the setting », « A short swipe keeps the fiche to resume », « The fiche left before takes the place of the one taken out », « A fiche is taken out without network », « A fiche taken out does not come back when it is opened again », « The card to resume swipes at an accessibility size », « A private item taken out sends only its reading write ». Then `ResumeBlock` and the composition of `ResumeCard` (D8).
- [x] 6.3 Same file: « The menu of the card to resume », « Marquer comme non lu puts the fiche to resume back in À lire », « Pinning the fiche to resume leaves its card at its place », « Ouvrir opens the fiche to resume ».
- [x] 6.4 Same file: « Annuler gives the place back », « Annuler after Marquer comme non lu gives the place back », « Annuler without network gives the place back ».
- [x] 6.5 Same file: « The card to resume offers its actions to VoiceOver », « The focus goes to the next card to resume », « Nothing left to resume leaves the focus to iOS ».
- [x] 6.6 Changes: `gestures.test.tsx:618-640` (« Reprendre la lecture has no swipe » goes; the `describe` takes the new title); `forgotten.test.tsx` (« The item that comes back up has no swipe », its own test; « Neither the reading to resume nor the forgotten item has a button »: one button each, the first now with actions); `features/library/relief.test.tsx` and `features/today/relief.test.tsx` (« Reprendre » casts its shadow by its swipe, as a card of « À lire »). As they are: `landing.test.tsx`, `ui/motion/Landing.test.tsx`, `thread.test.tsx`, « The card of an item read further takes its fiche back », « A card settles once », « VoiceOver is on the card again ».
- [x] 6.7 Documentation: `docs/metier.md` (RG-101), `docs/glossary.md` (« Reprendre la lecture »), `docs/spec-v1.md` (« Reprendre la lecture », « Gestes sur une carte d'« À lire » »), `docs/dev/conventions-app.md` (the cards that swipe: `Landing` outside `SwipeRow`), `docs/backlog.md` (E10-18).

## 7. Integration checks

- [x] 7.1 Every target of `make check` is green, one by one, but `check-backend`, not run: no file of the backend, the contract or the schemas changes, and the CI skips it too.
- [x] 7.2 `code-reviewer` on the uncommitted diff, `/web-design-guidelines` and `/review-animations`, findings settled.
- [x] 7.3 The five points of `design.md` for the simulator, listed in the pull request: the main session looks at them in its grouped pass, before the merge. Nothing here was seen on a simulator.
- [x] 7.4 `/opsx:verify`: every scenario of the deltas named by a test.
- [x] 7.5 `/opsx:archive`, after `git fetch`: if `news-cards` was archived first, « A screen goes back into its own card or into none » is restated from the spec as it then is. Post-archive: Purpose of `item-gestures` (« Reprendre la lecture » too).
- [x] 7.6 /dod-check passes (definition of done in docs/dev/workflow.md), `check-backend` apart (7.1)
