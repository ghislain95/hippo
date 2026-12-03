# Delta: offline-sync

## ADDED Requirements

### Requirement: A change of the categories comes with the rows it changes
An incremental sync SHALL answer every category created, edited, accepted or moved, every item moved by a merge, and the tombstone of every category deleted or merged since its token; it MUST NOT answer a category for a change of its `item_count` only, nor for an edit that changed nothing (RG-72, RG-74, RG-97, ADR-0018, ADR-0035).

#### Scenario: A created, an edited and a deleted category come
- **GIVEN** a full sync done, then a category created, one renamed, one deleted, and one edited with its current values
- **WHEN** the user sends a sync with the token
- **THEN** the answer holds the first two, the tombstone of the third, and no other row

#### Scenario: A merge comes with its items, its subcategories and its tombstones
- **GIVEN** a full sync done, then « Photo », with one item, « Argentique » and « Outils », merged into « Dev », which has « Outils »; one item in the « Outils » of « Photo »
- **WHEN** the user sends a sync with the token
- **THEN** the answer holds the two items in « Dev » and its « Outils », « Argentique » under « Dev », the tombstones of « Photo » and its « Outils », and no other row

#### Scenario: A target made active comes
- **GIVEN** a proposed root, a full sync done, then an active category merged into the root
- **WHEN** the user sends a sync with the token
- **THEN** the answer holds the root, `active`

### Requirement: A merge is answered after what left the category
The rows a merge moves or makes active SHALL come, in the order of a sync, before the tombstones it leaves, the tombstone of a subcategory before that of its root, so that a copy that applied some pages only does not lack the category of a row it holds, as long as nothing wrote these rows again since the merge (RG-97, ADR-0035).

#### Scenario: The tombstones of a merge come last
- **GIVEN** a full sync done, then a root with two items, a subcategory moved and one reunited, with an item, merged into a proposed root
- **WHEN** the user sends a sync with the token and `limit=1`, following `next_cursor` until it is null
- **THEN** the pages hold the target, then the moved subcategory, then the items, then the tombstone of the reunited subcategory, then that of the root

### Requirement: A category whose displayed colour changes comes with it
When the displayed colour of a root changes, its live subcategories without a colour of their own SHALL be answered by the next incremental sync with the new `display_color` and a later `updated_at`; subcategories with their own colour MUST NOT be. A copy does not need it: it derives the colour from the root it holds (RG-59, ADR-0035).

#### Scenario: A recoloured root comes with the subcategories that inherit
- **GIVEN** a root with a subcategory without colour, one coloured `#AA0000` and a deleted one, and a full sync done
- **WHEN** the user recolours the root `#3A7D44`, then sends a sync with the token
- **THEN** the answer holds the root, then the first subcategory with `color` null and `display_color` `#3A7D44`, and no other row

#### Scenario: A root that loses its colour comes with the subcategories that inherit
- **GIVEN** a root coloured `#3A7D44` with a subcategory without colour, and a full sync done
- **WHEN** the user edits the root with the colour null, then sends a sync with the token
- **THEN** the answer holds both with `display_color` the default category colour

#### Scenario: A colour that displays the same brings the root only
- **GIVEN** a root without colour with a subcategory without colour, and a full sync done
- **WHEN** the user edits the root with the default category colour, then sends a sync with the token
- **THEN** the answer holds the root only

#### Scenario: A subcategory moved under a coloured root comes with its colour
- **GIVEN** a subcategory without colour, another root coloured `#3A7D44`, and a full sync done
- **WHEN** the user moves the subcategory under that root, then sends a sync with the token
- **THEN** the answer holds the subcategory with `display_color` `#3A7D44`, and no other row
