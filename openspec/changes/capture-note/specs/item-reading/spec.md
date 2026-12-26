# item-reading Delta

## ADDED Requirements

### Requirement: The detail of an item carries the two texts of its note
The complete `Item` SHALL carry `note_left_out`, what its capture note made its analysis leave out, and `note_added`, what the note adds to its content, each null without any. An item summary SHALL NOT carry them, and the full-text search SHALL NOT look into them: the note itself is searched already (RG-95, RG-145, RG-155, ADR-0017).

#### Scenario: An item answers the two texts of its note
- **GIVEN** an analysed link whose `note_left_out` is « le bootcamp » and whose `note_added` is « Fictor déjà testé »
- **WHEN** the user reads it
- **THEN** the answer holds both texts

#### Scenario: An item without them answers null
- **WHEN** the user captures a link with a capture note, then reads it before any analysis
- **THEN** both answers hold `note_left_out` and `note_added` as null

#### Scenario: The lists do not carry the two texts
- **GIVEN** an item with both texts
- **WHEN** the user lists the items
- **THEN** no entry has a `note_left_out` nor a `note_added` member

#### Scenario: A word that only the two texts hold finds nothing
- **GIVEN** an item whose `note_left_out` alone holds the word `zanzibar`
- **WHEN** the user searches `zanzibar`
- **THEN** the answer lists no item
