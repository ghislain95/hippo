# Delta for offline-sync

## ADDED Requirements

### Requirement: A listening brings its item again
An item whose voice outcome changes SHALL be answered by the next incremental sync with its `reel_sources`, even when its analysis changes nothing yet; the update that brings the transcripts MUST NOT bring any item again (RG-97, RG-106, ADR-0035).

#### Scenario: A transcript comes with the next sync
- **GIVEN** a reel synced before its analysis, then listened to by a night whose batch is still in progress
- **WHEN** the user sends a sync with the last token
- **THEN** the sync answers the item `submitted`, with its transcript

#### Scenario: The update of the voices brings no item again
- **GIVEN** a database of before the update with analysed reels, and a token of its last sync
- **WHEN** the backend starts with the update and the user sends a sync with that token
- **THEN** the sync answers no item
