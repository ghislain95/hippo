# Proposal

Backlog: E10-10 (epic « Refonte visuelle »). Second half of the redesign of the fiche, after E10-05 (`fiche-redesign`).

Rules: **RG-150 (new: Pas à pas)**; also RG-41, RG-43, RG-44, RG-62, RG-75, RG-76, RG-103, RG-108, unchanged · ADRs: ADR-0011, ADR-0051, none contradicted, none added.

## Why

« Pas à pas » follows a recipe one step at a time, in large text, the screen kept awake. It stops short in three ways. A tutorial has numbered steps with their code and no such mode. A step says « ajouter la farine » and the quantity is on another page. And closing the mode to look at the fiche, then opening it again, starts over from the ingredients, whatever the step.

On 22 December 2026 Ghislain asked for one step at a time, large, with the quantities of the step in sight, taken up where it was left, and closed without losing anything.

## What Changes

- **« Pas à pas » for a tutorial**: its prerequisites, one page per step with its code, then the expected result and the troubleshooting. Same buttons as for a recipe: at the top of the fiche, and beside « Étapes ».
- **« Dans cette étape »**: under the text of a step of a recipe, the ingredients it names for certain, with their quantity for the whole recipe, recalculated with the portions. In doubt, nothing.
- **The mode opens again where it was left** while the fiche stays open: « Reprendre à l'étape 3 ». « Terminé » puts it back to its beginning.
- **A line that fills** instead of the dots, unreadable beyond ten steps; three pages drawn at most.
- Everything of today stays: ticks and portions shared with the fiche, « Pour N personnes », « Précédente », « Suivante », « Terminé », « Fermer », the swipe, « L'écran reste allumé ».

## Capabilities

### New Capabilities
- `step-by-step`: « Pas à pas », moved from `item-fiche` and extended.

### Modified Capabilities
- `item-fiche`: a tutorial has « Pas à pas » as its main gesture; the two requirements on the mode itself leave for `step-by-step`.

## Non-goals

- « Pas à pas » for a tip: its steps are short, read at a glance.
- Keeping the step after the fiche is left, or on the other iPhone.
- The ingredients of each step given by the AI, a duration per step with a timer: they need the schema of the recipe (design.md, « Left aside »).
- Colours, type, decorative drawing: E10-02.

## Impact

- **AI cost, API contract, database, prompt and fiche schemas**: none. No request is added.
- **Private items**: nothing of an item leaves the iPhone (RG-12).
- **Persisted data**: none. The step lives in memory while the fiche is open, as the ticks and the portions do.
- **Dependencies**: none new. `expo-keep-awake` is installed and already used by the mode.
- **Order of merge**: after `fiche-redesign`, archived: the delta of `item-fiche` modifies a requirement that change adds.
- **User QA: no** (go-ahead for the whole redesign on 22 December 2026, checked by daily use). One grouped look on the simulator comes with the redesign.
- **Open question for Ghislain**: none that blocks. The choices taken alone are listed in design.md, to be told to him.
