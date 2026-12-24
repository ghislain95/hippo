# Delta for item-gestures

## REMOVED Requirements

### Requirement: A swipe beyond a third of a card does the action of its side
**Reason**: a sideways drag now slides the row of cards; the two actions chosen become two buttons (RG-137).
**Migration**: replaced by « The two buttons of a card do the actions chosen ».

### Requirement: Each action of a card does what its name says
**Reason**: a sideways drag now slides the row of cards; the two actions chosen become two buttons (RG-137).
**Migration**: replaced by « Each button of a card does what its name says ».

### Requirement: The action is the one the card shows at the release
**Reason**: a sideways drag now slides the row of cards; the two actions chosen become two buttons (RG-137).
**Migration**: replaced by « The action is the one the button shows when it is pressed ».

### Requirement: A card swipes at any text size and with reduced motion
**Reason**: a sideways drag now slides the row of cards; the two actions chosen become two buttons (RG-137).
**Migration**: replaced by « The buttons of a card stay whole at any text size ».

### Requirement: Swipes are offered on the cards of « À lire » only
**Reason**: a sideways drag now slides the row of cards; the two actions chosen become two buttons (RG-137).
**Migration**: replaced by « The buttons and the menu are on the cards of « À lire » only ».

### Requirement: A private item is dealt with like the others
**Reason**: a sideways drag now slides the row of cards; the two actions chosen become two buttons (RG-137).
**Migration**: replaced by « A private item is dealt with by the buttons like the others ».

## ADDED Requirements

### Requirement: The two buttons of a card do the actions chosen
A card of the block SHALL show two buttons at its foot, the first for the side `right` of the setting, the second for `left`, each with the icon and the name of its action, 44 points high at least. Pressing one SHALL do that action, and not open the item. A side whose action is `none` SHALL show no button. The action SHALL be the one the copy holds for that side, the defaults while it holds none; the setting of the edition SHALL never be used. A sideways drag SHALL only slide the row (RG-137).

#### Scenario: The first button marks the item read
- **GIVEN** the default setting, and six analysed items to read
- **WHEN** « Lu » is pressed on the card of the newest
- **THEN** the item is read, its card left the block, the sixth item came up in it, one write making it read is in the queue, and its fiche was not opened

#### Scenario: The second button pins the item
- **GIVEN** the default setting, and an item to read not pinned
- **WHEN** « Épingler » is pressed on its card
- **THEN** the item is pinned, and its card is still at its place, with its pin

#### Scenario: A side set to none shows no button
- **GIVEN** the setting `{"right":"read","left":"none"}`, then `{"right":"none","left":"none"}`
- **WHEN** a card is shown under each
- **THEN** it has the button « Lu » alone, then no button

#### Scenario: The actions chosen on the other iPhone are used
- **GIVEN** a copy whose setting of « À lire » is `{"right":"pin","left":"read"}`, as the other iPhone chose it
- **WHEN** the first button of a card is pressed
- **THEN** it said « Épingler », and the item is pinned

#### Scenario: A drag on a card does no action
- **GIVEN** the default setting, and two items to read
- **WHEN** the first card is dragged to the left over its whole width
- **THEN** both items are still to read, neither is pinned, and nothing was queued

### Requirement: Each button of a card does what its name says
« Lu » SHALL force the reading status of an item to read, and « Non lu » of a read item to read; « Épingler » SHALL pin an item not pinned and « Ne plus épingler » unpin a pinned one; « Annoter » SHALL open the annotations sheet of the item and « Corriger » its correction sheet, without a message, the card staying at its place. An item marked read SHALL leave the block; a pinned one SHALL keep its place (RG-60, RG-75, RG-77, RG-78, RG-100, RG-137).

#### Scenario: The button of a pinned item unpins it
- **GIVEN** the default setting, and a pinned item to read
- **WHEN** the second button of its card is pressed
- **THEN** it said « Ne plus épingler », and the item is not pinned

#### Scenario: A button opens the annotations sheet
- **GIVEN** the setting `{"right":"annotate","left":"pin"}`, and an item to read
- **WHEN** « Annoter » is pressed on its card
- **THEN** the annotations sheet of that item is open, no message is shown, and nothing was queued

#### Scenario: A button opens the correction sheet
- **GIVEN** the setting `{"right":"read","left":"correct"}`, and an item to read
- **WHEN** « Corriger » is pressed on its card
- **THEN** the correction sheet of that item is open, and nothing was queued

#### Scenario: Read and pin work without network
- **GIVEN** the default setting, two items to read, and a server that does not answer
- **WHEN** « Lu » is pressed on the first card, and « Épingler » on the second
- **THEN** the first left the block, the second shows its pin, and both writes wait in the queue

### Requirement: The action is the one the button shows when it is pressed
A button SHALL do the action it shows when it is pressed, for the item as the copy holds it then (RG-102, RG-137).

#### Scenario: An item pinned on the other iPhone is unpinned
- **GIVEN** the default setting, and an item to read not pinned
- **WHEN** a sync brings the item pinned, then the second button of its card is pressed
- **THEN** it said « Ne plus épingler », and the item is not pinned

#### Scenario: A card read elsewhere leaves with its buttons
- **GIVEN** the default setting, and two items to read
- **WHEN** a sync brings the first one read
- **THEN** its card left the block, the second is first, and nothing was queued

### Requirement: The buttons of a card stay whole at any text size
The names of the buttons SHALL never be cut; when both do not fit side by side, the second SHALL pass under the first. A card that leaves the block SHALL do so at once with reduced motion (RG-137).

#### Scenario: The buttons are whole at an accessibility size
- **GIVEN** the setting `{"right":"read","left":"pin"}`, a pinned item to read, and an accessibility text size
- **WHEN** its card is shown
- **THEN** « Lu » and « Ne plus épingler » have no limit of lines, and each is 44 points high at least

#### Scenario: A card read under reduced motion leaves at once
- **GIVEN** « Réduire les animations » on, the default setting, and two items to read
- **WHEN** « Lu » is pressed on the first card
- **THEN** it left the block without an animation, and the item is read

### Requirement: The buttons and the menu are on the cards of « À lire » only
The buttons, the long-press menu and the VoiceOver actions of this capability SHALL be offered on the cards of the block, and neither on « Reprendre la lecture » nor on the item that comes back up (RG-101, RG-137, RG-151).

#### Scenario: Reprendre la lecture has no button of its own
- **GIVEN** an item in progress shown in « Reprendre la lecture », and an item forgotten
- **WHEN** both cards are read by their role
- **THEN** each is one button that opens its item, without any other action

### Requirement: A private item is dealt with by the buttons like the others
A private item of the block SHALL be read, pinned, annotated and corrected by a button like any other; nothing but its item write SHALL be sent for it (RG-11, RG-12, RG-102).

#### Scenario: A private item marked read by its button sends only its reading write
- **GIVEN** the default setting, a private item to read that kept its fiche, and a server that answers
- **WHEN** « Lu » is pressed on its card, and the queue is replayed
- **THEN** the server received one reading write for that item, making it read, and no other request naming it

## MODIFIED Requirements

### Requirement: Read and pin say what they did, with « Annuler »
After « Lu » or « Épingler » or their opposite, a message SHALL say what was done, above the tab bar, with « Annuler », for 5 seconds, or 10 while VoiceOver runs, and SHALL be announced: « Lu. », « Non lu. », « Épinglé. », « Plus épinglé. ». « Annuler » SHALL bring the item back to what it was: an item marked read from the block SHALL come back to it, at its place, to read, without reading position nor reading date (RG-75, RG-77, RG-102, RG-137).

#### Scenario: A read is undone
- **GIVEN** the default setting, an item to read, and a server that answers
- **WHEN** the first button of its card is pressed, then « Annuler » is pressed within 5 seconds, then the queue is replayed
- **THEN** « Lu. » was shown, the card is back at its place, and the server answers the item `to_read`, with `read_progress` 0, `read_at` and `read_progress_at` null, as before

#### Scenario: A read undone without network sends nothing that reads it
- **GIVEN** the default setting, an item to read, and a server that does not answer
- **WHEN** the first button of its card is pressed, then « Annuler », then the server answers and the queue is replayed
- **THEN** the card is back at its place, and the server received no write making the item read

#### Scenario: A pin is undone
- **GIVEN** the default setting, and an item to read not pinned
- **WHEN** the second button of its card is pressed, then « Annuler »
- **THEN** « Épinglé. » was shown, and the item is not pinned

#### Scenario: An unpin says it
- **GIVEN** the default setting, and a pinned item to read
- **WHEN** the second button of its card is pressed
- **THEN** « Plus épinglé. » is shown with « Annuler »

#### Scenario: « Annuler » pressed at once brings the card back
- **GIVEN** the default setting, and an item to read
- **WHEN** the first button of its card is pressed, and « Annuler » before the block is read again from the copy
- **THEN** the card is shown at its place, whole, and the item is to read

### Requirement: A long press on a card gives every action
A long press on a card SHALL open the native menu with « Ouvrir », then, in the order of the fiche's menu, « Épingler » or « Ne plus épingler », « Annoter », « Marquer comme lu » or « Marquer comme non lu », and « Corriger… », whatever the setting and with or without network; each SHALL do what its button does, and say it the same way. Neither deleting, reanalysing nor retrying SHALL be offered (RG-79, RG-137).

#### Scenario: The menu marks an item read when no side does
- **GIVEN** the setting `{"right":"none","left":"none"}`, and an item to read
- **WHEN** « Marquer comme lu » is chosen in the menu of its card
- **THEN** the item is read, its card left the block, and « Lu. » is shown with « Annuler »

#### Scenario: The menu of a card names the current state
- **GIVEN** a pinned item to read, and a server that does not answer
- **WHEN** the menu of its card is opened
- **THEN** it holds « Ouvrir », « Ne plus épingler », « Annoter », « Marquer comme lu » and « Corriger… », none disabled, and nothing else

#### Scenario: « Ouvrir » opens the fiche
- **GIVEN** an item to read with a fiche
- **WHEN** « Ouvrir » is chosen in the menu of its card
- **THEN** its fiche is shown in the tab Aujourd'hui
