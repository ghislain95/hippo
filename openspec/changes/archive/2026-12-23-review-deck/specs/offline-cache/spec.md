## ADDED Requirements

### Requirement: The copy holds the cards passed of a review
The copy SHALL hold the cards passed of a review not completed, one row each, in the order they were passed: the key of the card, the date of the analysis the card of an item showed, and the date of the last review completed then. They are this iPhone's alone: they MUST NOT be sent, and no sync brings nor changes them. A full resync SHALL keep them; a copy opened for another server or token SHALL lose them, and so SHALL a copy recreated. A copy of the former version SHALL be migrated with its rows and its token kept (RG-90, RG-92, RG-98, RG-148).

#### Scenario: A full sync keeps the cards passed
- **GIVEN** a copy that holds two cards passed, and a server that asks for a full sync
- **WHEN** the app syncs
- **THEN** the items are those of the server, and the copy still holds the two cards, in the same order

#### Scenario: Another token loses the cards passed
- **GIVEN** a copy that holds the card of a proposed category, passed in a first review
- **WHEN** it is opened with another token, whose first review answers a proposed category with the same identifier
- **THEN** no card is passed

#### Scenario: A copy of version 11 is migrated without a full sync
- **GIVEN** a copy of version 11 holding an item, with token T1
- **WHEN** it is opened, then the app syncs
- **THEN** it still holds the item, keeps the cards passed from then on, and the sync sent T1
