## MODIFIED Requirements

### Requirement: The sync state tells what the copy is worth
The app SHALL expose a sync state: never synced; syncing, with the rows and the items received; up to date, with the time of the last success; offline, with that time if any; full resync; token refused; failed; copy unavailable. No answer within 30 seconds, `502`, `503` and `504` SHALL be offline; `500` and other errors failed, never retried in a loop. Errors MUST keep the copy (RG-97, ADR-0016).

#### Scenario: A sync in progress counts the rows received
- **GIVEN** an empty copy and a full sync of two pages of 100 and 50 rows
- **WHEN** the first page has been applied and the second is awaited
- **THEN** the state is syncing with 100 rows received

#### Scenario: A sync in progress counts the items received
- **GIVEN** an empty copy and a full sync whose first page holds 3 items, 24 categories and 7 content types
- **WHEN** the first page has been applied and the second is awaited
- **THEN** the state is syncing with 3 items received

#### Scenario: A successful sync reports up to date with its time
- **GIVEN** a clock at 2026-12-02 10:00 UTC
- **WHEN** a sync succeeds
- **THEN** the state is up to date since 2026-12-02 10:00 UTC

#### Scenario: No answer reports offline and keeps the copy
- **GIVEN** a copy holding item A, last synced at 2026-12-01 18:04 UTC
- **WHEN** a sync gets no answer from the server
- **THEN** the state is offline since 2026-12-01 18:04 UTC and the copy holds item A

#### Scenario: A gateway error reports offline
- **GIVEN** a copy holding item A
- **WHEN** the server answers `502`, then on the next sync `503`, then `504`
- **THEN** each time the state is offline and the copy holds item A

#### Scenario: A page without answer within 30 seconds reports offline
- **GIVEN** a copy holding item A, and a server that never answers
- **WHEN** a sync has waited 30 seconds for its page
- **THEN** the request is cancelled, the state is offline and the copy holds item A

#### Scenario: A 401 reports a refused token and keeps the copy
- **GIVEN** a copy holding item A
- **WHEN** the server answers `401`
- **THEN** the state is token refused and the copy holds item A

#### Scenario: A server error reports a failed sync and keeps the copy
- **GIVEN** a copy holding item A with token T1
- **WHEN** the server answers `500`
- **THEN** the state is failed, the copy holds item A and the stored token is T1

#### Scenario: A refused token reports a full resync while the copy is kept
- **GIVEN** a copy holding item A, a server that answers its token with `410`, and a full sync whose first page has not been answered
- **WHEN** the state is read
- **THEN** it is full resync, and the copy holds item A

### Requirement: Filters select items and combine
The list SHALL filter by content type key, by category with its subcategories, by tags (every one required), by read status, by pinned, by « has a fiche » and by À trier (no category); filters SHALL combine with each other and with the search. A filter on a type, category or tag absent from the copy SHALL answer an empty list (RG-13, RG-51, RG-96).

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

## ADDED Requirements

### Requirement: A blank query is no search
A query made of white space only SHALL list the items as without a search (RG-95, RG-96).

#### Scenario: A blank query lists every item
- **GIVEN** two items in the copy
- **WHEN** the list is read with a query of two spaces
- **THEN** it holds both items, newest first

### Requirement: The copy counts the items of a list
The copy SHALL give the number of items a list would hold with the same filters and search, without any limit (RG-96).

#### Scenario: The count equals the list for every filter
- **GIVEN** items that each filter, the search, and their combinations tell apart
- **WHEN** each list and its count are read, À trier with a category and a query without any word included
- **THEN** each count is the length of its list

### Requirement: The item to resume is the one read last
The copy SHALL give as the item to resume the item in progress whose `read_progress_at` is the latest, compared as instants; a missing or null date comes last, then the newest capture; none when no item is in progress (RG-97, RG-101).

#### Scenario: The item read last is the one to resume
- **GIVEN** two items in progress with `read_progress_at` `2026-12-03T10:00:05Z` and `2026-12-03T10:00:05.5Z`, and an item read later
- **WHEN** the item to resume is read
- **THEN** it is the item of `10:00:05.5Z`

#### Scenario: An item in progress without a date comes last
- **GIVEN** an item in progress whose stored summary has no `read_progress_at`, captured today, and an item in progress with a date, captured last month
- **WHEN** the item to resume is read
- **THEN** it is the item with a date

#### Scenario: No item in progress gives none to resume
- **GIVEN** items to read and read only
- **WHEN** the item to resume is read
- **THEN** there is none

### Requirement: An item is read with the names the copy holds
The copy SHALL give an item by its id with its category (name, root, colour), its content type name and its tags as the list gives them, and nothing for an id it does not hold (ADR-0035).

#### Scenario: An item is read with its category and type names
- **GIVEN** a recipe in Cuisine
- **WHEN** it is read with its names
- **THEN** its category is Cuisine with its colour, and its type name is « Recette »

#### Scenario: An unknown id has no names
- **WHEN** an id the copy does not hold is read with its names
- **THEN** there is none
