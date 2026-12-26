# related-items Delta

## ADDED Requirements

### Requirement: What the note left out or adds never leaves for a comparison
A comparison SHALL hold neither the `note_left_out` nor the `note_added` of either item (RG-12, RG-92, RG-144, RG-155).

#### Scenario: The two texts of the note do not leave for a comparison
- **GIVEN** two items to compare, whose `note_left_out` and `note_added` each hold a word that nothing else of the items holds
- **WHEN** the analyses are followed
- **THEN** the AI service received their comparison, and no byte of it holds any of these words

### Requirement: A requested comparison makes no link and takes no place of one
A comparison asked by a capture note SHALL neither make, change nor remove a link, and an item compared at the request of its note SHALL still be compared with its own candidates, within their own bounds (RG-144, RG-158).

#### Scenario: A requested comparison leaves the links to the others
- **GIVEN** an item analysed with a note that asks to compare with « Parlotte », and three other items that share its subject
- **WHEN** the analyses are followed
- **THEN** the AI service received the requested comparison and three others, and only these three may make a link
