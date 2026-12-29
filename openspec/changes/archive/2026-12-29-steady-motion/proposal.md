# Proposal

Backlog: E10-24 (epic « Refonte visuelle »), from the daily use of Ghislain on 29 December 2026.

Rules: RG-71, RG-134, RG-148 and RG-150 applied, not reworded · ADRs: ADR-0051 and ADR-0056 applied.

## Why

Ghislain saw movements that play once and are then stuck, and asked: « Vérifie toutes les animations partout ». Every movement of the app was read. Five of them do not hold when a finger is faster than they are, or when they are met a second time:

1. In « Pas à pas », « Suivante » twice then « Précédente » ends a page too far back, and the title flickers.
2. The stroke under the name of a step is drawn once, then stays whole for ever: what `living-strokes` has just corrected in a fiche.
3. The end of a review spends its only entrance before the night is seen, when « Précédente » or « Liste » is pressed within half a second.
4. A line let go past the third, then caught again while it slides out, does its action under the finger that holds it.
5. A floating bar rises again when « Réduire les animations » is turned on, then off; the actions of a lifted passage come out again.

## What Changes

- **« Pas à pas » goes to the last page asked for**, however fast its buttons are pressed. A finger that takes the pages has them at once.
- **The stroke of a step draws itself each time its page comes**, and is taken back once the page is out of sight.
- **The entrance of the end of a review is spent when the night starts to rise.** The vibration stays at the last card, once.
- **A line caught again is not done with**: its action waits for another release. A line taken away with its screen still does it.
- **A bar already there does not rise again** when reduced motion ends, nor do the actions of a lifted passage come out again.

**What stays alive**: everything. **What comes alive**: the strokes of « Pas à pas », at every page.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `step-by-step`: which page a button leads to; when the stroke of a step is drawn.
- `ink-drawings`: the same, where it names « Pas à pas ».
- `review-screen`: when the entrance of the last page is spent.
- `edition-gestures`: a line caught again, or taken away, on its way out.
- `floating-bars`: the end of reduced motion.

## Non-goals

- The drawing, the length and the pace of any movement.
- What is there at once and stays so: the night when the review opens on its last page or comes back from the list.
- Where a line caught again starts from: under the finger, as a line caught on its way back already does.

## Impact

- **AI cost**, **private items**, **persisted data**, **API contract**, **prompt and fiche schemas**, **dependencies**: none.
- **User QA: no.** Seen on the simulator before merging, then daily use.
