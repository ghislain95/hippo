# Proposal

Backlog: E10-27 (epic « Refonte visuelle »). Chosen by Ghislain on 30 December 2026, on the interactive mockup of the bare screens: « La bouteille à la mer » and « La vraie lune », not « Ton année en houle ».

Rules: **RG-167 added** (« Bouteille à la mer »). RG-151 holds as it is. ADRs: ADR-0051 and ADR-0056 applied.

## Why

Ghislain asked for some fantasy in the app. « Remonté à la surface » (RG-151) brings back what was never read; nothing brings back what was read, kept, and forgotten since. And the moon that the app draws is always full.

## What Changes

- **« La bouteille à la mer »**: some Sundays, a bottle floats on the sea of Aujourd'hui. Touched, it gives back an item read long ago and not opened again since: its title, and when it was read. Its fiche opens from there. Ignored, it goes with the Sunday, and does not come back.
- **« La vraie lune »**: the night at the end of the review has a moon, in the phase of that very evening, with its name (« Dernier quartier »). The moon that Aujourd'hui draws at night has the same phase.

**What stays alive**: the mascot, its answers and its bubbles, the three waves, the sun, the stars, the glitter, « Remonté à la surface ».

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `today`: the bottle of a Sunday, what it holds and what it says.
- `today-scene`: the bottle on the water; the moon in its phase.
- `review-screen`: the moon of the night.

## Non-goals

- A notification, a badge or a count for the bottle: it is found, or not.
- A setting to turn either off.
- Moonrise, or where the moon stands in the real sky: no position is asked of the iPhone.

## Impact

- **AI cost**: none. **API contract**, **persisted data**, **prompt and fiche schemas**, **dependencies**: none. All is computed on the iPhone, from the copy.
- **Private items**: one may be in the bottle, as in « Remonté à la surface », with its lock; nothing is sent.
- **User QA: no.** Seen on the simulator before merging, then daily use.
