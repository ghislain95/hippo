# Tasks

Each test is named after its scenario, written first and seen to fail. On the Mac, only the tests of the files changed, one jest at a time; the full suites run once, in group 4. No contract, no migration, no `make generate`.

## 1. The bug: what leaves the review

- [x] 1.1 Failing test on the real routes: « An item deleted from its fiche has no card any more ». Seen red on the code of `main`.
- [x] 1.2 Failing pure tests, then the transitions of the pile (D1): passed, put off, laid aside, left, undone, with two cards, one card, a card that left while in each state, a start with cards kept.
- [x] 1.3 Failing tests, then `features/fiche/itemEvents.ts` and `useFicheActions` (D3); `useDeck` on the transitions; what was settled in a fiche waits for its closing, four outcomes; kept cards compared by key (D2).
- [x] 1.4 Failing tests, then the list, the count, the last page of a review emptied, and the face kept until the card has left. The scenarios of « An item that leaves the review while it is open takes its card away », and « An item to be analysed again tonight does not ask for a look the same day ».
- [x] 1.5 Documentation: `docs/dev/conventions-app.md` (« Bien rangé » dans la fiche: the events, the closing).

## 2. The movement

- [x] 2.1 Failing pure tests, then `ui/motion/shuffle.ts` (D5): both ends are the resting pile at each depth, for 2, 3 and 4 cards; over at half, under at the end; back is the same way.
- [x] 2.2 Failing tests on the brick, real engine, then `move` in `CardDeck` and `DeckEdge` (D4, D5): `out`, `in`, `under`, `over`, two cards, a second gesture meanwhile, reduced motion, accessibility sizes, unmounted meanwhile, no finger while it lasts. The present tests of `CardDeck` stay as they are.
- [x] 2.3 Documentation: `docs/dev/conventions-app.md` (« Mouvement »: the shuffle), `movements.ts`.

## 3. « Plus tard »

- [x] 3.1 Failing tests, then `ItemButtons` with three gestures (D6), under a card, in the fiche, at the accessibility sizes; the pencil; « Liste » and « Cartes » with their icon.
- [x] 3.2 Failing tests, then « Plus tard » under a card and in the fiche, the mark on the card and in what VoiceOver reads, its action, the messages (D8), « Précédente »: the scenarios of « Plus tard sends the card… », « The pile steps aside… », « The card before comes back », and those of `item-fiche`.
- [x] 3.3 Failing tests, then the last page with cards laid aside (D7): the scenarios of « What was put off twice… ».
- [x] 3.4 « What was put off is to see again when the review is opened again ».
- [x] 3.5 Documentation: `docs/spec-v1.md` (la revue, la fiche ouverte depuis une carte), `docs/glossary.md` (« Plus tard », « Mise de côté »), `docs/dev/conventions-app.md`.

## 4. Integration checks

- [x] 4.1 `code-reviewer` on the uncommitted diff, `/web-design-guidelines` and `/review-animations`, findings settled.
- [x] 4.2 The list « To see on the simulator » of `design.md`, by the main session, in a production build.
- [ ] 4.3 `make check` is green.
- [x] 4.4 `/opsx:verify`: every scenario of the deltas named by a test.
- [x] 4.5 `doc-keeper` reads again what the change wrote: glossary, spec, conventions, RG-148.
- [ ] 4.6 `/dod-check` passes (`make check` green, definition of done in `docs/dev/workflow.md`).
