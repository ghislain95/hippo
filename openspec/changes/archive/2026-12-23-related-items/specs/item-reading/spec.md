# item-reading

## ADDED Requirements

### Requirement: The detail of an item carries its links
The complete `Item` SHALL carry `related`, the list of its links, empty without any: for each, `item_id` the other item, `relation` (`completed_by` when the other item was captured after this one, `completes` when before) and `adds`, the sentence that says what the newer of the two brings; the items captured last first. An item summary SHALL NOT carry it (RG-144, RG-145, ADR-0017).

#### Scenario: Each side of a link is answered
- **GIVEN** an item of March linked to an item of December
- **WHEN** the user reads each of them
- **THEN** the first answers one link with the id of the second and `completed_by`, the second one with the id of the first and `completes`, both with the same `adds`

#### Scenario: The links come in a fixed order
- **GIVEN** an item with a link to an older item and to two newer ones
- **WHEN** the user reads it
- **THEN** `related` holds the three, the other item captured last first

#### Scenario: An item without link answers an empty list
- **WHEN** the user captures a link, then reads it
- **THEN** both answers hold `related` as an empty list

#### Scenario: The lists do not carry the links
- **GIVEN** two linked items
- **WHEN** the user lists the items
- **THEN** no entry has a `related` member

### Requirement: The sentence of a link is not searched
The full-text search SHALL NOT look into the sentences of the links: what the newer item brings is found in that item itself (RG-95, RG-144).

#### Scenario: A word of a sentence finds nothing
- **GIVEN** two linked items whose sentence holds the word `zanzibar`, which neither item holds
- **WHEN** the user searches `zanzibar`
- **THEN** the answer lists no item
