# Tasks

Before starting: read RG-62, RG-75, RG-76, proposal.md and design.md (D1 to D3). Every new scenario of the delta gets one test named after its title.

## 1. The progress bar and the offer

- [x] 1.1 Tests first, seen failing on `main`: « The progress bar stays under the native bar », « The offer goes when the fiche is analysed again ».
- [x] 1.2 The progress bar: laid over the scroll view at the height of the native bar (D1); the offer stays in the content, not sticky (D2).
- [x] 1.3 The offer: only for the analysis of the opening (D3).
- [x] 1.4 Docs: `docs/dev/conventions-app.md` (a view laid over the scroll view), `docs/dev/testing.md` and `docs/spec-v1.md` checked.

## 2. Integration

- [x] 2.1 Simulator iPhone 18 Pro: the progress bar stays under the native bar at rest, while scrolling and at the end, in light and dark; « Reprendre à N % » shows at rest under it and stops at N %. Done, 16 December 2026, on a throwaway local server: the bar stays at 116 points at rest, at 22 %, at 50 % and at the end, in both themes; « Reprendre à 50 % » stops at 50 % on the recipe example, still « En cours » on the server; a new analysis synced while the tutorial example was open took « Reprendre à 40 % » away and brought the bar back to 0.
- [x] 2.2 `make check`, `code-reviewer` on the uncommitted diff (plus `/web-design-guidelines`), `/opsx:verify`.
- [x] 2.3 `/dod-check` passes (`make check` green, definition of done in `docs/dev/workflow.md`).
