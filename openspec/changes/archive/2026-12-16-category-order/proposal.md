# Proposal

Backlog story: **E9-05 — The order of the categories is the user's**. Fourth change of epic E9, after `library-shelves` (on which this branch starts).

Rules: RG-50, RG-51, RG-52, RG-53, RG-56, RG-72, RG-74, RG-90, RG-97, RG-102, RG-130, RG-131, **RG-132 (new: the order of the categories)** · ADRs: ADR-0009, ADR-0017, ADR-0018, ADR-0022, ADR-0032, ADR-0035, ADR-0042.

## Why

Ghislain wants to « réordonner et reclasser librement » his categories. Since `category-levels` he can place a category anywhere, but one at a time, through a form, and the order stays alphabetical. He chose, on mock-ups, a button to rearrange everything by dragging, and a long press to move a single category.

## What Changes

Decisions taken with Ghislain (2026-12-16):

1. **« Organiser »**, beside « Catégories » on the shelves, opens the whole tree for rearranging: a category is dragged by its handle between two others, or onto another to go inside it. « Annuler » leaves everything as it was; nothing is written before « Terminé », which writes it all at once, or nothing.
2. **« Déplacer vers… »** in the menu of a long press: every possible place, without dragging. A category moved this way goes last in its new group.
3. **The order is the user's, no longer the alphabet's.** A group (the roots, or the categories directly under one) that he never arranged stays in alphabetical order. In a group he arranged, a new category, created by him or proposed by the AI, comes last.
4. Both gestures need the network, like every gesture that manages categories (RG-102 keeps only an item's writes offline).

Made precise by the adversarial pass, from these decisions and the documents:

- **« Group » is written « siblings »** (« catégories sœurs ») in the rule, the contract and the code: the glossary keeps « groupe » for the stories of V2.
- **Arriving is not arranging.** A category moved by « Déplacer vers… », dropped *onto* another, or brought by a merge goes last where the siblings were arranged (decision 2), and to its alphabetical place where they never were (decision 3). Only a drop *between* two categories, or « Monter » and « Descendre », arranges them. Several that arrived follow each other by name.
- **Moving a proposal does not accept it** (RG-72), by either gesture.
- **A name already taken** where a category is dropped is refused at once, on the screen: the merge stays the gesture that reunites two categories (RG-74).
- **What changed meanwhile**: a category deleted, merged, renamed or moved meanwhile may refuse the whole arrangement; the app says so and keeps the user's work on the screen, on the up-to-date tree.

- **RG-132 (new)** writes this down.
- **The same order everywhere** the app lists categories: shelves, pickers, filter, merge sheet, the subcategories of a page.
- **Server**: the position of a category among those beside it, read in the sync; one write for a whole arrangement, checked as a whole (no loop, no name taken twice under a parent, only the user's live categories), all or nothing.
- **A category that appeared meanwhile** (the AI's proposal of the night, a creation elsewhere) is never lost nor moved by an arrangement that did not know it.
- **What the AI receives does not change**: the référentiel keeps its own order, so its bytes do not move when the user rearranges without changing a parent.
- **Without dragging**: VoiceOver moves a category up, down, or elsewhere.

The mock-ups are those shown to Ghislain (« Organiser », « Déplacer vers… »).

## Non-goals

- Ordering types, tags or items.
- Undo after « Terminé »; a history of arrangements.
- Creating, renaming, merging or deleting from the « Organiser » screen.
- Rearranging offline.
- What the AI may propose (`proposal-depth`).

## Capabilities

### New Capabilities

- `category-arrangement`: the « Organiser » screen of the app, its gestures and its write.

### Modified Capabilities

- `category-management`: the position of a category, the write of an arrangement, what a creation, a move and a merge do to positions.
- `offline-sync`, `offline-cache`: the position in the sync and in the order of the copy's tree.
- `classification`: a proposal comes last among arranged siblings; the référentiel keeps its order.
- `classification-actions`: « Déplacer vers… ».
- `library-shelves`, `library`: the order of the lists of categories, « Organiser » in the heading.
- `app-shell`: the icons of the two new lists of categories.

Checked against the specs: `item-fiche` says nothing of the order of its category choice and does not change; `user-isolation` gets its new entry from its own rule.

## Impact

- **AI cost**: none. **Private items**: none involved.
- **Persisted data**: one migration, a nullable column, no row rewritten: an empty position means « never arranged ».
- **API contract**: a member added to a category, one operation added.
- **Prompt, fiche schemas**: none.
- **Dependencies**: none. Dragging uses React Native alone (`PanResponder`, `Animated`); if the design proves it cannot be done well, it stops and says so, since a new dependency is Ghislain's decision.
- **Rollout**: an app older than this keeps the alphabetical order; this app on an older server gets a `404`, which it says in its own words.
- **Parallel work**: migration and contract numbers are checked just before merging.

User QA: no checklist (daily use, agreed on 2026-12-08); the simulator check on iPhone 18 Pro is done by the agent.
