## ADDED Requirements

### Requirement: The passages of the user go with their item
Deleting an item SHALL clear every passage of its user and the text that made them searchable (RG-79, RG-164).

#### Scenario: No word is left
- **GIVEN** an item with a passage changed and one annotated
- **WHEN** the user deletes it
- **THEN** its row and the search index hold none of their words, and its tombstone holds none
