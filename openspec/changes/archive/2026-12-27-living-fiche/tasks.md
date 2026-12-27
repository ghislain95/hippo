# Tasks

Ghislain chose on the mock-up on 25 December 2026 (`proposal.md`, « Decided »). No contract, no migration, nothing to generate. Before each group: `graphify affected` on the brick it changes. Each group leaves the checks of the app green and is a commit of its own, read by `code-reviewer` first.

## 1. The bricks

- [x] 1.1 Failing tests on the real engine, `Inked`: « A paragraph takes its ink when it is reached », « A fast scroll leaves no paragraph pale », « Scrolling back takes no ink away », « What was visible at the opening has its ink », « A paragraph taller than the screen has its ink », « With reduced motion or VoiceOver every paragraph has its ink », « A scroll that only JavaScript is told of leaves no paragraph pale », « Only what is on the screen is worked out »; a paragraph laid out before its section, and after; one in two columns.
- [x] 1.2 `Inked`, `InkedReveal`, `InkedColumn`; `ink` in `movements.ts`; the three exports of `Reveal.tsx` (D1, D2). As they are: the tests of `Reveal`.
- [x] 1.3 Failing tests, then `Unrolled` (D7), `InkFall` (D5), `useCoverLeaving` (D6), `peekOf` and `MascotPeek` (D8).

## 2. The text of a fiche

- [x] 2.1 Failing tests: « Every template has paragraphs that take their ink », « A scroll made by the fiche leaves no paragraph pale », « A fiche already read has all its ink ».
- [x] 2.2 The template as a column (D4); `Anchor`, `Part`, the lists, the steps, the ingredients, the links, the code, `FallbackTemplate` (D3).
- [x] 2.3 Failing test: « The essential takes its ink from its first line to its last »; `Lead`.

## 3. The cover

- [x] 3.1 Failing tests: « The cover darkens as it leaves », « The curves leave slower than their colour », the end of « The cover stays still with reduced motion ».
- [x] 3.2 `FicheCover`.

## 4. Under the fiche

- [x] 4.1 Failing tests: the three scenarios of « What is under a fiche comes as its sections do »; the stroke of these blocks, whole and still in a fiche already read.
- [x] 4.2 `AddedBlock` and what it holds, the annotations, the note, the two titles. As they are: the tests of the « Sommaire », of the removals and of the focus of VoiceOver.

## 5. The end, and « Pas à pas »

- [x] 5.1 Failing tests: the seven scenarios of « The end of a fiche is told by its ring and by the mascot ».
- [x] 5.2 The check in `ReadingBar`; `ended` of `useReadingPosition`, `FichePeek`.
- [x] 5.3 Failing tests: the three scenarios of `step-by-step`; `StepMode`, `stepPages`.
- [x] 5.4 « Nothing that lived has left the fiche »: the first screen in turn, the sections, the titles, the strokes, the cover that stretches, the ring, the title that slides in the bar, on one screen.

## 6. Documentation

- [x] 6.1 `docs/glossary.md` (the places of « Mascotte », « Encre du paragraphe »), `docs/dev/conventions-app.md` (« Mouvement »: table of movements, bricks), `docs/spec-v1.md` (fiche), `docs/dev/testing.md` if a helper is added.
- [x] 6.2 `docs/backlog.md` (E10-17) at the archive only.

## 7. Integration checks

- [x] 7.1 The whole suite of the app once, then what is left of `make check`.
- [x] 7.2 `code-reviewer`, `/web-design-guidelines` and `/review-animations`, findings settled.
- [x] 7.3 `/opsx:verify`: every scenario of the deltas named by a test.
- [x] 7.4 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
