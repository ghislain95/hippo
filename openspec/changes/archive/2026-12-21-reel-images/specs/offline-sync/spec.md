# Delta for offline-sync

## ADDED Requirements

### Requirement: A screen reading brings its item again
An item whose screen outcome changes SHALL be answered by the next incremental sync with its `reel_sources`, even when its analysis changes nothing yet; the update that brings the screen texts MUST NOT bring any item again (RG-97, RG-107, ADR-0035).

#### Scenario: A screen text comes with the next sync
- **GIVEN** a reel synced before its analysis, then looked at by a night whose batch is still in progress
- **WHEN** the user sends a sync with the last token
- **THEN** the sync answers the item `submitted`, with its screen text

#### Scenario: The update of the screens brings no item again
- **GIVEN** a database of before the update with analysed reels and their transcripts, and a token of its last sync
- **WHEN** the backend starts with the update and the user sends a sync with that token
- **THEN** the sync answers no item

#### Scenario: A copy synced before the update reads its reels without screen
- **GIVEN** a copy in the app that holds a reel synced before the update, without the screen members
- **WHEN** its fiche is opened offline
- **THEN** the fiche shows its sources as before, and no screen
