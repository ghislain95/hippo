## ADDED Requirements

### Requirement: A copy made before the other categories gets them without a full sync
A copy of an older version SHALL be migrated with the other categories its stored items already carry, none for the others, keeping its rows, its token and an interrupted full sync (RG-50, RG-97).

#### Scenario: A copy of version 10 is migrated with the other categories it received
- **GIVEN** a copy of version 10 with token T1, holding an item answered by a newer server with IA and Infra as another category, and an item answered by an older server without the member
- **WHEN** the copy is opened, then the app syncs with a server that answers no row
- **THEN** the sync sent T1, Infra lists and counts the first item, and the second has no other category

#### Scenario: A full sync interrupted under version 10 keeps the other categories
- **GIVEN** a copy of version 10 with a full sync interrupted after a page holding an item in IA, and in Infra as another category
- **WHEN** the copy is opened, then the full sync ends
- **THEN** Infra lists the item

## MODIFIED Requirements

### Requirement: Filters select items and combine
The list SHALL filter by content type key, by category with every category below it, an item being in each of its categories, by tags (every one required), by read status, by pinned, by « has a fiche » and by À trier (no category); filters SHALL combine with each other and with the search. A filter on a type, category or tag absent from the copy SHALL answer an empty list (RG-13, RG-50, RG-51, RG-96).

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

#### Scenario: A category filter finds the items it is another category of
- **GIVEN** Tech with Infra under it, an item in IA and in Infra as another category, and an item in IA only
- **WHEN** the list is filtered on Infra, on Tech, then on IA
- **THEN** it holds the first item, once, with the category IA; the same; then both

### Requirement: Categories, types and tags carry counts computed from the copy
The copy SHALL give the categories as a tree of any depth, every category of the copy exactly once, the content types and the tags, each with the number of live items of the copy: a category counts the items in it, as their main category or another one, and in every category below it, each item once; the counts sent by the server are not used. Categories that the pages applied so far leave under each other SHALL be given too (RG-50, RG-51, RG-57, RG-58, ADR-0035).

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

#### Scenario: An item in several categories counts once in each and above them
- **GIVEN** Tech with Dev and IA under it, and Cuisine; an item in Dev, and in IA and Cuisine as other categories; an item in Dev only
- **WHEN** the categories are read
- **THEN** Tech counts 2, Dev 2, IA 1 and Cuisine 1

### Requirement: Only rows still in the copy name, filter and index an item
An item's categories, content type and tags SHALL count, for the filters, the names given and the search, only while that category, type or tag is in the copy; a tag received or removed SHALL be reflected by the next search on every item carrying it. An item whose main category was removed SHALL not be in À trier, and be found under its other categories only. Only the name of a new tag of a pending write is searched and named before the copy holds it (RG-58, RG-95, RG-96, RG-102, ADR-0035).

#### Scenario: A removed tag no longer finds nor filters its items
- **GIVEN** an item tagged `helm` and `kubernetes`
- **WHEN** a sync answers the tombstone of `helm`, then the copy is searched for `helm` and filtered on `kubernetes`
- **THEN** the search finds nothing, and the filter lists the item with `kubernetes` as its only tag name

#### Scenario: An item received before its renamed tag is searched under the new name
- **GIVEN** a full sync whose first page answers an item tagged with tag 5, and whose last page answers tag 5 named `kubernetes`
- **WHEN** the full sync ends and the copy is searched for `kubernetes`
- **THEN** the item is found

#### Scenario: An item whose category was removed is neither in À trier nor in a category
- **GIVEN** an item in Cuisine
- **WHEN** a sync answers the tombstone of Cuisine, then the list is filtered on À trier
- **THEN** the item is not listed, and it is still listed without filter

#### Scenario: An item whose main category was removed stays in the others
- **GIVEN** an item in Cuisine, and in Maison as another category
- **WHEN** a sync answers the tombstone of Cuisine
- **THEN** the filter on Maison lists the item, Maison counts it, and À trier does not list it

### Requirement: An item is read with the names the copy holds
The copy SHALL give an item by its id with its main category (name, those above it, colour, icon), the names of its other categories in the order of the tree, its content type name and its tags as the list gives them, and nothing for an id it does not hold (RG-50, RG-130, ADR-0035).

#### Scenario: An item is read with its category and type names
- **GIVEN** a recipe in Cuisine
- **WHEN** it is read with its names
- **THEN** its category is Cuisine with its colour and its icon, and its type name is « Recette »

#### Scenario: An unknown id has no names
- **WHEN** an id the copy does not hold is read with its names
- **THEN** there is none

#### Scenario: An item is read with its other categories
- **GIVEN** an item in IA, and in Dev, Infra and a category the copy does not hold as other categories, Infra arranged before Dev
- **WHEN** it is read with its names
- **THEN** its category is IA and its other categories are Infra, then Dev

### Requirement: The copy lists, filters, counts and searches an item with its pending writes
The list, the filters, the counts, the search and the names given for an item SHALL take its pending writes into account, as if the server had already accepted them: pin, annotations, read status and position, content type, categories and tags (RG-77, RG-78, RG-95, RG-96, RG-102).

#### Scenario: A pending write is listed, filtered, counted and searched
- **GIVEN** a copy holding an item in Dev, not pinned, without annotations
- **WHEN** it is pinned, annotated « zanzibar » and moved to Cuisine without network
- **THEN** it is listed under « Épinglés » and under Cuisine, not under Dev, Cuisine counts it, and a search for `zanzibar` finds it

#### Scenario: A pending item with its names is read as it will be
- **GIVEN** a copy holding an item of type Article technique, tagged `java`
- **WHEN** its type is set to Tuto and its tags to `java` and `go` without network, `go` being a tag of the copy
- **THEN** the item read with its names has the type name « Tuto » and the tags `go` and `java`

#### Scenario: Pending categories are filtered and counted
- **GIVEN** a copy holding an item in IA, and in Infra as another category
- **WHEN** it is filed in Dev with IA as its other category, without network
- **THEN** Dev and IA list and count it, and Infra does neither

#### Scenario: A pending write of an older app changes the main category only
- **GIVEN** a queue holding a write of an older app, `{"category_id":<Infra>}` alone, for an item in IA, and in Infra and Dev as other categories
- **WHEN** the copy is opened
- **THEN** the item is shown in Infra, with Dev as its only other category
