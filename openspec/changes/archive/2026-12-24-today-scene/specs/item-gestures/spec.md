# Delta for item-gestures

## ADDED Requirements

### Requirement: Two buttons under a card do what its swipes do
Under each card of the block, large or not, a button SHALL do the action of each side of the setting: the first, on the leading side, what the swipe to the right does; the second what the swipe to the left does, with the same write, the same message and the same « Annuler ». Each SHALL show the word its swipe shows and its icon, for the item as the copy holds it, but a pinned item, whose button SHALL show the filled pin in the accent colour; each SHALL be 44 points high at least, and never be cut: when both do not fit side by side, the second SHALL pass under the first. A side whose action is `none` SHALL have no button. A button MUST NOT open the item (RG-102, RG-137).

#### Scenario: The first button does what the swipe to the right does
- **GIVEN** the default setting, six analysed items to read, and a server that does not answer
- **WHEN** « Lu », the first button under the card of the newest, is pressed
- **THEN** the item is read, its card and its buttons left the block, the sixth item came up in it, « Lu. » is shown with « Annuler », one write making it read is in the queue, and its fiche was not opened

#### Scenario: The second button does what the swipe to the left does
- **GIVEN** the default setting, and an item to read not pinned
- **WHEN** « Épingler », the second button under its card, is pressed, then a second later « Ne plus épingler », which took its place
- **THEN** the item was pinned, its card at its place with its pin and the second button showing the filled pin in the accent colour, then is not pinned, and « Épinglé. », then « Plus épinglé. » were shown with « Annuler »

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
- **THEN** each time every card has the buttons of that setting and no other, and each does what it says

#### Scenario: « Annuler » brings back a card read by its button
- **GIVEN** the default setting, two items to read, and a server that does not answer
- **WHEN** « Lu » is pressed under the first card, then « Annuler »
- **THEN** the card is back at its place with its two buttons, the item is to read, and « Lu » under it can be pressed again

#### Scenario: The buttons are whole at an accessibility size
- **GIVEN** the default setting, a pinned item to read, and an accessibility text size
- **WHEN** its card is shown
- **THEN** « Lu » and « Ne plus épingler » have no limit of lines, may pass one under the other, and are 44 points high at least

### Requirement: A second touch on a button does nothing
For 400 ms after a button is pressed, neither the block nor the « Annuler » of its message SHALL take a touch, so that a second one neither undoes the action nor reaches the card that came under the finger; the screen SHALL still scroll. The « Annuler » of a swipe, of the menu and of VoiceOver SHALL answer at once (RG-137).

#### Scenario: « Lu » touched twice reads one item
- **GIVEN** the default setting, three items to read, and a server that does not answer
- **WHEN** « Lu » is pressed under the first card, 200 ms later « Lu » under the card that took its place, then that card itself
- **THEN** the second item is still to read, its fiche was not opened, one write is in the queue, and « Lu » pressed under it a second later reads it

#### Scenario: « Épingler » touched twice pins the item
- **GIVEN** the default setting, and an item to read not pinned
- **WHEN** « Épingler » is pressed under its card, then 200 ms later « Ne plus épingler », which took its place
- **THEN** the item is pinned, and one write is in the queue

#### Scenario: « Annuler » touched by the second of a double touch undoes nothing
- **GIVEN** the default setting, an item to read not pinned, and a server that does not answer
- **WHEN** « Épingler » is pressed under its card, then 200 ms later « Annuler », which came under the finger
- **THEN** the item is pinned, the message is still shown, one write is in the queue, and « Annuler » pressed 400 ms later unpins it

#### Scenario: « Annoter » touched twice opens one sheet
- **GIVEN** the setting `{"right":"annotate","left":"correct"}`, and an item to read
- **WHEN** « Annoter » is pressed twice within 200 ms under its card, then the sheet is closed
- **THEN** the annotations sheet of that item was open, Aujourd'hui is shown after it, and nothing was queued

## MODIFIED Requirements

### Requirement: VoiceOver reaches every action of a card without a swipe
Each card SHALL be one button that opens the item, whose custom actions are those of its menu but « Ouvrir », in the same order and with the same names. The buttons under it SHALL be hidden from VoiceOver, which would otherwise be told the same action twice. Once a card leaves the block by an action, VoiceOver's focus SHALL go to the card that took its place, or to the title « À lire » when none did and cards remain; when the block itself goes, its last card gone (RG-100), the app SHALL not move the focus, and iOS places it (RG-137).

#### Scenario: A card offers its actions to VoiceOver
- **GIVEN** an item to read not pinned
- **WHEN** its card is read by its role, and « Épingler » is activated
- **THEN** it is a button whose actions are « Épingler », « Annoter », « Marquer comme lu » and « Corriger… », and the item is pinned

#### Scenario: The focus goes to the card that took the place
- **GIVEN** three items to read
- **WHEN** « Marquer comme lu » is activated on the first card
- **THEN** VoiceOver's focus is on the card of the second item, now first

#### Scenario: The focus goes to the title when the last card leaves
- **GIVEN** two items to read
- **WHEN** « Marquer comme lu » is activated on the second card
- **THEN** VoiceOver's focus is on « À lire »

#### Scenario: The buttons under a card add nothing for VoiceOver
- **GIVEN** the default setting, and two items to read
- **WHEN** the elements of « À lire » are read in order
- **THEN** they are its title, « Tout voir (2) » and one button for each item, whose actions are « Épingler », « Annoter », « Marquer comme lu » and « Corriger… »

### Requirement: Swipes are offered on the cards of « À lire » only
Swipes, the buttons under a card, the long-press menu and the VoiceOver actions of this capability SHALL be offered on the cards of the block, and neither on « Reprendre la lecture » nor on the item that comes back up (RG-101, RG-137, RG-151).

#### Scenario: Reprendre la lecture has no swipe
- **GIVEN** an item in progress shown in « Reprendre la lecture »
- **WHEN** its card is swiped to the right
- **THEN** it does not move, and nothing was queued

#### Scenario: Neither the reading to resume nor the forgotten item has a button
- **GIVEN** an item in progress in « Reprendre la lecture », and an item in « Remonté à la surface »
- **WHEN** both are shown
- **THEN** each is one button that opens its item, with no button under it nor any other action

### Requirement: A private item is dealt with like the others
A private item of the block SHALL be read, pinned, annotated and corrected by a swipe or a button like any other; nothing but its item write SHALL be sent for it (RG-11, RG-12, RG-102).

#### Scenario: A private item swiped read sends only its reading write
- **GIVEN** the default setting, a private item to read that kept its fiche, and a server that answers
- **WHEN** its card is swiped to the right beyond a third, and the queue is replayed
- **THEN** the server received one reading write for that item, making it read, and no other request naming it

#### Scenario: A private item marked read by its button sends only its reading write
- **GIVEN** the default setting, a private item to read that kept its fiche, and a server that answers
- **WHEN** « Lu » is pressed under its card, and the queue is replayed
- **THEN** the server received one reading write for that item, making it read, and no other request naming it
