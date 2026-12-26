# offline-sync Delta

## ADDED Requirements

### Requirement: The two texts of the note come with their item
The sync SHALL answer an item with its `note_left_out` and its `note_added`, as they are after its last analysis. The update that brings them MUST NOT bring any item again (RG-97, RG-155, ADR-0035).

#### Scenario: The two texts come with the next sync
- **GIVEN** an item synced before its analysis
- **WHEN** its analysis gives both texts, then the user sends a sync with the last token
- **THEN** the sync answers the item with both texts

#### Scenario: The update of the capture notes brings no item again
- **GIVEN** a database of before the update with analysed items that have a capture note, and a token of its last sync
- **WHEN** the backend starts with the update and the user sends a sync with that token
- **THEN** the sync answers no item

### Requirement: A request brings its item again
Each change of a request SHALL bring its item in the next incremental sync, with its `requests`, even when nothing else of it changes: kept, postponed, answered, answered by nothing, cancelled, removed, or a compared fiche taken away. The update that brings the requests MUST NOT bring any item again (RG-97, RG-158, ADR-0035).

#### Scenario: A search that finds nothing comes with the next sync
- **GIVEN** an item synced while its request waits
- **WHEN** its search finds nothing sure, then the user sends a sync with the last token
- **THEN** the sync answers the item with its request `nothing` and its date

#### Scenario: A postponed request comes with the next sync, once
- **GIVEN** an item synced while its request waits, and the cap of the web reached
- **WHEN** the analyses are followed twice, with a sync after each
- **THEN** the first sync answers the item with its request `postponed`, and the second answers no item

#### Scenario: The update of the requests brings no item again
- **GIVEN** a database of before the update with analysed items that have a note, and a token of its last sync
- **WHEN** the backend starts with the update and the user sends a sync with that token
- **THEN** the sync answers no item
