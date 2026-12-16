# Proposal

## Why

Two defects of the fiche screen, seen while fixing the measure of the reading position (pull request 92, 16 December 2026) and left out of it:

- **The title comes to the bar too late.** `docs/spec-v1.md` (« Fiche ») says the title moves to the bar once the header is scrolled past. The screen compares the scroll offset with the bottom of the header and adds the `contentInset` of the scroll event, always zero: React Native never sends the inset iOS adjusts. On an iPhone 18 Pro the title comes 116 points late.
- **« Reprendre à N % » stops too far.** The spec `item-fiche` says it scrolls the fiche to that position. The strip of the offer is part of the content: its height counts in the bottom of the template when the target is computed, then the strip goes away. Measured on the simulator: 73 % instead of 50 % on a recipe barely taller than the screen. Near the end, resuming may mark the fiche « Lu » (RG-75) without the user reading anything.

Both contradict a written behaviour, so the fix is a change, not a hotfix (`docs/dev/workflow.md`, « Hotfix »).

## What Changes

- The title comes to the bar when the end of the header goes under the native bar, and leaves it when the header comes back.
- « Reprendre à N % » scrolls to the recorded position of the fiche as it is laid out once the offer is gone. It resumes at the position itself, not at the rounded percentage it shows: 94.6 % is offered as « 95 % » and no longer reaches the 95 % that marks the fiche « Lu ».

## Capabilities

### Modified Capabilities
- `item-fiche`: the title in the bar becomes a requirement; the requirement « Reopening a fiche in progress offers to resume » says which layout and which position it resumes at.

## Impact

- **Story**: none; correction of E5-04 (change `item-fiche`). **Rules**: RG-75 and RG-76, unchanged. **ADR**: none.
- **AI cost**: none. **Private items**: no new path to the AI.
- **Persisted data**: none, no migration. A fiche already marked « Lu » by mistake stays so.
- **API contract**: unchanged. **Prompt or fiche schemas**: none.
- **Code**: `app/src/features/fiche/` and the test helpers of `app/src/testing/renderApp.tsx`.

User QA: yes, by daily use (visible in the app); it does not hold the merge.

## Non-goals

- The look and the place of the offer: it stays in the strip under the bar.
- The way the position is measured and recorded (pull request 92).
