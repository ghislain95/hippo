# Proposal

Backlog story: E9-04.

Rules: RG-51, RG-52, RG-53, RG-54, **RG-55 (amended)**, RG-56, RG-74, RG-90 · ADRs: ADR-0009, ADR-0042, ADR-0043.

## Why

Since `category-levels` the tree has no maximum depth, and the starting tree holds « Dev » under « Tech ». A category the AI proposes still goes directly under a root: one meant for « Dev » is created under « Tech », and the user has to move it. The prompt also still says « two levels at most », which no longer describes the tree it receives.

## What Changes

- **The AI proposes down to the third level (RG-55)**: the parent of a proposal may be a category of the first or of the second level. Decided with Ghislain on 2026-12-16.
- **A parent that is too deep is corrected to the nearest one allowed**: the category of the second level above it, no longer its root. A proposal is still never rejected for its parent.
- **Prompt version 6**: step 2 names the three levels and asks for the most precise category at any level. The description of `parent_id` in the `classify_item` envelope says the same.
- **The eval set gets a tree of more than two levels**: a case may name the tree it is played on. The twelve existing cases keep the former tree, so that their reports stay comparable; three new cases are played on a deeper one, frozen too.
- **Gate**: one paid run of the eval set without a blocking failure (golden rule 5). Ghislain agreed to a run on 2026-12-16, then chose the same day to play it once for this change and `free-sections` (prompt version 7), on the text of both. Both changes reach `main` in one pull request (design D5).

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `classification`: the parent a proposed category is given.

## Non-goals

- Limiting the depth of the tree for the user (ADR-0042) or of the categories the AI files in.
- Moving the categories already proposed or created.
- Changing when the AI proposes rather than files in a broader category.
- Changing a fiche schema, or the rest of the prompt.

## Impact

- **AI cost**: the fixed part of the prompt grows by a few dozen tokens; nothing measurable on the month. The gate run is shared with `free-sections`.
- **Private items**: no new path to the AI (RG-12).
- **Persisted data, API contract, app**: unchanged. The version of the envelope stays the same: only a description changes, so a batch in flight is still read.
- **User QA: no**. Nothing to do on the NAS.
