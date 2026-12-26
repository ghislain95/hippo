# web-supplement Delta

## ADDED Requirements

### Requirement: What the note left out or adds never leaves for a web search
A web search SHALL hold neither the `note_left_out` nor the `note_added` of its item (RG-12, RG-92, RG-143, RG-155).

#### Scenario: The two texts of the note do not leave for the web
- **GIVEN** a link with a question, whose `note_left_out` and `note_added` each hold a word that nothing else of the item holds
- **WHEN** the analyses are followed
- **THEN** the AI service received its web search, and no byte of it holds either word
