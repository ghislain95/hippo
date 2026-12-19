# Spec Delta

Terms used below: **the block** is « À lire » of Aujourd'hui (`today`); **a card** is one item of it; **the copy** is the app's local copy (`offline-cache`); **the queue** holds the item writes of RG-102 (`offline-writes`); **beyond a third** means released after a horizontal move of more than a third of the card's width. The API scenarios run on a real temporary SQLite database; the app scenarios in jest on a real SQLite copy, with a fake server that records what it receives.

## ADDED Requirements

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
A card of the block swiped to the right or to the left SHALL show, under it, the colour, the icon and the name of the action of that side; released beyond a third of its width it SHALL do that action, and released before, nothing. A side whose action is `none` SHALL not move. The action SHALL be the one the copy holds for that side, the defaults while it holds none; the setting of the edition SHALL never be used (RG-137).

#### Scenario: A swipe to the right marks the item read
- **GIVEN** the default setting, and six analysed items to read
- **WHEN** the card of the newest is swiped to the right beyond a third and released
- **THEN** « Lu » was shown under it in the accent colour, the item is read, its card left the block, the sixth item came up in it, and one write making it read is in the queue

#### Scenario: A swipe to the left pins the item
- **GIVEN** the default setting, and an item to read not pinned
- **WHEN** its card is swiped to the left beyond a third and released
- **THEN** « Épingler » was shown under it in the warning colour, the item is pinned, and its card is still at its place, with its pin

#### Scenario: A short swipe on a card does nothing
- **GIVEN** the default setting, and an item to read
- **WHEN** its card is swiped to the right over a quarter of its width and released
- **THEN** the card comes back, the item is still to read, and nothing was queued

#### Scenario: A side of « À lire » set to none does not move
- **GIVEN** the setting `{"right":"read","left":"none"}`
- **WHEN** a card is swiped to the left
- **THEN** the card does not move, and nothing was queued

#### Scenario: The setting of « À lire » chosen on the other iPhone is used
- **GIVEN** a copy whose setting of « À lire » is `{"right":"pin","left":"read"}`, as the other iPhone chose it
- **WHEN** a card is swiped to the right beyond a third
- **THEN** « Épingler » was shown, and the item is pinned

### Requirement: Each action of a card does what its name says
« Lu » SHALL force the reading status of an item to read, and « Non lu » of a read item to read; « Épingler » SHALL pin an item not pinned and « Ne plus épingler » unpin a pinned one; « Annoter » SHALL open the annotations sheet of the item and « Corriger » its correction sheet, without a message, the card staying at its place. An item marked read SHALL leave the block; a pinned one SHALL keep its place (RG-60, RG-75, RG-77, RG-78, RG-100, RG-137).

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
- **THEN** « Corriger » was shown in grey, the correction sheet of that item is open, and nothing was queued

#### Scenario: Read and pin work without network
- **GIVEN** the default setting, two items to read, and a server that does not answer
- **WHEN** the first card is swiped to the right and the second to the left, beyond a third
- **THEN** the first left the block, the second shows its pin, and both writes wait in the queue

### Requirement: Read and pin say what they did, with « Annuler »
After « Lu » or « Épingler » or their opposite, a message SHALL say what was done, above the tab bar, with « Annuler », for 5 seconds, or 10 while VoiceOver runs, and SHALL be announced: « Lu. », « Non lu. », « Épinglé. », « Plus épinglé. ». « Annuler » SHALL bring the item back to what it was: an item marked read from the block SHALL come back to it, at its place, to read, without reading position nor reading date (RG-75, RG-77, RG-102, RG-137).

#### Scenario: A read is undone
- **GIVEN** the default setting, an item to read, and a server that answers
- **WHEN** its card is swiped to the right beyond a third, then « Annuler » is pressed within 5 seconds, then the queue is replayed
- **THEN** « Lu. » was shown, the card is back at its place, and the server answers the item `to_read`, with `read_progress` 0, `read_at` and `read_progress_at` null, as before the swipe

#### Scenario: A read undone without network sends nothing that reads it
- **GIVEN** the default setting, an item to read, and a server that does not answer
- **WHEN** its card is swiped to the right beyond a third, then « Annuler » is pressed, then the server answers and the queue is replayed
- **THEN** the card is back at its place, and the server received no write making the item read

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
- **THEN** the card is shown at its place, not moved aside, and the item is to read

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

### Requirement: VoiceOver reaches every action of a card without a swipe
Each card SHALL be one button that opens the item, whose custom actions are those of its menu but « Ouvrir », in the same order and with the same names. Once a card leaves the block by an action, VoiceOver's focus SHALL go to the card that took its place, or to the title « À lire » when none did and cards remain; when the block itself goes, its last card gone (RG-100), the app SHALL not move the focus, and iOS places it (RG-137).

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

### Requirement: A card swipes at any text size and with reduced motion
A card SHALL swipe at every text size, its title whole at the accessibility sizes, and under « Réduire les animations » SHALL go straight to its final place, without sliding nor springing (RG-137).

#### Scenario: A card swipes at an accessibility size
- **GIVEN** the default setting, an accessibility text size, and an item to read with a long title
- **WHEN** its card is swiped to the left beyond a third
- **THEN** its title was shown without a limit of lines, « Épingler » was shown under it, and the item is pinned

#### Scenario: A card read under reduced motion leaves without sliding
- **GIVEN** « Réduire les animations » on, the default setting, and an item to read
- **WHEN** its card is swiped to the right beyond a third
- **THEN** the card was moved out at once, without an animation, and the item is read

### Requirement: Swipes are offered on the cards of « À lire » only
Swipes, the long-press menu and the VoiceOver actions of this capability SHALL be offered on the cards of the block, and not on « Reprendre la lecture » (RG-101, RG-137).

#### Scenario: Reprendre la lecture has no swipe
- **GIVEN** an item in progress shown in « Reprendre la lecture »
- **WHEN** its card is swiped to the right
- **THEN** it does not move, and nothing was queued

### Requirement: A private item is dealt with like the others
A private item of the block SHALL be read, pinned, annotated and corrected by a swipe like any other; nothing but its item write SHALL be sent for it (RG-11, RG-12, RG-102).

#### Scenario: A private item swiped read sends only its reading write
- **GIVEN** the default setting, a private item to read that kept its fiche, and a server that answers
- **WHEN** its card is swiped to the right beyond a third, and the queue is replayed
- **THEN** the server received one reading write for that item, making it read, and no other request naming it
