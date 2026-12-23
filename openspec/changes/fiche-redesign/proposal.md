# Proposal

Backlog: E10-05 (epic « Refonte visuelle »). The follow-up on « Pas à pas » is E10-10, change `fiche-step-by-step`.

Rules: **RG-149 (new: table of contents)**, **RG-145 (its part on the source itself and on what the user wrote; `related-items` and `web-supplement` bring the others)**; also RG-12, RG-22, RG-23, RG-40, RG-41, RG-42, RG-43, RG-44, RG-45, RG-62, RG-75, RG-76, RG-97, RG-103, RG-106, RG-107, RG-108, RG-147, unchanged · ADRs: ADR-0011, ADR-0018, ADR-0027, ADR-0037, ADR-0051, ADR-0054, none contradicted, none added.

## Why

A fiche is complete, and hard to go through: fifteen sections make one long page, with no way to see what it holds nor to go to a part. The essential is in a box, or comes after a table of facts; the warnings of a tip come after its steps; the key points of an ordinary fiche come last. Nothing says that the AI wrote the text, nor from what.

On 22 December 2026 Ghislain approved the mockup and asked for one thing above all: **every important piece of information, first**, in a page that stays readable with one section as with fifteen, and that says in words where each thing comes from.

The current screen also has two faults this change must remove before adding movement: every scroll event redraws the whole fiche in React, and the strip « Reprendre à N % », placed in the content, moves the text when it leaves.

## What Changes

- **A table of contents** (« Sommaire »): a round button at the bottom right of a fiche of three sections or more opens a sheet with every title the fiche really shows, whole, then what is below it. One touch goes there. Going there is not reading: the position kept does not move, and the sheet offers to come back to the place that was being read.
- **The essential first, for every type**: the essential in larger text without a box, then the facts, then the main gesture (« Pas à pas », « Ouvrir dans Plans »), then the sections. The warnings and the material of a tip come before its steps; « Points clés » comes right after the summary of an ordinary fiche, which is also the one of a type the user created. Nothing is folded nor cut.
- **Where each thing comes from, in words**: « Écrit par l'IA d'après l'article » at the head, which opens the original; « Noté par toi » above the annotations and the note; « L'original » above what opens or was read from it.
- **« Reprendre à N % »** is laid over the bottom of the fiche: nothing moves when it leaves.
- **Movement**: the cover fills the width, stretches when pulled and recedes when scrolled; a section enters once when it first comes into view. Nothing moves with reduced motion, and nothing plays after a jump or a resume.
- **A scroll no longer redraws the fiche.**
- **A correction of the review by cards** (`review-deck`, merged on 23 December 2026), seen while looking at this change on the simulator: the card of a proposal fills the deck, so that nothing of the next card shows under it. No requirement changes: only the next card's edge was meant to show.

## Capabilities

### New Capabilities
- `fiche-contents`: the table of contents, going to a section, coming back, and what it does to the reading.

### Modified Capabilities
- `item-fiche`: the order of a fiche, its origin in words, « Reprendre » over the content, the cover, the cost of a scroll; and, without any change of behaviour, two points PR 126 delivered: the annotations sheet keeps a text that could not be saved, and opening a fiche to read never takes back a position the queue holds.
- `app-motion`: what is further down enters once, when it first comes into view; what enters is visible by default, and comes from further in a text opened for the first time.

## Non-goals

- Colours, type, mascot, icon, decorative drawing, Skia: E10-02. The ring of the mockup, which fills while reading, is a drawing: its button and its percentage are here, its drawing is not; the thin bar under the native bar stays the trace of the reading.
- Filing from the header (`secondary-categories`), the bar « Corriger » / « Bien rangé » (`review-deck`), « Trouvé sur le web » (`web-supplement`), « Dans tes autres fiches » (`related-items`): their place is planned, their content is theirs.
- « Pas à pas » itself: a recipe opens it from the top too, and it stays exactly the one of today. A tutorial, the quantities of a step and resuming at a step come with `fiche-step-by-step`.
- A field, a prompt or a schema: see « Left aside » in design.md.
- The order of the Markdown export, which stays the one of the schemas.

## Impact

- **AI cost, API contract, database, prompt and fiche schemas**: none. No request is added.
- **Private items**: nothing of an item leaves the iPhone; a private fiche is shown as any other (RG-12).
- **Persisted data**: none. The place to come back to lives in memory while the fiche is open, as the ticks do.
- **Dependencies**: none new. `react-native-reanimated` is installed and already used.
- **Routes**: one sheet, `contents/[id]`.
- **Size**: 13 code tasks. `fiche-step-by-step` (5 code tasks) follows, on the specs this change leaves.
- **Order of merge**: `item-covers` is on `main` (E10-04, PR 124). This change comes after `secondary-categories` and `review-deck`, and before `fiche-step-by-step`. `web-supplement` and `related-items` may come before or after: design D3 gives the line each adds.
- **User QA: no** (go-ahead for the whole redesign on 22 December 2026, checked by daily use). One grouped look on the simulator comes with the redesign.
- **Open question for Ghislain**: none that blocks. The choices taken alone are listed in design.md, to be told to him.
