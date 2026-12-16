# Tasks

Before starting: read RG-75, RG-76, proposal.md and design.md (D1 to D3). Every scenario of the delta gets one test named after its title.

## 1. The title and the position resumed

- [ ] 1.1 Tests first: `layOutFiche` lays out the header and the offer too (`docs/dev/testing.md`); the two scenarios of the title and the two new scenarios of the offer. See them fail on `main`.
- [ ] 1.2 The title: `useHeaderHeight()` in `FicheScreen` (D1).
- [ ] 1.3 The offer: its measured height left out of the target (D2), the recorded position resumed (D3).
- [ ] 1.4 Docs: `docs/dev/testing.md` (helpers), `docs/spec-v1.md` and `docs/dev/conventions-app.md` checked.

## 2. Integration

- [ ] 2.1 Simulator iPhone 18 Pro: the title comes to the bar as the header goes under it; « Reprendre à 50 % » stops at 50 % on a fiche barely taller than the screen.
- [ ] 2.2 `make check`, `code-reviewer` on the uncommitted diff, `/web-design-guidelines` on the app files, `/opsx:verify`.
- [ ] 2.3 `/dod-check` passes (`make check` green, definition of done in `docs/dev/workflow.md`).
