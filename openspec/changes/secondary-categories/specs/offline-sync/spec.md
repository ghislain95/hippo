## MODIFIED Requirements

### Requirement: Categories and tags carry their counts and colours
A category's `item_count` SHALL count the user's live items in it, as their main category or another one, and in every category below it, each item once; a tag's `item_count` the user's live items carrying it. A category's `display_color` SHALL be its own colour, else that of the nearest category above it that has one, else the default category colour `#3F71D3`, the Dev blue of the category palette (RG-50, RG-51, RG-58, RG-59, ADR-0035).

#### Scenario: A category counts the items of its subcategories
- **GIVEN** a root category with one live item, its subcategory with two live items and one deleted item
- **WHEN** the user sends a full sync
- **THEN** the root is answered with `item_count` 3 and the subcategory with `item_count` 2

#### Scenario: A tag counts the user's live items
- **GIVEN** a tag carried by two live items and one deleted item of the user
- **WHEN** the user sends a full sync
- **THEN** the tag is answered with `item_count` 2

#### Scenario: A subcategory inherits the colour of its root
- **GIVEN** a root category with colour `#3A7D44`, a subcategory without colour and a subcategory with colour `#AA0000`
- **WHEN** the user sends a full sync
- **THEN** the first subcategory has `color` null and `display_color` `#3A7D44`, the second `display_color` `#AA0000`

#### Scenario: A category without any colour takes the default colour
- **GIVEN** a root category without colour and its subcategory without colour
- **WHEN** the user sends a full sync
- **THEN** both have `color` null and `display_color` `#3F71D3`

#### Scenario: A category counts the items of every level below
- **GIVEN** a root, a category under it and one under that one, with one live item in each
- **WHEN** the user sends a full sync
- **THEN** they are answered, from the root down, with `item_count` 3, 2 and 1

#### Scenario: A category inherits from the nearest category above that has a colour
- **GIVEN** a root coloured `#3A7D44`, a category without colour under it, and one without colour under that one
- **WHEN** the user sends a full sync
- **THEN** the last is answered with `color` null and `display_color` `#3A7D44`

#### Scenario: An item in several categories counts once in each and above them
- **GIVEN** « Tech » holding « Dev » and « IA », « Cuisine », and one live item in « Dev », and in « IA » and « Cuisine » as other categories
- **WHEN** the user sends a full sync
- **THEN** « Tech », « Dev », « IA » and « Cuisine » are each answered with `item_count` 1

### Requirement: A change of the categories comes with the rows it changes
An incremental sync SHALL answer every category created, edited, accepted, moved or given another position, every item whose main or other categories a merge changed, and the tombstone of every category deleted or merged since its token; it MUST NOT answer a category for a change of its `item_count` only, nor for an edit that changed nothing (RG-72, RG-74, RG-97, ADR-0018, ADR-0035).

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

#### Scenario: A merge comes with the items it is another category of
- **GIVEN** an item in « IA », and in « K8s » as another category, a full sync done, then « K8s » merged into « Kubernetes »
- **WHEN** the user sends a sync with the token
- **THEN** the answer holds the item with « Kubernetes » among its other categories, the tombstone of « K8s », and no other row
