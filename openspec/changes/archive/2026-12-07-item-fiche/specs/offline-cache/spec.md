## MODIFIED Requirements

### Requirement: An item is read complete from the copy
The copy SHALL give an item by its id as the complete `Item` the server answered, its fiche included, and nothing for an id it does not hold; a pending write of the queue (`offline-writes`) MUST NOT change this `Item`, which only a sync writes (ADR-0018, ADR-0035).

#### Scenario: An item is read with its fiche
- **GIVEN** a copy holding an analysed recipe with its fiche
- **WHEN** the item is read by its id
- **THEN** it is the `Item` as the server answered it, fiche included

#### Scenario: An unknown id gives nothing
- **WHEN** an item is read by an id the copy does not hold
- **THEN** there is none

#### Scenario: A pending write leaves the item as the server answered it
- **GIVEN** a copy holding an item not pinned, without annotations, in Dev
- **WHEN** it is pinned, annotated and moved to Cuisine without network, then read by its id
- **THEN** it is the `Item` as the server answered it: not pinned, without annotations, in Dev

### Requirement: Only rows still in the copy name, filter and index an item
An item's category, content type and tags SHALL count, for the filters, the names given and the search, only while that category, type or tag is in the copy; a tag received or removed SHALL be reflected by the next search on every item carrying it. An item whose category was removed SHALL be neither in À trier nor under any category filter. Only the name of a new tag of a pending write is searched and named before the copy holds it (RG-58, RG-95, RG-96, RG-102, ADR-0035).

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

## ADDED Requirements

### Requirement: The copy lists, filters, counts and searches an item with its pending writes
The list, the filters, the counts, the search and the names given for an item SHALL take its pending writes into account, as if the server had already accepted them: pin, annotations, read status and position, content type, category and tags (RG-77, RG-78, RG-95, RG-96, RG-102).

#### Scenario: A pending write is listed, filtered, counted and searched
- **GIVEN** a copy holding an item in Dev, not pinned, without annotations
- **WHEN** it is pinned, annotated « zanzibar » and moved to Cuisine without network
- **THEN** it is listed under « Épinglés » and under Cuisine, not under Dev, Cuisine counts it, and a search for `zanzibar` finds it

#### Scenario: A pending item with its names is read as it will be
- **GIVEN** a copy holding an item of type Article technique, tagged `java`
- **WHEN** its type is set to Tuto and its tags to `java` and `go` without network, `go` being a tag of the copy
- **THEN** the item read with its names has the type name « Tuto » and the tags `go` and `java`

### Requirement: A sync keeps the pending writes shown
Every page a sync applies to the live copy, and the replacement of the copy at the end of a full sync, SHALL show again the pending writes of the items they bring, and keep each item's analysis date as the server answered it (RG-97, RG-98, RG-102, ADR-0035).

#### Scenario: An incremental page keeps a pending write shown
- **GIVEN** a copy holding an item pinned without network
- **WHEN** an incremental sync answers the item, not pinned, with a new title
- **THEN** the item is listed under « Épinglés » with its new title

#### Scenario: A full sync keeps the pending writes and the analysis dates
- **GIVEN** a copy holding an item analysed after the review date, moved to Cuisine without network, and a token the server refuses with `410`
- **WHEN** the full sync answers the item in Dev, analysed at the same date
- **THEN** after the replacement the item is listed under Cuisine and the review counts still hold it

### Requirement: A new tag of a pending write is searched before it is in the copy
A tag name of a pending write that names no tag of the copy SHALL be searched and given with the item's names at once, but SHALL count in no filter nor count until a sync brings the tag (RG-58, RG-95, RG-96, RG-102).

#### Scenario: A new tag is searched but not filtered before the sync
- **GIVEN** a copy without the tag `zanzibar`
- **WHEN** an item is tagged `zanzibar` without network
- **THEN** a search for `zanzibar` finds it and its names hold `zanzibar`, while the tags of the copy do not list `zanzibar`

### Requirement: The item to resume follows the pending reading writes
The item to resume SHALL take into account the pending reading writes, dated when they were made (RG-75, RG-101, RG-102).

#### Scenario: A fiche opened without network becomes the item to resume
- **GIVEN** a copy holding an item in progress read yesterday and an item to read with a fiche
- **WHEN** the second is opened without network
- **THEN** it is the item to resume
