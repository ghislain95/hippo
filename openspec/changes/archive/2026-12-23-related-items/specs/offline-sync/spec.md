# offline-sync

## ADDED Requirements

### Requirement: A link brings its two items again
Making, replacing or removing a link SHALL bring both its items in the next incremental sync, with their `related`, even when nothing else of them changes; a comparison without link SHALL bring only the item whose cost it raised. The update that brings the links MUST NOT bring any item again (RG-97, RG-144, ADR-0035).

#### Scenario: A new link comes with the next sync
- **GIVEN** an old item synced long ago, and a newer one synced after its analysis
- **WHEN** they are linked, then the user sends a sync with the last token
- **THEN** the sync answers both items with their link

#### Scenario: A comparison without link does not bring the older item
- **GIVEN** two items synced after their analysis
- **WHEN** a comparison does not link them, then the user sends a sync with the last token
- **THEN** the sync answers the item analysed last, with its new cost, and not the other

#### Scenario: The update of the links brings no item again
- **GIVEN** a database of before the update with analysed items, and a token of its last sync
- **WHEN** the backend starts with the update and the user sends a sync with that token
- **THEN** the sync answers no item
