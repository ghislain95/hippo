# item-gestures Specification

## Purpose
The swipes, the two buttons that do the same, the long-press menu and the VoiceOver actions on the card in front of the pile of « À lire » of Aujourd'hui, those that take a fiche out of « Reprendre la lecture » (RG-101), what each action does and how it is undone, and the user's choice of the action of each side, kept on the server for all his iPhones, apart from the setting of the edition (RG-137).

## Requirements

### Requirement: The swipe setting of « À lire » is read from the server
`GET /api/item-gestures` SHALL answer `200` with the action of each side, `right` and `left`, each one of `read`, `pin`, `annotate`, `correct` or `none`; a user who never changed it SHALL get `right` `read` and `left` `pin`. The answer SHALL forbid any cache to store it (RG-90, RG-137).

#### Scenario: A user who never chose gets the defaults of « À lire »
- **GIVEN** a new user
- **WHEN** the user reads the swipe setting of « À lire »
- **THEN** the answer is `200` with `{"right":"read","left":"pin"}` and `Cache-Control: no-store`

### Requirement: The swipe setting of « À lire » is changed whole
`PUT /api/item-gestures` SHALL take both sides and answer `200` with the setting stored; the same action MAY be on both sides. A body without one side, with a side `null`, with an action that is not one of the five, or with an undeclared member SHALL be refused `400` with type `about:blank`, and the setting left as it was (RG-137).

#### Scenario: A setting of « À lire » is changed then read again
- **GIVEN** a user with the defaults
- **WHEN** the user sends `{"right":"annotate","left":"annotate"}`, then reads the setting
- **THEN** both answers are `{"right":"annotate","left":"annotate"}`

#### Scenario: A setting of « À lire » that breaks the contract is refused
- **GIVEN** a user whose setting of « À lire » is `{"right":"correct","left":"none"}`
- **WHEN** the user sends `{"right":"read"}`, `{"right":"keep","left":"none"}`, `{"right":null,"left":"pin"}`, then `{"right":"read","left":"pin","up":"none"}`
- **THEN** the four answers are `400` with type `about:blank`, and the setting is still `{"right":"correct","left":"none"}`

### Requirement: The swipe setting of « À lire » is apart from the setting of the edition
The swipe setting of « À lire » and the swipe setting of the editions (`edition-gestures`) SHALL be read and changed independently: changing one SHALL leave the other as it was (RG-134, RG-137).

#### Scenario: Changing one setting leaves the other
- **GIVEN** a user with both defaults
- **WHEN** the user sends `{"right":"pin","left":"none"}` to `/api/item-gestures`, then `{"right":"keep","left":"follow"}` to `/api/news/gestures`, then reads both
- **THEN** « À lire » answers `{"right":"pin","left":"none"}` and the edition `{"right":"keep","left":"follow"}`

### Requirement: The swipe setting of « À lire » of another user is out of reach
The swipe setting of « À lire » SHALL be read and changed for the authenticated user only (RG-90).

#### Scenario: Two users have their own setting of « À lire »
- **GIVEN** two users, the second with `{"right":"correct","left":"annotate"}`
- **WHEN** the first sends `{"right":"none","left":"none"}`, then each reads the setting of « À lire »
- **THEN** the first reads `{"right":"none","left":"none"}`, and the second still `{"right":"correct","left":"annotate"}`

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

### Requirement: The action is the one the card shows at the release
A card SHALL do, at its release, the action its side shows at that moment, for the item as the copy holds it then; a card that leaves the block during its swipe SHALL do nothing and give the scroll back (RG-102, RG-137).

#### Scenario: An item pinned on the other iPhone during the swipe is unpinned
- **GIVEN** the default setting, and an item to read not pinned, whose card is being swiped to the left beyond a third
- **WHEN** a sync brings the item pinned before the release, then the card is released
- **THEN** « Ne plus épingler » was shown at the release, and the item is not pinned

#### Scenario: A card read elsewhere during its swipe does nothing
- **GIVEN** the default setting, and an item to read whose card is being swiped to the right
- **WHEN** a sync brings the item read before the release
- **THEN** the card left the block, nothing was queued, and Aujourd'hui scrolls again

### Requirement: A long press on a card gives every action
A long press on a card SHALL open the native menu with « Ouvrir », then, in the order of the fiche's menu, « Épingler » or « Ne plus épingler », « Annoter », « Marquer comme lu » or « Marquer comme non lu », and « Corriger… », whatever the setting and with or without network; each SHALL do what its swipe does, and say it the same way. Neither deleting, reanalysing nor retrying SHALL be offered (RG-79, RG-137).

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
