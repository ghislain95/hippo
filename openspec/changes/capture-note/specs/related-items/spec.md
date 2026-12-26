# related-items Delta

## ADDED Requirements

### Requirement: What the note left out or adds never leaves for a comparison
A comparison SHALL hold neither the `note_left_out` nor the `note_added` of either item (RG-12, RG-92, RG-144, RG-155).

#### Scenario: The two texts of the note do not leave for a comparison
- **GIVEN** two items to compare, whose `note_left_out` and `note_added` each hold a word that nothing else of the items holds
- **WHEN** the analyses are followed
- **THEN** the AI service received their comparison, and no byte of it holds any of these words
