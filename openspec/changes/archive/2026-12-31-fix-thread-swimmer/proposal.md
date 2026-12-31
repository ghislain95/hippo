# Proposal

## Why

Ghislain, 31 December 2026: the small mascot at the tip of the ink thread of Aujourd'hui is gone when the page is scrolled down.

It leaves while a room goes by in less than a tenth of a second, 720 points a second (change `living-today`, design D8). An ordinary swipe takes the page at about 740: the mascot leaves as soon as a finger scrolls. Seen on an iPhone 18 Pro simulator, four such swipes through an edition: it is there in one image out of twenty-seven. The app of before the changes of 30 December does the same: it is the limit itself, not something broken since.

The limit is written in a scenario, so the fix is a change, not a hotfix (`docs/dev/workflow.md`, « Hotfix »).

## What Changes

- The mascot stays on the thread as a finger scrolls, and leaves only when the page is thrown, faster than 1,500 points a second.
- One limit for all that a scroll carries, the one « Plonger » has already.

## Capabilities

### Modified Capabilities
- `today-thread`: « The mascot swims at the tip of the thread » says that it is there as a finger scrolls, and from what speed it leaves.

## Impact

- **Story**: none; correction of E10-17 (change `living-today`). **Rules**: none. **ADR**: ADR-0051, unchanged.
- **AI cost**: none. **Private items**: no new path to the AI.
- **Persisted data**, **API contract**, **prompt or fiche schemas**: none.
- **Code**: `app/src/ui/motion/`, `app/src/features/today/`.

User QA: yes, by daily use (visible in the app); it does not hold the merge.

## Non-goals

- The first room, right under the scene, whose thread has no mascot while the large one is still seen.
- The mascot behind a block: it is not seen there, as before.
