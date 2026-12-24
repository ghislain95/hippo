# Tasks

Ghislain answered the two questions on 24 December 2026 (`proposal.md`, « Decided by Ghislain »).

## 1. Rule and bricks to start from

- [ ] 1.1 `today-scene`, `library-tiles` and `capture-and-states` merged; the branch brought up to date with `main`; the deltas of `library-shelves`, `library` and `app-motion` copied again from the specs of that day. Delta `ink-drawings` added: « The mascot keeps to a few places » lets « Plonger » have it, diving along its line, then asleep at its bottom.
- [x] 1.2 `docs/metier.md`: RG-152 and the precision of RG-131, in the words Ghislain accepted, dated; `docs/glossary.md` (« Plonger », « Palier », « Période »).

## 2. A list opened on a period

- [ ] 2.1 Failing tests: `periodOf` for each kind of band, « A period ends where the week starts », `listItems`, `countItems` and `listDates` between two dates on a real copy, « The filters narrow the list of a period ».
- [ ] 2.2 `Period` and `periodOf` in `bands.ts`, `capturedFrom` and `capturedBefore` in `ItemFilters`, the scope `period`, `openLibrary(scope, { over: true })` (D4).
- [ ] 2.3 `docs/spec-v1.md` (« Listes de la Bibliothèque »), `docs/dev/conventions-app.md` (`openLibrary`: four screens at most).

## 3. The stops and their draw

- [ ] 3.1 Failing tests, on a real copy: « The stops follow the calendar », « A stop counts what has no fiche », « The same three stay all day », « Another day draws again », « An item deleted gives its place to one other ».
- [ ] 3.2 `datedItems`, `entriesById` and `rankOn` in `queries.ts`, `forgottenItem` on `rankOn` with its tests unchanged; `stopsOf` (D1).
- [ ] 3.3 Failing unit tests, then `placesOf` and `darknessOf` (D2, D6): the heights at four text sizes, « The same month has the same light in any library », « The bottom is dark for a young library », « The texts are readable at every depth ».

## 4. The screen, still

- [ ] 4.1 Failing tests: « A card says where its item stands », « The first day has one stop and the bottom », « Nothing more to see, no button », « The bottom names the oldest item », « A link opens Plonger on a library without any fiche », « Plonger before the first sync », « A private item is shown with its lock and stays on the iPhone », « VoiceOver reads a stop in order ».
- [ ] 4.2 `WrittenCover` out of `CoverCard`, the tests of Aujourd'hui unchanged (D3).
- [ ] 4.3 The route `dive`, `DiveScreen`, `DiveCard`, the stop and the bottom, on the water of the surface (D2, D9).
- [ ] 4.4 Failing tests, then the card and « Tout voir »: « A card opens its fiche and is found again », « An item opened keeps its place », « The list of a period holds what the stop counted ».
- [ ] 4.5 `docs/spec-v1.md` (screens, « Plonger »), `docs/dev/conventions-app.md` (routes, « Interface »: a list over a ground of its own).

## 5. Going to a period

- [ ] 5.1 Failing tests: « The menu names only what there is », « A month of another year is reached from the menu », « Back to the surface », « The bar names the period being crossed ».
- [ ] 5.2 Icon, colour and groups in `headerMenu`; the menu, the jumps, the title of the bar and the strip under it (D5, D6).
- [ ] 5.3 Failing tests, then the accessibility sizes: « At an accessibility size nothing is cut », « The menu reaches a period at an accessibility size » (D8).

## 6. The light, the line and the mascot

- [ ] 6.1 `dive-line.svg`, `make art`, and its failing test: the drawing is the curve of `crossing`.
- [ ] 6.2 Failing tests: « The mascot keeps to the line », « The mascot falls asleep at the bottom », « With reduced motion the mascot waits at the bottom ».
- [ ] 6.3 The night by its opacity, `DiveLine`, `useAlongLine`, the two mascots (D6, D7).
- [ ] 6.4 `docs/dev/conventions-app.md` (« Mouvement »: a drawing that keeps to a line), `app/art/README.md`.

## 7. The way in

- [ ] 7.1 Failing tests: « The shelves are in order and folded », « Without any item the shelves are still there », « « Plonger dans ta mémoire » comes with the first fiche ».
- [ ] 7.2 The row on the shelves, read with them (D9).
- [ ] 7.3 `docs/spec-v1.md` (« Rayons de la Bibliothèque »), `docs/backlog.md` (E10-09).

## 8. Integration checks

- [ ] 8.1 `make check` is green.
- [ ] 8.2 `code-reviewer` on the uncommitted diff and `/web-design-guidelines`, findings settled.
- [ ] 8.3 The grouped check of `design.md` (« To check on a device »), once.
- [ ] 8.4 `/opsx:verify`: every scenario of the deltas named by a test.
- [ ] 8.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)
