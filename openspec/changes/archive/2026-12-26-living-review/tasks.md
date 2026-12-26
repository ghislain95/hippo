# Tasks

No contract, no migration, nothing to generate. Before each group: `graphify affected` on what it changes. Each test is named after its scenario, written first and seen to fail. The groups share files (`movements`, `Slide`, `CardDeck`): one commit of code, after a pass of `code-reviewer` on each part.

## 1. The numbers and the tile

- [x] 1.1 Failing tests with the real engine, then `roll` in `movements.ts` and `ui/motion/RollingNumber.tsx` (design D5): « Only the digits that change roll », « A number is there before it has rolled », « A number that changes while it rolls ends at the last value », « With reduced motion a number changes at once ».
- [x] 1.2 Failing tests, then the place of the card in `ReviewDeck` and the count in `CategoryDock`: « The place rolls from a card to the next », « The count of a category rolls as the card lands ».
- [x] 1.3 Failing tests, then `ui/motion/InkSpread.tsx` and the plate that grows (D6): « The tile a card would go to grows », « The ink of a category spreads as a card lands », « A number is legible over the ink that spreads ».
- [x] 1.4 Documentation: `docs/dev/conventions-app.md` (« Mouvement »: `roll`, the two bricks), `docs/spec-v1.md` (the row of categories).

## 2. The card held

- [x] 2.1 Failing tests, pure, then `leanTowards` in `cardPan.ts`: « A tall card leans less », and its bounds.
- [x] 2.2 Failing tests with the real engine, then the leaning view, `held.ts` and the pan (D1): « The card leans towards the corner that is held », « A scroll that starts on the card does not make it lean », « A card taken sideways leans on with the finger », « With reduced motion the held card stays flat », « A card of the review keeps its size under the finger ». « A card held still turns grey late » (`pan.test.tsx`) becomes the one of reduced motion.
- [x] 2.3 Failing test, then nothing to change if it passes: « A button of a leaning card keeps its press ».
- [x] 2.4 Failing tests, then the light and the curves in `CoverImage` (D2): « The light and the curves follow the finger », « A light leaves the icon readable ».
- [x] 2.5 Failing tests, then the two layers and the view that clips (D3): « The cards of the review are raised », « The card of the review goes up under the finger », « What is flat stays flat », « Each surface casts one shadow ». « What is written over the card stays readable » under the held shadow.
- [x] 2.6 Failing tests, then `DeckEdge` and the depth (D4): « The rest of the pile shows by its edge », « The edge of the pile is silent and leaves its room to large texts », « A thousand items draw three cards at most », « The next card rises with the finger ». `CardDeck.test.tsx`: 8 points where it was 12, and the card after comes from the edge.
- [x] 2.7 Documentation: `docs/dev/conventions-app.md` (« Relief », « Des cartes qui partent », the press of a card of the review), `docs/glossary.md` (« Relief »), `docs/spec-v1.md` (the review, card by card).

## 3. The end of the review

- [x] 3.1 `Stars` out of `Sky`, its tests unchanged. `tide`, `yawn` and `whenOf` in `movements.ts` (pure tests); failing tests, then the `pace` of `Slide` and the `wait` of `EntranceScope`; `ui/useScreenReader.ts` on `followSetting`; `hasGlass` in `ui/glass/Glass.tsx`.
- [x] 3.2 Failing tests with a fake clock, then `useNightfall` (D8).
- [x] 3.3 Failing tests on the screen, then the night in place: `features/review/end/` in `ReviewDeck` (D7): « A review opened on its last page shows the night at once », « With reduced motion the night is there at once », « With VoiceOver on the night is there at once », « What is written on the night is readable », « A last page longer than the screen scrolls », « Large texts keep a plain last page », « Terminer la revue is not where Bien rangé was ». As they are, and again at a standard text size, where the night is (they run at an accessibility size): « Reaching the last page completes nothing », « The last page enters once a review, with one vibration », « A review opened again on its last page does not vibrate », « The proposals left are counted », « The last card comes back from the last page », « VoiceOver follows the card shown ».
- [x] 3.4 Failing tests, then the rise and the descent (D8): « The night rises once the last card has landed », « Précédente brings the night down », « A press while the night rises completes nothing », « With reduced motion a second tap on Bien rangé completes nothing », « The actions of the top answer while the night rises », « The row leaves with the night », « The row of categories stays over the fade », « The bar goes down after the last card ». `CategoryDock.test.tsx` (the row and the message on the last page) and `floatingBars.test.tsx` change with them.
- [x] 3.5 Failing tests, then the mascot: « The mascot stretches, then falls asleep », « The mascot is in its four places », « At the accessibility text sizes the text comes alone », « The night moves for a minute at most » (with the count of what moves, D10).
- [x] 3.6 Failing tests, then the colours of the top (D9): « The list takes the colours of the night away », with the clock, the bar, « Terminer » and « Envoi au serveur… ».
- [x] 3.7 « What was alive in the review still is », which also holds what is new: the lean, the numbers, the ink, the night.
- [x] 3.8 Documentation: `docs/dev/conventions-app.md` (« Mouvement »: `tide`, `yawn`; « Dessins » and the places of the mascot; « Barres du bas »; « L'heure et la batterie »), `docs/spec-v1.md` (the last page), `docs/glossary.md`, `docs/backlog.md` (E10-17).

## 4. Integration checks

- [x] 4.1 `code-reviewer` on the uncommitted diff, `/web-design-guidelines` and `/review-animations`, findings settled.
- [x] 4.2 The full suite, the lint and the types are green; the CI runs the rest of `make check`.
- [x] 4.3 `/opsx:verify`: every scenario of the deltas named by a test.
- [x] 4.4 `/dod-check` passes.
