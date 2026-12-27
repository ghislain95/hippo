## ADDED Requirements

### Requirement: VoiceOver reads the card in front and reaches its actions
The card in front SHALL be one button that opens the item, read with its place, « 1 sur 5 », whose custom actions are those of its menu but « Ouvrir », in the same order and with the same names, then « Suivante » when there is another card. The cards behind it and the buttons under it SHALL be hidden from VoiceOver, which would otherwise be told the same action twice. Once a card leaves the front, by an action or by « Suivante », or comes back to it by « Annuler », VoiceOver's focus SHALL go to the card in front; when the block itself goes, its last card gone (RG-100), the app SHALL not move the focus, and iOS places it (RG-137).

#### Scenario: A card offers its actions to VoiceOver
- **GIVEN** an item to read not pinned
- **WHEN** its card is read by its role, and « Épingler » is activated
- **THEN** it is a button whose actions are « Épingler », « Annoter », « Marquer comme lu » and « Corriger… », and the item is pinned

#### Scenario: The focus goes to the card that took the place
- **GIVEN** three items to read
- **WHEN** « Marquer comme lu » is activated on the first card
- **THEN** VoiceOver's focus is on the card of the second item, now in front

#### Scenario: The buttons under a card add nothing for VoiceOver
- **GIVEN** the default setting, and two items to read
- **WHEN** the elements of « À lire » are read in order
- **THEN** they are its title, « Tout voir (2) » and one button, the card in front, read with « 1 sur 2 », whose actions are « Épingler », « Annoter », « Marquer comme lu », « Corriger… » and « Suivante »

#### Scenario: The focus goes to the first card after the last
- **GIVEN** two items to read, the second in front
- **WHEN** « Marquer comme lu » is activated on it
- **THEN** VoiceOver's focus is on the card of the first item

#### Scenario: « Suivante » takes VoiceOver to the next card
- **GIVEN** three items to read
- **WHEN** « Suivante » is activated on the card in front
- **THEN** VoiceOver's focus is on the card of the second item, read with « 2 sur 3 »

## MODIFIED Requirements

### Requirement: A swipe beyond a third of a card does the action of its side
The card in front of the pile, swiped to the right or to the left, SHALL follow the finger as a card of the review does (`review-screen`) and show, on it, the name of the action of that side in its colour; released beyond a third of the width of the screen, or thrown that way, it SHALL do that action, and released before, nothing. An action that takes the item out of the block SHALL take the card off by that side; after any other the card SHALL come back to its place. A side whose action is `none` SHALL not move. The action SHALL be the one the copy holds for that side, the defaults while it holds none; the setting of the edition SHALL never be used (RG-137).

#### Scenario: A swipe to the right marks the item read
- **GIVEN** the default setting, and six analysed items to read
- **WHEN** the card of the newest is swiped to the right beyond a third and released
- **THEN** « Lu » was shown on it in the accent colour, the item is read, its card left the pile by the right, the sixth item came up in it, and one write making it read is in the queue

#### Scenario: A swipe to the left pins the item
- **GIVEN** the default setting, and an item to read not pinned
- **WHEN** its card is swiped to the left beyond a third and released
- **THEN** « Épingler » was shown on it in the warning colour, the item is pinned, and its card came back in front, with its pin

#### Scenario: A short swipe on a card does nothing
- **GIVEN** the default setting, and an item to read
- **WHEN** its card is swiped to the right over a quarter of the width of the screen and released
- **THEN** the card comes back, the item is still to read, and nothing was queued

#### Scenario: A side of « À lire » set to none does not move
- **GIVEN** the setting `{"right":"read","left":"none"}`
- **WHEN** a card is swiped to the left
- **THEN** the card does not move, and nothing was queued

#### Scenario: The setting of « À lire » chosen on the other iPhone is used
- **GIVEN** a copy whose setting of « À lire » is `{"right":"pin","left":"read"}`, as the other iPhone chose it
- **WHEN** a card is swiped to the right beyond a third
- **THEN** « Épingler » was shown, and the item is pinned

#### Scenario: A card of « À lire » thrown does the action of its side
- **GIVEN** the default setting, and an item to read
- **WHEN** its card is thrown to the right at 1 000 points a second, and released after a sixth of the width of the screen
- **THEN** the item is read

#### Scenario: A card goes off by the side it was swiped to
- **GIVEN** the setting `{"right":"pin","left":"read"}`, and two items to read
- **WHEN** the card in front is swiped to the right beyond a third, then to the left beyond a third
- **THEN** it came back with its pin the first time, and went off by the left, read, the second

### Requirement: Each action of a card does what its name says
« Lu » SHALL force the reading status of an item to read, and « Non lu » of a read item to read; « Épingler » SHALL pin an item not pinned and « Ne plus épingler » unpin a pinned one; « Annoter » SHALL open the annotations sheet of the item and « Corriger » its sheet « Ranger » (`filing-sheet`), without a message, the card staying in front. An item marked read SHALL leave the block; a pinned one SHALL stay in front (RG-60, RG-75, RG-77, RG-78, RG-100, RG-137).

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
- **THEN** « Corriger » was shown in grey, the sheet « Ranger » of that item is open, and nothing was queued

#### Scenario: Read and pin work without network
- **GIVEN** the default setting, two items to read, and a server that does not answer
- **WHEN** the card in front is swiped to the right, then the next one, now in front, to the left, beyond a third
- **THEN** the first left the block, the second shows its pin, and both writes wait in the queue

### Requirement: Read and pin say what they did, with « Annuler »
After « Lu » or « Épingler » or their opposite, a message SHALL say what was done, above the tab bar, with « Annuler », for 5 seconds, or 10 while VoiceOver runs, and SHALL be announced: « Lu. », « Non lu. », « Épinglé. », « Plus épinglé. ». « Annuler » SHALL bring the item back to what it was: an item marked read from the block SHALL come back in front of the pile, to read, without reading position nor reading date (RG-75, RG-77, RG-102, RG-137).

#### Scenario: A read is undone
- **GIVEN** the default setting, an item to read, and a server that answers
- **WHEN** its card is swiped to the right beyond a third, then « Annuler » is pressed within 5 seconds, then the queue is replayed
- **THEN** « Lu. » was shown, the card is back in front, and the server answers the item `to_read`, with `read_progress` 0, `read_at` and `read_progress_at` null, as before the swipe

#### Scenario: A read undone without network sends nothing that reads it
- **GIVEN** the default setting, an item to read, and a server that does not answer
- **WHEN** its card is swiped to the right beyond a third, then « Annuler » is pressed, then the server answers and the queue is replayed
- **THEN** the card is back in front, and the server received no write making the item read

#### Scenario: A pin is undone
- **GIVEN** the default setting, and an item to read not pinned
- **WHEN** its card is swiped to the left beyond a third, then « Annuler » is pressed
- **THEN** « Épinglé. » was shown, and the item is not pinned

#### Scenario: An unpin says it
- **GIVEN** the default setting, and a pinned item to read
- **WHEN** its card is swiped to the left beyond a third
- **THEN** « Plus épinglé. » is shown with « Annuler »

#### Scenario: « Annuler » pressed at once brings the card back
- **GIVEN** the default setting, and an item to read
- **WHEN** its card is swiped to the right beyond a third, and « Annuler » is pressed before the block is read again from the copy
- **THEN** the card is shown in front, not moved aside, and the item is to read

### Requirement: A card swipes at any text size and with reduced motion
A card SHALL swipe at every text size, its title whole at the accessibility sizes, and under « Réduire les animations » SHALL fade where it is when it leaves, and be back at its place at once otherwise, without sliding nor springing (RG-137).

#### Scenario: A card swipes at an accessibility size
- **GIVEN** the default setting, an accessibility text size, and an item to read with a long title
- **WHEN** its card is swiped to the left beyond a third
- **THEN** its title was shown without a limit of lines, « Épingler » was shown on it, and the item is pinned

#### Scenario: A card read under reduced motion leaves without sliding
- **GIVEN** « Réduire les animations » on, the default setting, and an item to read
- **WHEN** its card is swiped to the right beyond a third
- **THEN** the card faded where it was let go, and the item is read

### Requirement: Two buttons under a card do what its swipes do
Under the pile, once whatever the number of cards, a button SHALL do to the card in front the action of each side of the setting: the first, on the leading side, what the swipe to the right does; the second what the swipe to the left does, with the same write, the same message and the same « Annuler ». Each SHALL show the word its swipe shows and its icon, for the item as the copy holds it, but a pinned item, whose button SHALL show the filled pin in the accent colour; each SHALL be 44 points high at least, and never be cut: when both do not fit side by side, the second SHALL pass under the first. A side whose action is `none` SHALL have no button. A button MUST NOT open the item (RG-102, RG-137).

#### Scenario: The first button does what the swipe to the right does
- **GIVEN** the default setting, six analysed items to read, and a server that does not answer
- **WHEN** « Lu », the first button under the card of the newest, is pressed
- **THEN** the item is read, its card left the pile by the right, the second is in front with the buttons under it, the sixth item came up in the pile, « Lu. » is shown with « Annuler », one write making it read is in the queue, and its fiche was not opened

#### Scenario: The second button does what the swipe to the left does
- **GIVEN** the default setting, and an item to read not pinned
- **WHEN** « Épingler », the second button under its card, is pressed, then a second later « Ne plus épingler », which took its place
- **THEN** the item was pinned, its card still in front with its pin and the second button showing the filled pin in the accent colour, then is not pinned, and « Épinglé. », then « Plus épinglé. » were shown with « Annuler »

#### Scenario: A side set to none has no button
- **GIVEN** the setting `{"right":"none","left":"pin"}`, then `{"right":"none","left":"none"}`
- **WHEN** a card is shown under each
- **THEN** « Épingler » is alone under it, then nothing is

#### Scenario: The buttons follow the setting chosen on the other iPhone
- **GIVEN** a copy whose setting of « À lire » is `{"right":"pin","left":"correct"}`, as the other iPhone chose it
- **WHEN** a card is shown
- **THEN** the buttons under it are « Épingler », then « Corriger »

#### Scenario: The same action may be on both sides
- **GIVEN** the setting `{"right":"read","left":"read"}`, and six items to read
- **WHEN** the setting becomes « Épingler » and « Lu », then « Épingler » twice, then « Épingler » and « Aucune », then « Aucune » twice
- **THEN** each time the buttons under the pile are those of that setting and no other, and each does what it says

#### Scenario: « Annuler » brings back a card read by its button
- **GIVEN** the default setting, two items to read, and a server that does not answer
- **WHEN** « Lu » is pressed under the first card, then « Annuler »
- **THEN** the card is back in front with the two buttons, the item is to read, and « Lu » under it can be pressed again

#### Scenario: The buttons are whole at an accessibility size
- **GIVEN** the default setting, a pinned item to read, and an accessibility text size
- **WHEN** its card is shown
- **THEN** « Lu » and « Ne plus épingler » have no limit of lines, may pass one under the other, and are 44 points high at least

#### Scenario: The buttons are there once
- **GIVEN** the default setting, and five items to read
- **WHEN** Aujourd'hui is shown
- **THEN** one « Lu » and one « Épingler » are in « À lire », under the card in front

## REMOVED Requirements

### Requirement: VoiceOver reaches every action of a card without a swipe
**Reason**: one card of « À lire » is read, the one in front, and there is always one to take the place of the one that leaves, until the block goes.

**Migration**: « VoiceOver reads the card in front and reaches its actions ».
