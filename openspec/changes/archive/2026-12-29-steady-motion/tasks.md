# Tasks

Each test is named after its scenario, written first and seen to fail. On the Mac, one jest at a time, `--maxWorkers=2`.

## 1. « Pas à pas »

- [x] 1.1 Failing tests, then the page asked by a button (D1, `StepMode`).
- [x] 1.2 Failing tests, then the strokes (D2, `drawnPages.ts`, `StepMode`, `StepStroke`).

- [x] 1.3 After review, failing tests first: a page let go at its place, a finger laid on the pages, a page asked where the pager is, the mode taken away (D1).

- [x] 1.4 After the merge of `fiche-passages`: pages added or removed while the pager moves, and a finger that holds something else.

## 2. The end of a review

- [x] 2.1 Failing tests, then `ending` (D3, `useCelebration`, `Night`, `LastPage`, `ReviewDeck`, `ReviewScreen`).

## 3. What the finger or a setting interrupts

- [x] 3.1 Failing tests, then `useSwipe` (D4).
- [x] 3.2 After review, failing test, then a refused action under the finger (D4).
- [x] 3.3 Failing test, then `Rise` (D5).
- [x] 3.4 After review, failing test, then the actions of a lifted passage (D5, `PassageActions`).

## 4. Checks

- [x] 4.1 Documentation: `docs/dev/conventions-app.md`, `docs/spec-v1.md`, backlog.
- [x] 4.2 The simulator, iPhone 18 Pro, light: « Pas à pas » (a quick return, the strokes, a finger laid on a moving page) and the end of the review. The caught row and the end of reduced motion are held by their tests only.
- [x] 4.3 `code-reviewer`, whole suite, `make check`, `/opsx:verify`.
- [x] 4.4 `/dod-check`, archive, post-archive.
