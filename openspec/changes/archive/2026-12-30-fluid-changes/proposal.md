# Proposal

Backlog: E10-25 (epic « Refonte visuelle »), asked by Ghislain on 30 December 2026.

Rules: none reworded. RG-12, RG-71, RG-131 and RG-150 hold as they are · ADRs: ADR-0051 and ADR-0057 applied.

## Why

Ghislain saw that a category of the library unfolds without any movement, « un exemple parmi tant d'autres », and asked for the whole app to be audited, nothing forgotten. Every screen was read: some 130 places change in one image. They have one cause. The app knows how to bring a screen in, a card out and a number up, but nothing in it moves when the *layout* changes: what unfolds, a row that leaves, an error that comes, all push the page at once.

## What Changes

- **What unfolds, unfolds**: a category, « Types », « Tags », an answer, a part of a form. What is below is pushed, and comes back with it. A touch halfway takes it back from where it is.
- **A row that leaves a list folds in its place; one that comes unfolds in its own**: shopping, lists of the library, « Ta veille », followed stories, what waits to be sent.
- **A state changes where one looks**: the plate of a segmented choice slides, a tick is drawn, a chip turns to its colour, an error unfolds under its field, a counter rolls.
- **What answered nothing under the finger now does**: the buttons of a header, a colour, an icon, a code to copy, an image to open.
- **An image opens from its place** and answers as in Photos: a pinch, a double tap, a pull down to close it. New gestures: to be confirmed by Ghislain once seen.
- **The switches take the colour of the theme**, no longer the green of iOS.
- **The share sheet too**: what it says when it changes state fades and settles, still with reduced motion.
- **A message that comes also leaves**: the toast goes down as it came.

**What stays alive**: everything. Nothing that moves today is taken away or slowed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-motion`: what comes into a page that is there, or leaves it, pushes what is below; what is chosen is seen to change.
- `item-fiche`: the image shown full screen opens from its place, and is looked at closely.

## Non-goals

- **The drawing of a screen.** Réglages, « Matins précédents » and the other bare screens are shown to Ghislain as mockups first, then coded in another change.
- What is deliberately still: the living scene of Aujourd'hui, a fiche shown for the first time, the cards of « Ta veille », a list that takes the place of another.
- The haptics: still none for a plain touch.

## Impact

- **AI cost**, **private items**, **persisted data**, **API contract**, **prompt and fiche schemas**, **dependencies**: none.
- **User QA: no.** Seen on the simulator before merging, then daily use.
