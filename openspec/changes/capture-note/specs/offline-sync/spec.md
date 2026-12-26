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
