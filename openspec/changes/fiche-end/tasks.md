# Tasks

Each test is named after its scenario, written first and seen to fail. On the Mac, only the tests of the files changed, one jest at a time, `--maxWorkers=2`; the full suites run once, in group 5. No contract, no migration, no `make generate`.

## 1. The stroke

- [ ] 1.1 Failing pure tests, then `ui/motion/stroke.ts` (D6): the pace, the share of the wave and of the dot, whole at the end of the page.
- [ ] 1.2 Failing tests, then the dot in `InkStroke`, in « Pas à pas » too: every scenario of `ink-drawings`.
- [ ] 1.3 Documentation: `docs/dev/conventions-app.md` (the stroke).

## 2. « J'ai lu »

- [ ] 2.1 Failing tests, then `useFinished` (D1): the scenarios of the place, of « Annuler », of the fiche already finished, of the network, of two presses, of the write refused.
- [ ] 2.2 Failing tests, then `FinishButton` in the bar of the fiche (D2): the button that opens, the fiche without a reading bar, the review, the item without a fiche.
- [ ] 2.3 Documentation: `docs/spec-v1.md` (la fiche), `docs/dev/conventions-app.md` (the bar of the fiche).

## 3. « Et maintenant ? »

- [ ] 3.1 Failing tests on a real copy, then the read of the next fiche (D4).
- [ ] 3.2 Failing tests, then `NextBlock` (D3), with the handlers of the menu: every scenario of « Et maintenant ? ends a fiche ».
- [ ] 3.3 Documentation: `docs/spec-v1.md`.

## 4. The mascot

- [ ] 4.1 Failing tests on the movements, then `peekOf` and `MascotPeek` (D5).
- [ ] 4.2 Failing tests, then `FichePeek` and the jump at « J'ai lu »: every scenario of « The end of a fiche is told by its ring and by the mascot ».
- [ ] 4.3 Documentation: `docs/dev/conventions-app.md` (« Mouvement »).

## 5. Integration checks

- [ ] 5.1 `code-reviewer` on the uncommitted diff, `/web-design-guidelines` and `/review-animations`, findings settled.
- [ ] 5.2 The list « To see on the simulator » of `design.md`, by the main session, in a production build.
- [ ] 5.3 `make check` is green.
- [ ] 5.4 `/opsx:verify`: every scenario of the deltas named by a test.
- [ ] 5.5 `doc-keeper` reads again what the change wrote: glossary, spec, conventions, RG-162.
- [ ] 5.6 `/dod-check` passes (`make check` green, definition of done in `docs/dev/workflow.md`).
