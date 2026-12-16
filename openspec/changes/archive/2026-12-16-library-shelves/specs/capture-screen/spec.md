# Spec Delta

## MODIFIED Requirements

### Requirement: A capture leaves the block when its item arrives
A capture the server accepted SHALL stay in the block, « Envoyée », until the copy holds its item, then leave it, never shown both as a line and as an item; it SHALL leave it at the latest at the end of the first successful sync started after the answer (RG-06).

#### Scenario: The line gives way to the card
- **GIVEN** a link captured, accepted with `201`, and a sync that brings its item
- **WHEN** the shelves, then « Tous les éléments », are shown
- **THEN** the block is absent and the list holds the item

#### Scenario: An accepted capture waits for the sync
- **GIVEN** a link accepted with `201` and syncs that fail
- **WHEN** Aujourd'hui is shown
- **THEN** its line says « Envoyée »
