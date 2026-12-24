# offline-sync

## ADDED Requirements

### Requirement: A supplement brings its item again
Writing, replacing or removing a supplement SHALL bring its item in the next incremental sync, with its `web_supplement`, even when nothing else of it changes. The update that brings the supplements MUST NOT bring any item again (RG-97, RG-143, ADR-0035).

#### Scenario: A supplement comes with the next sync
- **GIVEN** an item synced after its analysis
- **WHEN** it gets a supplement, then the user sends a sync with the last token
- **THEN** the sync answers the item with its supplement

#### Scenario: The update of the supplements brings no item again
- **GIVEN** a database of before the update with analysed items, and a token of its last sync
- **WHEN** the backend starts with the update and the user sends a sync with that token
- **THEN** the sync answers no item
