# Proposal

Backlog: E10-23 (epic « Refonte visuelle »), from the daily use of Ghislain on 29 December 2026.

Rules: RG-75, RG-76 and RG-148 applied, not reworded · ADRs: ADR-0051 and ADR-0056 applied.

## Why

The stroke under the title of a section is drawn as a fiche is read down. Ghislain expects it to go back as the fiche is read up, every time: « que ce soit réversible ». It does, but only in a fiche opened for the first time. Once a fiche was opened, or 1 % of it read, all its strokes are whole and still: « les vagues restent ouvertes et l'animation est bloquée ».

The cause: one decision, « does this fiche play its entrance? », taken once when the item comes, also decided whether the strokes follow the scroll. Without an entrance, the strokes were given no page to follow, and the sections did not tell where they are. An entrance plays once, because what it brings is then there. A stroke is not an entrance: it follows the finger, as the ink thread of Aujourd'hui does.

Ghislain also likes the movement of « Plus tard » in the review, and wants it a little faster.

## What Changes

- **The stroke follows the scroll in every fiche**, at every opening: drawn on the way down, taken back on the way up, in a fiche read, begun, opened again or opened from the review.
- **The rest of a fiche opened again stays simply there**: neither its sections, its titles nor the ink of its texts play again.
- **« Plus tard » is a quarter shorter**, and so is its way back, with the same movement.

**What stays alive**: everything. **What comes alive**: the strokes of every fiche already opened.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ink-drawings`: where the stroke is drawn by the scroll.
- `item-fiche`: what a fiche already read, or opened again, still does.
- `review-screen`: how long the pile steps aside.

## Non-goals

- Changing where a stroke starts and ends on the screen, or its drawing (`fiche-end`).
- The strokes of « Pas à pas », which draw themselves once, and those of a previous morning, which stay whole.
- The movement of a card passed, corrected or laid aside.

## Impact

- **AI cost**, **private items**, **persisted data**, **API contract**, **prompt and fiche schemas**, **dependencies**: none.
- **Speed**: a fiche opened again now computes its strokes at each image of a scroll, as a first reading always did; a stroke that is whole or not started still writes nothing.
- **User QA: no.** Seen on the simulator before merging, then daily use.
