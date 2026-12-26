# Spec Delta

## REMOVED Requirements

### Requirement: Swipes are offered on the cards of « À lire » only
**Reason**: the card of « Reprendre la lecture » now swipes and has a menu: « Reprendre la lecture has no swipe » no longer holds (RG-101).
**Migration**: replaced by « Swipes are offered on « À lire » and « Reprendre la lecture » only », which keeps its other scenario; « The item that comes back up has no swipe » takes the place of that one.

## ADDED Requirements

### Requirement: Swipes are offered on « À lire » and « Reprendre la lecture » only
Swipes, the long-press menu and the VoiceOver actions of this capability SHALL be offered on the cards of « À lire » and on that of « Reprendre la lecture », the buttons under a card on those of « À lire » only; the item that comes back up SHALL have none of them (RG-101, RG-137, RG-151).

#### Scenario: Neither the reading to resume nor the forgotten item has a button
- **GIVEN** an item in progress in « Reprendre la lecture », and an item in « Remonté à la surface »
- **WHEN** both are shown
- **THEN** each is one button that opens its item, with no button under it, and the second has no other action

#### Scenario: The item that comes back up has no swipe
- **GIVEN** an item in « Remonté à la surface »
- **WHEN** its card is swiped to the right
- **THEN** it does not move, and nothing was queued

### Requirement: A swipe takes the card of « Reprendre la lecture » out
The card of « Reprendre la lecture », swiped to either side, SHALL show under it « Ne plus reprendre » with its icon and its colour; released beyond a third of its width it SHALL leave the block, its item staying read, without a place any more; released before, nothing. Both sides SHALL do the same, whatever the swipe setting of « À lire ». The fiche left in the middle before it, if any, SHALL take its place. It SHALL work without network (RG-75, RG-101, RG-102).

#### Scenario: A swipe takes a fiche out of Reprendre la lecture
- **GIVEN** one item in progress, at 45 %, and a server that answers
- **WHEN** its card is swiped to the right beyond a third and released, and the queue is replayed
- **THEN** « Ne plus reprendre » was shown under it, its fiche was not opened, « Reprendre la lecture » is absent, the server received `{"read_status":"read"}` alone, and the library lists the item under « Lu » and not under « En cours »

#### Scenario: Both sides take it out whatever the setting
- **GIVEN** the setting `{"right":"none","left":"none"}`, and an item in progress at 45 %
- **WHEN** its card is swiped to the left beyond a third
- **THEN** « Ne plus reprendre » was shown under it, and « Reprendre la lecture » is absent

#### Scenario: A short swipe keeps the fiche to resume
- **GIVEN** an item in progress at 45 %
- **WHEN** its card is swiped to the right over a quarter of its width and released
- **THEN** the card comes back, and nothing was queued

#### Scenario: The fiche left before takes the place of the one taken out
- **GIVEN** an item in progress at 45 % read today, and one at 20 % read yesterday
- **WHEN** the card of « Reprendre la lecture » is swiped beyond a third
- **THEN** it shows the second item, at rest at its place

#### Scenario: A fiche is taken out without network
- **GIVEN** an item in progress at 45 %, and a server that does not answer
- **WHEN** its card is swiped beyond a third, then the app started again
- **THEN** « Reprendre la lecture » is absent both times, and one write making the item read waits in the queue

#### Scenario: A fiche taken out does not come back when it is opened again
- **GIVEN** an item taken out of « Reprendre la lecture » at 45 %
- **WHEN** its fiche is opened again, scrolled to 60 % and left
- **THEN** « Reprendre la lecture » is absent, and « En cours » does not list it

#### Scenario: The card to resume swipes at an accessibility size
- **GIVEN** an accessibility text size, and an item in progress at 45 % with a long title
- **WHEN** its card is swiped to the left beyond a third
- **THEN** its title was whole, « Ne plus reprendre » was shown under it, and « Reprendre la lecture » is absent

#### Scenario: A private item taken out sends only its reading write
- **GIVEN** a private item in progress at 45 % that kept its fiche, and a server that answers
- **WHEN** its card is swiped beyond a third, and the queue is replayed
- **THEN** the server received one reading write for that item, making it read, and no other request naming it

### Requirement: A long press on the card of « Reprendre la lecture » gives every action
A long press on the card of « Reprendre la lecture » SHALL open the native menu with « Ouvrir », then, in the order of the fiche's menu, « Épingler » or « Ne plus épingler », « Annoter », « Marquer comme non lu », « Ne plus reprendre » and « Corriger… », with or without network. « Marquer comme non lu » SHALL take the card out and put the item back to read. Neither deleting, reanalysing nor retrying SHALL be offered (RG-75, RG-79, RG-101).

#### Scenario: The menu of the card to resume
- **GIVEN** an item in progress at 45 %, not pinned, and a server that does not answer
- **WHEN** the menu of its card is opened
- **THEN** it holds « Ouvrir », « Épingler », « Annoter », « Marquer comme non lu », « Ne plus reprendre » and « Corriger… », none disabled, and nothing else

#### Scenario: Marquer comme non lu puts the fiche to resume back in À lire
- **GIVEN** an item in progress at 45 %, with a fiche, and a server that answers
- **WHEN** « Marquer comme non lu » is chosen in the menu of its card
- **THEN** « Non lu. » is shown with « Annuler », « Reprendre la lecture » is absent, « À lire » shows the item, and the server received `{"read_status":"to_read"}`

#### Scenario: Pinning the fiche to resume leaves its card at its place
- **GIVEN** an item in progress at 45 %, not pinned
- **WHEN** « Épingler » is chosen in the menu of its card
- **THEN** « Épinglé. » is shown with « Annuler », and the card is at its place, with its pin

#### Scenario: Ouvrir opens the fiche to resume
- **GIVEN** an item in progress at 45 %
- **WHEN** « Ouvrir » is chosen in the menu of its card
- **THEN** its fiche is shown in the tab Aujourd'hui, with « Reprendre à 45 % »

### Requirement: VoiceOver takes a fiche out of « Reprendre la lecture » without a swipe
The card of « Reprendre la lecture » SHALL be one button that opens the item, its label ending with « laissé à N % », whose custom actions are those of its menu but « Ouvrir », in the same order and with the same names. Once an action took it out, VoiceOver's focus SHALL go to the card that took its place; when none did, the app SHALL not move the focus, and iOS places it (RG-101, RG-137).

#### Scenario: The card to resume offers its actions to VoiceOver
- **GIVEN** an item in progress at 45 %, not pinned
- **WHEN** its card is read by its role, and « Ne plus reprendre » is activated
- **THEN** it was a button whose label ends with « laissé à 45 % » and whose actions are « Épingler », « Annoter », « Marquer comme non lu », « Ne plus reprendre » and « Corriger… », and « Reprendre la lecture » is absent

#### Scenario: The focus goes to the next card to resume
- **GIVEN** two items in progress, at 45 % and at 20 %
- **WHEN** « Ne plus reprendre » is activated on the card of « Reprendre la lecture »
- **THEN** VoiceOver's focus is on the card of the second item

#### Scenario: Nothing left to resume leaves the focus to iOS
- **GIVEN** one item in progress, and items to read
- **WHEN** « Ne plus reprendre » is activated on its card
- **THEN** « Reprendre la lecture » is absent, and the app moved the focus nowhere

### Requirement: « Annuler » gives back the place of the fiche to resume
« Ne plus reprendre » on that card SHALL be said by « Plus à reprendre. », like the messages of « À lire »: same place, same time, announced, with « Annuler ». « Annuler », there and after its « Marquer comme non lu », SHALL give the item back the place it had: in « Reprendre la lecture », at the same percentage, its fiche offering to resume there. So SHALL it after a second gesture made while the card was still drawn. A place SHALL be given back to the analysis it was measured on only: analysed again meanwhile, the item stays read, without a place (RG-62, RG-75, RG-101, RG-102).

#### Scenario: Annuler gives the place back
- **GIVEN** an item in progress at 45 %, and a server that answers
- **WHEN** its card is swiped beyond a third, the queue replayed, « Annuler » pressed within 5 seconds, and the queue replayed again
- **THEN** « Plus à reprendre. » was shown, the card is back at rest with 45 %, and the server answers the item `in_progress`, with `read_progress` 0.45 and `read_at` null

#### Scenario: Annuler after Marquer comme non lu gives the place back
- **GIVEN** an item in progress at 45 %, and a server that answers
- **WHEN** « Marquer comme non lu » is chosen in the menu of its card, « Annuler » pressed, and the queue replayed
- **THEN** the card is back with 45 %, « À lire » does not show the item, and the server answers it `in_progress`, with `read_progress` 0.45

#### Scenario: Annuler without network gives the place back
- **GIVEN** an item in progress at 45 %, and a server that does not answer
- **WHEN** its card is swiped beyond a third, « Annuler » pressed, then the server answers and the queue is replayed
- **THEN** the card was back with 45 % before the server answered, and the server received `{"read_status":"to_read"}`, then `{"read_progress":0.45}`, and nothing making the item read

#### Scenario: A replay cut in the middle of Annuler loses no place
- **GIVEN** the « Annuler » of an item taken out at 45 %, whose first write the server accepts before it stops answering
- **WHEN** Aujourd'hui is shown, then the server answers again and the queue is replayed
- **THEN** « Reprendre la lecture » showed the item at 45 % all along, « À lire » never did, and the server then answers it `in_progress`, with `read_progress` 0.45

#### Scenario: Annuler does not give an old place to a new fiche
- **GIVEN** an item taken out at 45 %, « Annuler » still shown
- **WHEN** a sync brings another analysis of the item, then « Annuler » is pressed and the queue replayed
- **THEN** the item is read, neither in « Reprendre la lecture » nor in « À lire », and the server received no position for it

#### Scenario: Annuler still gives the place back after a second gesture
- **GIVEN** an item in progress at 45 %, « Ne plus reprendre » activated on its card, still drawn
- **WHEN** « Ne plus reprendre » is activated on it again, then « Annuler » is pressed
- **THEN** the card is back with 45 %
