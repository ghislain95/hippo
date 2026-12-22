# Proposal

Backlog story: **E9-09 — Plusieurs catégories par élément, et ranger depuis la fiche** (epic E9 — Organiser la bibliothèque; to add to `docs/backlog.md`). Points B1 and B4 of the scoping of 22 December 2026, accepted by Ghislain that day, with a GO to carry the change to the merge.

Rules: RG-11, RG-12, RG-13, RG-57, RG-61, RG-63, RG-70, RG-72, RG-73, RG-90, RG-96, RG-97, RG-102, RG-131, RG-132 · **RG-50, RG-51, RG-60, RG-74 and RG-91 completed** (exact text in `design.md`) · ADRs: **ADR-0052 (new; replaces only « une seule catégorie » of ADR-0010)**, ADR-0017, ADR-0018, ADR-0022, ADR-0035, ADR-0042.

## Why

« L'IA pour automatiser son infra » is filed in IA, and Ghislain does not find it when he browses Infra. He decided that an item has a main category and can also be in others: the AI proposes three at most in all, he adds as many as he wants. And filing an item goes through a menu, a sheet, a row, a choice and « OK » today: touching its category on the fiche should be enough.

## What Changes

- **A main category and others.** The main one alone gives the colour, the icon, the path and the export folder. The item is found in each of its categories.
- **Everything that reads a category follows**: numbers (an item counts once in a category, those above included), filters, search within a category, sync, local copy, Markdown export, merge and deletion of a category, review.
- **Filing from the fiche**: the category and the type of the header can be touched. « Ranger » shows the tree of the library, unfolding in place, with a box on each category: checked, the item is in it. The first one checked is the main one, « En principale » gives that place to another. The types are under the tree, « Nouveau type » included. Saved at once, with or without network, « Annuler » offered after. The gestures are those of the mockup Ghislain approved.
- « Corriger… » stays, from the review too, with the same tree and the same gestures.

## Non-goals

- **The AI choosing several categories**: `analysis-prompt-13` (prompt, response schema, eval set, paid). Until then an analysis files in one category, as today.
- Filing existing items in other categories: none is touched.
- Proposing an analysis after a change of type: a corrected type is not sent to the AI yet (known defect, `analysis-prompt-13`).
- Creating a category from « Ranger »; filing several items at once.
- Colours and drawings: this change says behaviours, the redesign says how they look.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `item-editing`: `secondary_category_ids`; one manual correction for the main category and the others.
- `item-reading`: the list and its category filter.
- `category-management`: a merge and a deletion take the other categories into account.
- `offline-sync`: numbers of distinct items; the items a merge changes.
- `item-deletion`: the other categories go with the item.
- `classification`: nothing of them is given to the AI.
- `markdown-export`: one file per item; `other_categories`.
- `offline-cache`: copy version 10, filters, numbers, names, pending writes.
- `offline-writes`: the main category and the others are one write.
- `item-fiche`: header, « Ranger », type from the header, « Annuler »; the category step of « Corriger ».
- `library`, `review-screen`, `app-shell`: what a row, a card of the review and the icons show.
- `category-arrangement`: « Ranger » is one more list in the order of the user.

## Impact

- **AI cost**: none. No request changes, which a scenario proves byte for byte.
- **Prompt and fiche schemas**: none.
- **Private items**: filed like the others, by the user only; nothing sent (RG-12).
- **Persisted data**: migration `00033_item_categories.sql`, one new table, empty. No row rewritten.
- **API contract**: 0.24.0. `secondary_category_ids` on `Item`, `ItemSummary` (always answered) and `ItemPatch` (optional); problem type `no-main-category`. An older app that changes the main category leaves the others as they are.
- **App copy**: version 10, filled from the items it holds, without a full sync. Write queue: version 6, unchanged.
- **User QA: yes** (visible in the app); by daily use, as Ghislain decided.
