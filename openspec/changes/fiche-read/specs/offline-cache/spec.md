# Spec Delta

## MODIFIED Requirements

### Requirement: Filters select items and combine
The list SHALL filter by content type key, by category with every category below it, an item being in each of its categories, by tags (every one required), by read status, by pinned, by « has a fiche » and by À trier (no category); filters SHALL combine with each other and with the search. By read status, « to read » SHALL give the items never opened, « read » all the others, and « in progress » those of them whose place is kept: opened, their end not reached, their position rounding to 1 % or more. A filter on a type, category or tag absent from the copy SHALL answer an empty list (RG-13, RG-50, RG-51, RG-75, RG-96).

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

#### Scenario: What is in progress is read too
- **GIVEN** items `to_read`, `in_progress` at 0.45, at 0.005, at 0.004 and at 0, and `read` at 0.3
- **WHEN** the list is filtered on each read status
- **THEN** « to read » holds the first, « in progress » the second and the third, and « read » all but the first, each count being the length of its list

### Requirement: The item to resume is the one read last
The copy SHALL give as the item to resume, among the items whose place is kept, as the filter « in progress » lists them, the one whose `read_progress_at` is the latest, compared as instants; a missing or null date comes last, then the newest capture; none when no place is kept (RG-75, RG-97, RG-101).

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

#### Scenario: An item opened without being scrolled is not the one to resume
- **GIVEN** an item `in_progress` at 0 read today, and one `in_progress` at 0.2 read yesterday
- **WHEN** the item to resume is read
- **THEN** it is the second

### Requirement: The item to resume follows the pending reading writes
The item to resume SHALL take into account the pending reading writes, dated when they were made (RG-75, RG-101, RG-102).

#### Scenario: A fiche opened without network becomes the item to resume
- **GIVEN** a copy holding an item in progress read yesterday and an item to read with a fiche
- **WHEN** the second is opened without network, then scrolled to 20 %
- **THEN** the item to resume is still the first, then the second
