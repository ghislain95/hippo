# Proposal

Backlog: E10-26 (epic « Refonte visuelle »). Chosen by Ghislain on 30 December 2026, on an interactive mockup of five screens.

Rules: none reworded. RG-81, RG-82, RG-97, RG-109, RG-122 and RG-124 hold as they are · ADRs: ADR-0051 and ADR-0056 applied.

## Why

The redesign gave its colours to Aujourd'hui, the library, the review and the fiche. Three screens were left as rows of text, « Liste de courses », Réglages and « Matins précédents », and thirteen places still show the grey wheel of iOS while something is waited for.

## What Changes

- **« La mer monte »**: the shopping list opens on a sea. Each thing ticked makes it rise, the number left rolls, its name is struck with ink. When everything is taken, the mascot comes out of the water. Each aisle has its icon and its colour.
- **« Le carnet de bord »**: Réglages opens on one surface that says whether all is well, with « Synchroniser ». Under it, two tanks: what the AI cost this month, and what waits for the night, with their levels. Then the settings, each with its icon; the hour unfolds under its switch. No line goes away: the most technical ones are under « Le serveur ».
- **« Les aubes »**: each previous morning is a dawn. Its sky comes from its date, its sun is higher when more happened, the title of its main event can be read. An edition that was read has its sun down. Its page grows from it. The screen says that Hippo keeps the editions of the last seven days: a calendar was turned down by Ghislain, since it would invite to go back to mornings that are erased.
- **« La vague »**: one sign for every wait, a stroke of ink that runs along a swell, small in a button, larger on a whole screen.

**What stays alive**: everything that moves today, and everything these screens do or say.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-motion`: one sign says that something is waited for.
- `app-shell`: Réglages shows the state of the server and of the copy on one surface.
- `settings-screen`: the order of Réglages; the two tanks; the sign of the export.
- `shopping-list-screen`: the sea of the list, and the looks of the aisles.
- `edition-screen`: the previous mornings are dawns, and the screen says how long they are kept.
- `ink-relief`: a previous morning is raised as a card.

## Non-goals

- The bottle in the sea and the real moon, also chosen: they need a new rule in `docs/metier.md`, and have their own change, `sea-fantasies`.
- The native wheel of a pull to refresh: iOS draws it under the finger.
- How the list, the settings or the editions are read and written.

## Impact

- **AI cost**, **private items**, **persisted data**, **API contract**, **prompt and fiche schemas**, **dependencies**: none. The copy is only read a little more.
- **User QA: no.** Seen on the simulator before merging, then daily use.
