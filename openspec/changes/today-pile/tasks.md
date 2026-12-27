# Tasks

Ghislain chose on the mock-ups on 25 December 2026 (`proposal.md`, « Decided by Ghislain »). No contract, no migration, nothing to generate. Before each group: `graphify affected` on the brick it changes. Each group leaves the checks of the app green and is a commit of its own, read by `code-reviewer` first.

## 1. The line of the sync

- [x] 1.1 Failing tests: the scenarios of « The sync line says what the copy is worth », « A list up to date starts with its field »; the order of the shelves without « À jour ».
- [x] 1.2 `SyncLine`, `syncLineText`, `ShoppingScreen` (D6). The tests that waited for « À jour » wait for what they are about.

## 2. The tiles under the edition

- [x] 2.1 Failing tests: the three scenarios of « The ways out of the edition are tiles »; those of the three rules, renamed.
- [x] 2.2 `EditionTiles` in `EditionBlock` (D8).

## 3. The deck

- [ ] 3.1 Failing tests on the brick: a side that leaves by the left, one that stays on the right, none on the right; a card passed by the left; the cards that change behind one on its way out; the fan and the colour of its sheet.
- [ ] 3.2 `cardPan`, `useCardPan`, `CardDeck`, `DeckEdge`, `pile` (D1, D2, D5). As they are: every other test of the deck and of the review.

## 4. The pile of « À lire »

- [ ] 4.1 Failing tests, pure, on `readingPile` (D2).
- [ ] 4.2 `useItemRunner` (D3). As they are: the tests of « Reprendre la lecture ».
- [ ] 4.3 Failing tests on Aujourd'hui: the scenarios of `today`, `item-gestures`, `card-opening`, `app-motion` and `ink-relief` that the pile changes.
- [ ] 4.4 `useReadingPile`, `ReadingPile`, `ReadingBlock`, `ItemCard`, `CardButtons` (D4, D5); `appears` removed.

## 5. The spring

- [ ] 5.1 Failing tests: the five scenarios of « Aujourd'hui is stretched by a fast scroll », « A fast scroll takes the thread with its blocks ».
- [ ] 5.2 `ElasticReveal`, `InkThread`, the parts of Aujourd'hui and of the edition (D7). As they are: the tests of the thread, of the entrances and of the shelves.
- [ ] 5.3 « Nothing that lived has left Aujourd'hui »: the scene and its mascot, the thread and its seahorse, « Reprendre la lecture », the item that comes back up, the entrances, the strokes, the shadows, on one screen.

## 6. Documentation

- [ ] 6.1 `docs/metier.md` (RG-100, RG-137, the sentences of RG-122, RG-124 and RG-128 on the lines under the edition), `docs/glossary.md` if a term is added, `docs/spec-v1.md` (Aujourd'hui), `docs/dev/conventions-app.md` (« Mouvement »: the bricks).
- [ ] 6.2 `docs/backlog.md` (E10-16, its first half; E10-17, the spring) at the archive only.

## 7. Integration checks

- [ ] 7.1 The whole suite of the app once, then what is left of `make check`.
- [ ] 7.2 `code-reviewer`, `/web-design-guidelines` and `/review-animations`, findings settled.
- [ ] 7.3 `/opsx:verify`: every scenario of the deltas named by a test.
- [ ] 7.4 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
