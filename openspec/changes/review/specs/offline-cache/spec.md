## ADDED Requirements

### Requirement: The copy keeps each item's analysis date
The copy SHALL keep, for each item, the instant of its `analyzed_at` as the last page holding it answered it, none for an item never analysed, replaced by every later row of the item, in the live copy and in the copy a full sync fills (RG-70, RG-97, ADR-0035).

#### Scenario: An analysed item keeps its analysis date
- **GIVEN** a server whose sync answers an item analysed at `2026-12-07T02:00:00.5Z` and an item never analysed
- **WHEN** the app syncs and the items analysed after `2026-12-07T02:00:00Z` are counted
- **THEN** the count is 1

#### Scenario: A reanalysis replaces the analysis date
- **GIVEN** a copy holding an item analysed at 01:00 with a review date of 02:00
- **WHEN** an incremental sync answers the item analysed at 03:00, and the items analysed since the review date are counted
- **THEN** the count is 1

#### Scenario: A full sync keeps the analysis dates it brings
- **GIVEN** a copy whose token the server refuses with `410`, and a full sync of two pages each holding an item analysed after the review date
- **WHEN** the app syncs and the items analysed since the review date are counted
- **THEN** the count is 2

### Requirement: The copy keeps the review date of the last page, replaced and never maximised
At the last page of a sync, the copy SHALL replace its review date by the page's `last_review_at`, null included, even when it is earlier; it SHALL compare it as an instant. A last page without that member, or with a value that is not a date, SHALL leave the review date unknown, and the sync SHALL still succeed. A sync that does not reach its last page MUST leave the review date as it was (RG-71, RG-97, RG-98, ADR-0035).

#### Scenario: The review date of the last page is kept
- **GIVEN** a server whose sync answers two pages, the first with `last_review_at` 01:00 and the last with 02:00
- **WHEN** the app syncs
- **THEN** the copy's review date is 02:00

#### Scenario: An earlier review date replaces a later one
- **GIVEN** a copy whose review date is 02:00, and a server restored from a backup whose sync answers `last_review_at` 01:00
- **WHEN** the app syncs
- **THEN** the copy's review date is 01:00

#### Scenario: A null review date replaces a date
- **GIVEN** a copy whose review date is 02:00, and a server whose sync answers `last_review_at` null
- **WHEN** the app syncs
- **THEN** the copy's review date is null, and known

#### Scenario: A page without review date leaves it unknown
- **GIVEN** a copy whose review date is 02:00, and an older server whose last page has no `last_review_at` member
- **WHEN** the app syncs
- **THEN** the sync succeeds and the copy's review date is unknown

#### Scenario: An unreadable review date leaves it unknown
- **GIVEN** a server whose last page answers `last_review_at` `garbage`
- **WHEN** the app syncs
- **THEN** the sync succeeds, the copy holds the page's rows, and its review date is unknown

#### Scenario: A sync cut before its last page keeps the review date
- **GIVEN** a copy whose review date is 02:00, and an incremental sync whose first page answers `last_review_at` 03:00, then fails with no answer
- **WHEN** the app syncs
- **THEN** the copy's review date is still 02:00

#### Scenario: A copy filled for another token forgets its review date
- **GIVEN** a copy whose review date is 02:00, filled through a token T-A
- **WHEN** the app opens it with a token T-B
- **THEN** the copy's review date is unknown until its next sync

### Requirement: The copy counts what the review block shows
The copy SHALL give, when its review date is known, the number of its items whose analysis date is strictly later than the review date, every analysed item when the review date is null, with the number of its proposed categories and proposed content types; it SHALL give none while the review date is unknown (RG-70, RG-73, RG-97).

#### Scenario: Items analysed after the review date are counted with the proposals
- **GIVEN** a copy whose review date is 02:00, items analysed at 01:59, 02:00 and 02:01, two proposed categories, an active category and a proposed type
- **WHEN** the review counts are read
- **THEN** they are 1 item, 2 categories and 1 type

#### Scenario: Dates written differently are the same instant
- **GIVEN** a copy whose last page answered `last_review_at` `2026-12-07T02:01:00.1Z`, and items analysed at `2026-12-07T02:01:00.100Z` and `2026-12-07T02:01:00.101Z`
- **WHEN** the review counts are read
- **THEN** they hold 1 item

#### Scenario: A deleted item no longer counts
- **GIVEN** a copy holding an item analysed after its review date
- **WHEN** an incremental sync answers the item's tombstone and the review counts are read
- **THEN** they hold 0 items

#### Scenario: An unknown review date gives no counts
- **GIVEN** a copy filled by an older server whose last page had no `last_review_at`, with analysed items
- **WHEN** the review counts are read
- **THEN** there are none

## MODIFIED Requirements

### Requirement: The copy's schema is versioned and never blocks the app
The copy SHALL carry a schema version: a new copy is created at the current version; an older one SHALL be migrated in one transaction, keeping its rows, its token and an interrupted full sync; a copy of a newer or unknown version, or whose migration fails, SHALL be dropped and recreated empty, so that the next sync fills it (RG-97).

#### Scenario: A new copy is created at the current version
- **WHEN** the copy is opened on an empty folder
- **THEN** its schema version is the current one, and it is empty

#### Scenario: A copy of an unknown version is dropped and refilled
- **GIVEN** a copy file whose schema version is higher than the app knows, holding item A
- **WHEN** the copy is opened, then the app syncs with a server that answers item B
- **THEN** the sync was a full sync and the copy holds item B only

#### Scenario: A copy of version 1 is migrated without a full sync
- **GIVEN** a copy file of schema version 1 with token T1, holding an item analysed at 02:00 and an item never analysed
- **WHEN** the copy is opened, then the app syncs with a server whose last page answers `last_review_at` 01:00 and no row
- **THEN** its schema version is the current one, the sync sent T1, and the review counts hold 1 item

#### Scenario: A migrated copy does not know its review date before its next sync
- **GIVEN** a copy file of schema version 1 holding an analysed item
- **WHEN** the copy is opened and the review counts are read
- **THEN** there are none

#### Scenario: A full sync interrupted under version 1 resumes after the migration
- **GIVEN** a copy file of schema version 1 holding item A, with a full sync interrupted after a first page holding item B analysed at 02:00 and its cursor C1
- **WHEN** the copy is opened, then the app syncs with a server that answers C1 with a last page holding item C and `last_review_at` 01:00
- **THEN** the request carried C1, the copy holds B and C and not A, and the review counts hold 1 item
