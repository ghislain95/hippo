# Delta for offline-sync

## ADDED Requirements

### Requirement: A cost alone brings its item again
An item whose cost changes SHALL be answered by the next incremental sync, even when nothing else of it changes; the update that brings the cost MUST NOT bring any item again (RG-97, RG-105, ADR-0035).

#### Scenario: A dropped second pass brings its item again
- **GIVEN** an item synced with its first fiche while its second pass waits for the AI service
- **WHEN** the second answer is dropped, then the user sends a sync with the last token
- **THEN** the sync answers the item, with the first fiche and the cost of both answers

#### Scenario: The update brings no item again
- **GIVEN** a database of before the update with analysed items, and a token of its last sync
- **WHEN** the backend starts with the update and the user sends a sync with that token
- **THEN** the sync answers no item
