# Proposal

## Why

Two defects of the fiche screen, seen during the change `fix-fiche-title-and-resume` (pull request 93, 16 December 2026) and left out of it:

- **The progress bar leaves as soon as the fiche scrolls.** `docs/spec-v1.md` (« Fiche ») wants it stuck under the native bar. The screen makes it a sticky child of the scroll view, and React Native sticks such a child to the scroll view's own `contentInset`, zero here, never to the inset iOS adjusts. The bar goes up with the content and sticks at the top of the screen, behind the status bar. Seen on an iPhone 18 Pro, whose native bar is 116 points high.
- **« Reprendre à N % » outlives a new analysis.** When a sync replaces the open fiche with another analysis, its position goes back to 0 (RG-62). The offer, decided once at the opening, stays; accepting it records the position of the former fiche on the new one.

Both contradict a written behaviour, so the fix is a change, not a hotfix (`docs/dev/workflow.md`, « Hotfix »).

## What Changes

- The progress bar stays right under the native bar, whatever the scroll.
- « Reprendre à N % » goes when the fiche it was offered for is replaced by another analysis.

## Capabilities

### Modified Capabilities
- `item-fiche`: the requirement « The position is measured on the template only » says that the progress bar stays under the native bar; « Reopening a fiche in progress offers to resume » says that the offer goes with its fiche.

## Impact

- **Story**: none; correction of E5-04 (change `item-fiche`). **Rules**: RG-62, RG-75 and RG-76, unchanged. **ADR**: none.
- **AI cost**: none. **Private items**: no new path to the AI.
- **Persisted data**: none, no migration. A position already recorded by mistake on a new analysis stays so.
- **API contract**: unchanged. **Prompt or fiche schemas**: none.
- **Code**: `app/src/features/fiche/`.

User QA: yes, by daily use (visible in the app); it does not hold the merge.

## Non-goals

- The look and the place of « Reprendre à N % » when the fiche opens: above the image and the header, under the progress bar. Any scroll by the user already removes it, so it does not need to stick.
- The way the position is measured and recorded (pull request 92), and the target of « Reprendre » (pull request 93).
