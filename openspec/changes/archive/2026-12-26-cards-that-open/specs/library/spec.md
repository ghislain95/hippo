# Delta for library

## MODIFIED Requirements

### Requirement: Pulling the list syncs
Pulling the list SHALL request one sync and release its indicator after a second at most; the sync line says the rest. A page that grew from its tile SHALL be pulled the same way: it closes by its back button or from its left edge, not by a pull (ADR-0018).

#### Scenario: Pulling requests a sync and lets go
- **GIVEN** a server that does not answer
- **WHEN** the list is pulled
- **THEN** one sync is requested, and the indicator is gone after one second

#### Scenario: A page opened from its tile is pulled to sync
- **GIVEN** the page of Cuisine, opened from its tile
- **WHEN** it is pulled from its middle
- **THEN** one sync is requested, and iOS is allowed to close the page from its left edge only
