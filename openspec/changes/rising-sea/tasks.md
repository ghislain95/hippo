# Tasks

Before each group: `graphify check-update .`, then `graphify affected` on what it changes. Each test is named after its scenario, written first and seen to fail. On the Mac, only the tests of the files changed, one at a time; the full suites run once, in group 6. No contract, no migration, no `make generate`.

The branch starts from `feat/hundredth-item`, its pull request open (`design.md`, « What crosses »), and takes `main` in before its own. The sea is wired to the button in group 5 only: until then the app opens the review as today, and each group leaves it green.

## 1. The movements and the drawing

- [x] 1.1 Compare `specs/ink-drawings/spec.md` of this change with `openspec/specs/ink-drawings/spec.md`, now that `hundredth-item` is archived: this delta must hold its text whole, plus the sea. Then `openspec validate rising-sea`.
- [x] 1.2 Failing tests, pure, then `ebb`, `sail`, `surface` in `movements.ts` with `tideOf`, `ebbOf`, `sailOf`, `archOf`, `surfacingOf` (D9, D10): `transform` alone, one step for each way, the three points of the arc.
- [x] 1.3 Failing tests, then `ui/art/RisingSea` (D8, D9): a look, a phase, the window of the touch. « The sea covers the smallest and the largest screens »; its base under the window, its place from `covers` on, the same animations at each drawing; hidden from VoiceOver.
- [x] 1.4 Failing test, then the mascot and the bubbles in it, on `bubblesOf`: « The mascot dives across the sea, once », its part on the drawing. Import the bricks before `renderApp` for the real engine (`testing.md`, « Mouvement »).
- [x] 1.5 Documentation: `docs/dev/conventions-app.md` (« Mouvement »: the three movements; « Dessins »: `RisingSea`).

## 2. The clock and the provider

- [x] 2.1 Failing test, pure, then the time of `rises` from the window (`whenOf('tide', …)` + 50 ms, D3): 375 × 667, 402 × 874, 440 × 956, 1024 × 1366, all under 500 ms.
- [x] 2.2 Failing tests with a fake clock and a `go` of the test, then `opening/RisingSeaProvider`, `useOpenReview` and `useOpening` (D1, D3, D5): the three phases, `shown(…)` before the bound, before the answer, and never, what stands under the sea until iOS shows the review, `go` called once, a second `open` in each phase, unmounted meanwhile, nothing left. « The sea takes the touches until it falls », « The sea keeps the touches until iOS shows the review », with `collapsable={false}`. The children are not drawn again by a phase.
- [x] 2.3 Failing tests, then the plain way (D7): reduced motion, screen reader, a setting turned on meanwhile.
- [x] 2.4 `RisingSeaProvider` around `ToastProvider` in `src/app/_layout.tsx`; the clock that keeps its colour during `rises` and `covers`, `StatusBarHeld` in `ui/statusBar` (D8).
- [x] 2.5 Documentation: `docs/dev/conventions-app.md` (the providers of `_layout.tsx`; « L'heure et la batterie »), `docs/glossary.md` (« Mer qui monte »).

## 3. The review under the sea

- [x] 3.1 `useReviewRead()` out of `useReview`, the tests of the review unchanged and green (D4).
- [x] 3.2 Failing tests, then `ReadAhead` in the provider during `rises` and `covers` (D4): one request with two observers, `takeUp` once, aborted without the review.
- [x] 3.3 Failing tests, then `useUnderSea` in `ReviewScreen`: its option and its `shown(…)` (D2, D3), with `endOpening()` for what iOS tells: « The review opened by a link keeps its slide », « A review completed by a hundredth item closes with its slide ». The option is given whole at each drawing.
- [x] 3.4 Documentation: `docs/dev/conventions-app.md` (« Navigation »: a screen that gives up its slide for its opening alone, and why it takes it back; the read ahead by a second observer, and why not `prefetchQuery`).

## 4. The cards

- [x] 4.1 Failing tests, then `ui/motion/Surfacing` (D10): decided once, played as the sea falls, at its place by default, nothing when it does not play.
- [x] 4.2 Failing test, then `Surfacing` around `CardDeck` in `ReviewDeck`, and `box.y` as the sum of the two places: the row of the categories and the night have the numbers they had. The tests of `CardDeck`, `ReviewDeck`, of the row and of the night are not touched.
- [x] 4.3 Documentation: `docs/dev/conventions-app.md` (« Mouvement »: `Surfacing`).

## 5. The button

- [x] 5.1 `openReview()` in `src/testing/`: presses « Faire la revue » and lets the sea pass. The eleven test files that press it use it where they wait for the review; what they expect does not change. Green before the button changes.
- [x] 5.2 Failing tests on the app, then `TodayScene` (D1): « The button of the scene opens the review », « Pressing the block opens the review and reads it », « The sea rises, covers the screen, and leaves the review », « Only « Faire la revue » makes the sea rise », « The sea has the colours of the scene », « The clock is readable over the sea ».
- [x] 5.3 Failing tests, then what they ask, on the opening and the way back (D2, D5): « The review gives up its slide for its opening alone », « The review is left while the sea falls », « A second touch opens one review », « Another screen came while the sea rose », « A screen that comes over the review while the sea covers is what the sea falls on », « A sync that empties the scene does not stop the review ».
- [x] 5.4 Failing tests, then what they ask, on the clock (D3): « A late answer does not hold the sea », « Aujourd'hui is not seen again once the sea has covered it », « An answer that is there lets the sea fall sooner », « Without the server the sea falls on what the review says », « An app put aside is found on the review », « The sea holds the review for less than half a second ».
- [x] 5.5 Failing tests, then what they ask, on the read (D4): « The review is read while the sea rises », « A review read but not opened is not kept ». « A gesture does not read the review again », « Coming back from an item keeps the review as shown » and « Opening the review again reads it again » stay as they are.
- [x] 5.6 Failing tests, then what they ask, on the cards (D10): « The cards come up with the sea that falls », « A card is passed while the sea still falls », « Cards that come after the sea are simply there ».
- [x] 5.7 Failing tests, then what they ask (D7): « With reduced motion the review opens at once », « With VoiceOver the review opens at once », « Reduced motion turned on while the sea is up ».
- [x] 5.8 Failing test: « The mascot of the sea is alone once the sea covers ». The other scenarios of `ink-drawings`, « An action does not wait for the movement », « What enters is there before it has finished entering » and « Nothing that lived has left Aujourd'hui » have their tests, which stay as they are.
- [x] 5.9 Documentation: `docs/spec-v1.md` (« Le bloc d'Aujourd'hui », how the review opens), `docs/dev/conventions-app.md` (the route `review`), `docs/dev/testing.md` (`openReview()`). E10-17 in `docs/backlog.md` waits for the archive.

## 6. Integration checks

- [x] 6.1 `doc-keeper` reads again what groups 1 to 5 wrote: glossary, spec, conventions, no word on `docs/metier.md`.
- [x] 6.2 `code-reviewer` on the uncommitted diff, `/web-design-guidelines` and `/review-animations`, findings settled.
- [ ] 6.3 No simulator in the session that codes: the list at the end of `design.md` goes to the pull request, which the mother session looks at before it is merged. If its second point fails, the way out is in D2.
- [ ] 6.4 `make check` is green.
- [ ] 6.5 `/opsx:verify`: every scenario of the deltas named by a test.
- [ ] 6.6 `/dod-check` passes (`make check` green, definition of done in `docs/dev/workflow.md`).
