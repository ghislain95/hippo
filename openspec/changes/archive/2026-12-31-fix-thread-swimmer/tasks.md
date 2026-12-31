# Tasks

Before starting: read proposal.md, design.md (D1) and the spec `today-thread`.

## 1. The limit

- [x] 1.1 Test first, seen failing on `main`: « As a finger scrolls, the mascot is on the thread ».
- [x] 1.2 One limit in `useFollowed`, read by the thread and by « Plonger » (D1); the test of the thrown page follows it.
- [x] 1.3 Docs: `docs/dev/conventions-app.md` (the swimmer of the thread); `docs/spec-v1.md` checked, it says no number.

## 2. Integration

- [x] 2.1 Simulator iPhone 18 Pro, with an edition: four swipes at 740 and 1,300 points a second, then the page thrown. Done, 31 December 2026: the mascot is in the three rooms crossed by the finger, and not in the two crossed by the throw.
- [x] 2.2 `make check`, `code-reviewer` on the uncommitted diff, `/opsx:verify`. Done, 31 December 2026: 9,118 app tests green, backend and Swift too; two findings of the review on the docs and on the numbers of D1, corrected.
- [x] 2.3 `/dod-check` passes.
