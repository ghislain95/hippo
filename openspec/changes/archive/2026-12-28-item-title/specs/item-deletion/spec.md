## ADDED Requirements

### Requirement: Both titles go with their item
Deleting an item SHALL clear the title of its user and the one Hippo gave (RG-79, RG-163).

#### Scenario: Neither title is left
- **GIVEN** an item whose title the user changed
- **WHEN** the user deletes it
- **THEN** its tombstone holds neither of the two titles
