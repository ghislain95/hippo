# Proposal

## Why

The AI proposes categories every night (RG-53) and the user can do nothing with them: every category route answers `501`. RG-72 and RG-74 make the review useful only if a proposal can be accepted, renamed or merged, and the tree can be kept in order. The app's Explorer tab and the review screen wait for these routes (backlog E4-07).

## What Changes

Framing decided with Ghislain on 3 December 2026 (Q1, Q7 to Q10 and the points he confirmed), then hardened by the adversarial pass of the same day (B1 to B4, T1 to T12, M1 to M10).

- **`GET /api/categories`**: every live category of the user, active and proposed, flat with `parent_id`, by id, with `display_color` and `item_count` as in the sync.
- **`POST /api/categories`** creates an `active` category: root, or under a live root of the user, active or proposed (the parent's status does not change). Unknown parent: `400 unknown-category`; parent that is a subcategory: `400 category-too-deep`; normalised name taken under this parent: `409 name-taken`.
- **`PATCH /api/categories/{category_id}`**: name, parent, description, colour, acceptance, in one transaction, all or nothing; an absent member changes nothing; a body that changes nothing writes nothing.
  - Renaming a proposed category or sending `status: active` accepts it; moving, recolouring or describing does not (RG-72). A rename is any name that differs, once trimmed, from the stored name trimmed: « kubernetes » to « Kubernetes » is one, the AI's unshown edge spaces are not (T1). Accepting a subcategory does not accept its root. `proposal_reason` stays.
  - Moving a category that has live subcategories under another one, or under itself or a subcategory, is refused (`category-too-deep`). The name must be free under the **final** parent (`name-taken`, RG-74), whatever is taken under the old one (T7).
  - Name and description are trimmed (RG-09): name 1 to 50 characters on one line (T8), description 200 at most, as for the AI; a blank name is refused, a blank description is cleared. Colour: `#RRGGBB`, stored in upper case; null inherits (RG-59).
- **`DELETE /api/categories/{category_id}`** deletes an empty category, proposed or active: no live item (private ones included) and no live subcategory (proposed ones included); otherwise `409 category-not-empty`. Already deleted or merged, and not purged: `204`.
- **`POST /api/categories/{category_id}/merge`** moves every live item and subcategory of the source into the target, then deletes the source, in one transaction (RG-72, RG-74):
  - a subcategory of the source whose normalised name exists under the target is merged into it (its items move, it is deleted); the others move under the target (Q7);
  - a target, or a subcategory merged into, that is `proposed` becomes `active` when the source, or the subcategory merged, is `active` (Q8); otherwise statuses do not change;
  - the target keeps its name, colour and description; pins, `user_edited` and analysis dates do not change: a category corrected by hand stays locked, on the target, and no item comes back to the review;
  - into itself or its own subcategory: `400 invalid-merge-target`; into a subcategory while the source has live subcategories: `400 category-too-deep`; unknown target: `400 unknown-category`;
  - sent again once done (the answer was lost): `200` with the target, nothing written (T11).
- **A merged category keeps where it went** (Q9), as long as its tombstone lives (30 days): an answer of the AI, batch or immediate, that names it by its id is filed under the final target, following successive merges, without an attempt counted; as the parent of a proposal, it is replaced by that target before RG-55 applies. A chosen category deleted by hand, or whose final target was, keeps being rejected (RG-35); such a parent makes a root, never a rejection (RG-55). A proposal of the same **name** as a merged category is a new proposal (RG-54).
- **Sync**: every moved item and every category row written advances its own modification sequence; a deleted or merged category leaves a tombstone without content, after the rows that left it (T4). A root whose displayed colour changes also writes its live subcategories without a colour of their own, whose displayed colour changes with it (T3). An `item_count` that changes writes nothing (ADR-0035).

## Capabilities

### New Capabilities
- `category-management`: listing, creating, editing, deleting and merging categories.

### Modified Capabilities
- `classification`: the merged parent of a proposal is followed before it is corrected.
- `item-analysis`: an answer naming a merged category is filed under its target.
- `offline-sync`: rows and tombstones written by a change of the categories, and their order.
- `item-deletion`: the tombstone of a merge target outlives those that point at it.
- `api-conventions`: the example of a route not implemented yet.

## Impact

- **Story**: E4-07.
- **Rules**: RG-09, RG-12, RG-35, RG-50 to RG-56, RG-59 to RG-61, RG-70, RG-72 to RG-74, RG-77, RG-79, RG-90. **ADR**: ADR-0004, ADR-0009, ADR-0010, ADR-0017, ADR-0018, ADR-0022, ADR-0032, ADR-0035.
- **Business rules written in `docs/metier.md`** (decided with Ghislain on 3 December 2026): RG-72 and RG-74 made precise (what accepts; names taken and their form; same-named subcategories; active into proposed; pins and corrections; a merge during an analysis; what « empty » means), RG-35 and RG-55 (a merged category).
- **AI cost**: none added; Q9 avoids paying twice for an answer. No path of this change calls the AI.
- **Private items**: no new path to the AI. A description or a name written by the user enters the référentiel (RG-52), as those of the AI and of the starting tree do.
- **Persisted data**: migration `00012_categories.sql` adds `categories.merged_into_id`. A merge and a deletion cannot be undone but by restoring a backup (RG-98).
- **API contract**: the five category operations (codes, descriptions, lengths, colour pattern), three problem descriptions. `info.version` 0.6.0.
- **Prompt or fiche schemas**: none; `docs/prompt/README.md` (validation steps) is completed.
- **Code**: new `internal/classification`; `internal/store` (category writes, merge, analysis write, purge), `internal/httpapi` (five handlers, stubs removed, strict bodies), `cmd/hippo`, `.golangci.yml`.
- **App**: the generated client only.

User QA: no.

## Non-goals

- The colour palette of the starting categories (decided on 2 December 2026: a separate change after the mockups).
- Content types and tags (E4-08).
- Undoing a merge; flattening a tree to allow a move; a third level (RG-51).
- Keeping the AI from proposing again a name merged earlier (RG-54 ignores deleted categories).
- Following a merge for a category chosen by hand: `PATCH` of an item answers `unknown-category` for a merged one.
- A full sync cut by a merge: the rows written meanwhile come with the next sync, as every write does.
