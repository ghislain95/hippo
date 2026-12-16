## MODIFIED Requirements

### Requirement: A change of the categories comes with the rows it changes
An incremental sync SHALL answer every category created, edited, accepted, moved or given another position, every item moved by a merge, and the tombstone of every category deleted or merged since its token; it MUST NOT answer a category for a change of its `item_count` only, nor for an edit that changed nothing (RG-72, RG-74, RG-97, ADR-0018, ADR-0035).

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

## ADDED Requirements

### Requirement: An arrangement comes with the categories it changes, from the top down
The next incremental sync SHALL answer each category whose parent, position or displayed colour or icon an arrangement changed, once, with its `position` and a later `updated_at`, and no other row. In the final tree, a category SHALL come after the one above it, so that a copy that applied some pages only holds no loop the arrangement did not find there, as long as nothing wrote these rows again since (RG-59, RG-97, RG-130, RG-132, ADR-0035).

#### Scenario: An arrangement brings only what it changes
- **GIVEN** three roots arranged, the last two never holding anything, and a full sync done
- **WHEN** the user orders them with the last two swapped, then sends a sync with the token
- **THEN** the answer holds these two with their new positions, and no other row

#### Scenario: A category moved by an arrangement brings the levels below whose display changes
- **GIVEN** a category without colour holding one without colour and one coloured `#AA0000`, a root coloured `#3A7D44`, and a full sync done
- **WHEN** the user moves the first under that root by an arrangement, then sends a sync with the token
- **THEN** the answer holds the category, then the one without colour under it, both with `display_color` `#3A7D44`, and no other row

#### Scenario: An arrangement cut between two pages holds no loop
- **GIVEN** « Tech » holding « Dev », which holds « Java & Spring », a full sync done, then an arrangement that makes « Java & Spring » a root, with « Tech » under it and « Dev » still under « Tech »
- **WHEN** the user sends a sync with the token and `limit=1`, following `next_cursor` until it is null
- **THEN** « Java & Spring » comes before « Tech », and after each page the parents applied so far make no loop
