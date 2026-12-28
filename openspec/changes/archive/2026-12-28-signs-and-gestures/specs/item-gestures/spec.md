## MODIFIED Requirements

### Requirement: Each action of a card does what its name says
« Lu » SHALL force the reading status of an item to read, and « Non lu » of a read item to read; « Épingler » SHALL pin an item not pinned and « Ne plus épingler » unpin a pinned one; « Annoter » SHALL open the annotations sheet of the item and « Corriger » the sheet that files it, titled « Corriger » (`filing-sheet`), without a message, the card staying in front. An item marked read SHALL leave the block; a pinned one SHALL stay in front (RG-60, RG-75, RG-77, RG-78, RG-100, RG-137).

#### Scenario: A swipe on a pinned item unpins it
- **GIVEN** the default setting, and a pinned item to read
- **WHEN** its card is swiped to the left beyond a third
- **THEN** « Ne plus épingler » was shown, and the item is not pinned

#### Scenario: A swipe opens the annotations sheet
- **GIVEN** the setting `{"right":"annotate","left":"pin"}`, and an item to read
- **WHEN** its card is swiped to the right beyond a third
- **THEN** « Annoter » was shown in grey, the annotations sheet of that item is open, no message is shown, and nothing was queued

#### Scenario: A swipe opens the correction sheet
- **GIVEN** the setting `{"right":"read","left":"correct"}`, and an item to read
- **WHEN** its card is swiped to the left beyond a third
- **THEN** « Corriger » was shown in grey, the sheet « Corriger » of that item is open, and nothing was queued

#### Scenario: Read and pin work without network
- **GIVEN** the default setting, two items to read, and a server that does not answer
- **WHEN** the card in front is swiped to the right, then the next one, now in front, to the left, beyond a third
- **THEN** the first left the block, the second shows its pin, and both writes wait in the queue
