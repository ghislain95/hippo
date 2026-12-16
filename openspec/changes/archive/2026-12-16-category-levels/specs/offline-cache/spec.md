# offline-cache Specification (delta)

## RENAMED Requirements

- FROM: `### Requirement: A category's colour is its own, else its root's`
- TO: `### Requirement: A category's colour is its own, else that of the nearest category above`

## MODIFIED Requirements

### Requirement: Filters select items and combine
The list SHALL filter by content type key, by category with every category below it, by tags (every one required), by read status, by pinned, by « has a fiche » and by À trier (no category); filters SHALL combine with each other and with the search. A filter on a type, category or tag absent from the copy SHALL answer an empty list (RG-13, RG-51, RG-96).

#### Scenario: A category filter includes its subcategories
- **GIVEN** an item in root category Dev, one in its subcategory Java & Spring and one in Cuisine
- **WHEN** the list is filtered on Dev
- **THEN** it holds the first two items only

#### Scenario: Every tag filtered is required
- **GIVEN** an item tagged `kubernetes` and `helm`, and an item tagged `kubernetes` only
- **WHEN** the list is filtered on `kubernetes` and `helm`
- **THEN** it holds the first item only

#### Scenario: Filters combine with each other
- **GIVEN** a `recipe` to read, a `recipe` read and a `tip` to read
- **WHEN** the list is filtered on type `recipe` and read status to read
- **THEN** it holds the first item only

#### Scenario: À trier lists the items without a category
- **GIVEN** an item without category and an item in Cuisine
- **WHEN** the list is filtered on À trier
- **THEN** it holds the first item only

#### Scenario: Pinned lists the pinned items
- **GIVEN** a pinned item and an item not pinned
- **WHEN** the list is filtered on pinned
- **THEN** it holds the pinned item only

#### Scenario: A filter on an unknown category answers an empty list
- **WHEN** the list is filtered on a category id the copy does not hold
- **THEN** it is empty

#### Scenario: The fiche filter keeps the items that have a fiche
- **GIVEN** an item never analysed, an analysed item, and an analysed item queued again for analysis with its fiche kept
- **WHEN** the list is filtered on « has a fiche »
- **THEN** it holds the last two items only

#### Scenario: À trier with a category is empty
- **GIVEN** an item without category and an item in Cuisine
- **WHEN** the list is filtered on À trier and on Cuisine
- **THEN** it is empty

#### Scenario: A category filter includes every level below
- **GIVEN** Tech, Dev under it and Java & Spring under Dev, with one item in each, and one item in Cuisine
- **WHEN** the list is filtered on Dev, then on Tech
- **THEN** it holds the items of Dev and Java & Spring, then those of the three

### Requirement: Categories, types and tags carry counts computed from the copy
The copy SHALL give the categories as a tree of any depth, every category of the copy exactly once, the content types and the tags, each with the number of live items of the copy: a category counts its own items and those of every category below it; the counts sent by the server are not used. Categories that the pages applied so far leave under each other SHALL be given too (RG-51, RG-57, RG-58, ADR-0035).

#### Scenario: A category counts the items of its subcategories
- **GIVEN** a root category with one item, and its subcategory with two items
- **WHEN** the categories are read
- **THEN** the root counts 3 and the subcategory 2, under the root

#### Scenario: Counts follow the copy, not the server
- **GIVEN** a tag answered by the server with `item_count` 7, carried by two items of the copy
- **WHEN** the tags are read
- **THEN** the tag counts 2

#### Scenario: A deleted item no longer counts
- **GIVEN** a content type `recipe` carried by two items
- **WHEN** a sync answers the tombstone of one of them and the content types are read
- **THEN** `recipe` counts 1

#### Scenario: A subcategory whose category was deleted stays in the tree
- **GIVEN** a root category and its subcategory, then a sync that answers the root's tombstone
- **WHEN** the categories are read
- **THEN** the subcategory is given without a root, with its count

#### Scenario: A category counts the items of every level below
- **GIVEN** Tech, Dev under it and Java & Spring under Dev, with one item in each
- **WHEN** the categories are read
- **THEN** Tech counts 3, Dev 2 under it and Java & Spring 1 under Dev

#### Scenario: Categories left under each other halfway through a sync are still given
- **GIVEN** a copy where Dev is under Tech; on the server, Dev made a root, Tech moved under Dev, then Dev recoloured; and a sync cut after the page that holds Tech alone
- **WHEN** the categories are read, then the sync ends and they are read again
- **THEN** Dev and Tech are both given, once each, with their counts, then Tech is under Dev, a root

### Requirement: A category's colour is its own, else that of the nearest category above
The copy SHALL give each category the colour to show: its own colour; else that of the nearest category above it in the copy that has one; else the `display_color` the server sent for the highest category above it in the copy, itself when there is none. A category recoloured or uncoloured thus changes those below it without the server rewriting them (RG-59).

#### Scenario: A subcategory takes the new colour of its root
- **GIVEN** a root `#3A7D44` and its subcategory without colour, synced
- **WHEN** a sync answers the root recoloured `#AA0000` and nothing for the subcategory
- **THEN** the subcategory's colour is `#AA0000`

#### Scenario: A subcategory follows its root when the root loses its colour
- **GIVEN** a root `#3A7D44` and its subcategory without colour, synced
- **WHEN** a sync answers the root without colour, with `display_color` `#3A5BC7`, and nothing for the subcategory
- **THEN** the subcategory's colour is `#3A5BC7`

#### Scenario: A subcategory keeps its own colour
- **GIVEN** a root `#3A7D44` and its subcategory coloured `#123456`
- **WHEN** the categories are read
- **THEN** the subcategory's colour is `#123456`

#### Scenario: A category without any colour takes the colour the server sent
- **GIVEN** a root without colour, sent with `display_color` `#3A5BC7`, and its subcategory without colour
- **WHEN** the categories are read
- **THEN** both colours are `#3A5BC7`

#### Scenario: A category takes the colour of the nearest category above that has one
- **GIVEN** Tech `#3A7D44`, Dev under it without colour, Java & Spring under Dev without colour, IA under Tech `#123456` and Modèles under IA without colour
- **WHEN** a sync answers Tech recoloured `#AA0000` and nothing else
- **THEN** Dev and Java & Spring are `#AA0000`, IA and Modèles `#123456`
