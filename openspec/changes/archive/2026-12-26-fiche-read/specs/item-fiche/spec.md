# Spec Delta

## ADDED Requirements

### Requirement: A fiche opened is read, and its place is kept
An item whose fiche was opened SHALL be shown read wherever the app says where an item stands, at once and however the fiche is left, with or without network: neither a delay nor a share of the scroll is asked. While its end was not reached, the place it was left at SHALL be kept, once it rounds to 1 % or more. An item « in progress », in every spec, is one opened whose end was not reached: a read item for the user, never one apart (RG-62, RG-75, RG-76, RG-101, RG-102).

#### Scenario: A fiche opened and left at once is read
- **GIVEN** an item to read with a fiche longer than the screen
- **WHEN** its fiche is opened, and the back button pressed without a scroll
- **THEN** its row in the library has a check, a muted title and the label « lu », without a percentage; « À lire » does not list it, « Lu » does, and neither « En cours » nor « Reprendre la lecture » has it

#### Scenario: A fiche is read even when the app is closed on it
- **GIVEN** an item to read with a fiche, opened, and a server that does not answer
- **WHEN** the app is closed on it without going back, then started again
- **THEN** the item is read, and « À lire » does not show it

#### Scenario: A fiche left in the middle is read and keeps its place
- **GIVEN** an item to read with a fiche
- **WHEN** its fiche is opened, scrolled to 45 % and left, then opened again
- **THEN** « Reprendre la lecture » showed it at 45 %, its row in the library was read « lu, laissé à 45 % », and its fiche offers « Reprendre à 45 % »

#### Scenario: The fiches opened before the update are read with their place
- **GIVEN** a copy filled by the app before this change, with an item in progress at 45 % and one at 0 %
- **WHEN** the app is started, and « Lu » then « En cours » are opened in the library
- **THEN** « Lu » lists both, « En cours » the first only, and no reading write was queued

#### Scenario: A fiche finished then opened again has no place to go back to
- **GIVEN** an item read to its end
- **WHEN** its fiche is opened again, scrolled back to 30 % and left
- **THEN** its row is read « lu » without a percentage, and neither « En cours » nor « Reprendre la lecture » has it

#### Scenario: Another analysis takes the place away, not the reading
- **GIVEN** an item in progress at 45 %, in « Reprendre la lecture »
- **WHEN** a sync brings another analysis of it, `in_progress` with `read_progress` 0
- **THEN** « Reprendre la lecture » is absent, its row is read « lu » without a percentage, and « À lire » does not show it

## MODIFIED Requirements

### Requirement: Opening a fiche to read starts its reading
Opening an item « À lire » that has a fiche SHALL record the position 0, so that it is read from then on, unless the queue of writes already says that it is read, or how far this same analysis was read; opening an item already read, its place kept or not, SHALL record nothing at opening; opening an item without fiche SHALL never record a position (RG-75, RG-76).

#### Scenario: Opening a fiche to read puts it in progress
- **GIVEN** an item to read with a fiche
- **WHEN** its fiche is opened
- **THEN** the server received `PUT /api/items/{id}/progress` with `{"read_progress":0}`, and its row in the library is read « lu »

#### Scenario: Opening a fiche in progress or read records nothing
- **GIVEN** an item in progress at 40 % and a read item, both with a fiche
- **WHEN** each is opened and left without scrolling
- **THEN** no progress request was sent for them

#### Scenario: Opening an item without fiche records nothing
- **GIVEN** an item to read without fiche
- **WHEN** it is opened and left
- **THEN** no progress request was sent and it is still to read

#### Scenario: Opened again before the copy has its last position, the fiche keeps it
- **GIVEN** an item to read, its fiche scrolled to 50 % and left, the copy busy
- **WHEN** its fiche is opened again, still shown « À lire »
- **THEN** the queue still holds the position 50 %, and no position 0

#### Scenario: A fiche opened again does not take back what the queue says of its reading
- **GIVEN** a queue that holds a position of 60 % for one item, and « Lu » for another
- **WHEN** both fiches are opened to read
- **THEN** the queue still says 60 % and « Lu »

#### Scenario: A position on a fiche replaced since does not count for the new one
- **GIVEN** a queue that holds a position of 60 % recorded on an earlier analysis of an item
- **WHEN** its new fiche is opened to read
- **THEN** the position 0 is recorded on the new analysis

### Requirement: The position is recorded while reading and when leaving
While a fiche is shown, its position SHALL be recorded every 5 seconds when it changed by 1 % or more since the last one recorded, at once when it reaches 95 %, at once too when it first rounds to 1 % in a fiche whose end was not reached, and when the fiche is left. A place kept SHALL go when its fiche is left at its very top, under 1 %, or goes to the background there, not while it is still read. A fiche whose end does not show without scrolling, pulled down at its top and never scrolled below it since its opening, MUST NOT be read for it: nothing SHALL be recorded, and its place SHALL be kept. The screens SHALL show the last place once the fiche is left, with or without network. Leaving a fiche whose end does not show without scrolling, and that was not scrolled since its last position was recorded, SHALL record nothing. An item read stays read when its position goes back (RG-75, RG-76).

#### Scenario: The position is recorded every five seconds while it changes
- **GIVEN** an item in progress at 10 % with a fiche, opened
- **WHEN** it is scrolled to 40 %, 5 seconds pass, then 5 more seconds pass without scrolling
- **THEN** the server received one progress request with `{"read_progress":0.4}` and no other

#### Scenario: Leaving the fiche records its position
- **GIVEN** an item in progress with a fiche, opened and scrolled to 62 %
- **WHEN** the back button is pressed before 5 seconds
- **THEN** the server received `{"read_progress":0.62}`, and its row in the library shows « 62 % » beside its check

#### Scenario: Reaching 95 % reads the fiche at once
- **GIVEN** an item in progress with a fiche, opened
- **WHEN** it is scrolled to 96 %
- **THEN** the server received `{"read_progress":0.96}` before 5 seconds passed, and « Lu ✓ » is visible below the template

#### Scenario: A fiche whose end shows without scrolling is read when left
- **GIVEN** an item to read whose template ends within the visible area
- **WHEN** its fiche is opened, then left
- **THEN** the server received `{"read_progress":0}` then `{"read_progress":1}`, and the item is read

#### Scenario: A read item stays read when scrolled back
- **GIVEN** a read item with a fiche, opened at its end
- **WHEN** it is scrolled back to 30 % and left
- **THEN** the server received `{"read_progress":0.3}` and its card still reads « Lu »

#### Scenario: The first lines scrolled keep the place at once
- **GIVEN** an item to read with a fiche, just opened
- **WHEN** it is scrolled to 3 %
- **THEN** before 5 seconds passed, the server received `{"read_progress":0}` then `{"read_progress":0.03}`, and the menu of the fiche offers « Ne plus reprendre »

#### Scenario: A fiche left back at its very top has no place any more
- **GIVEN** an item in progress at 20 % with a fiche, opened from « Reprendre la lecture »
- **WHEN** it is scrolled to 30 %, back to its top, then left
- **THEN** the last progress request the server received is `{"read_progress":0}`, and « Reprendre la lecture » is absent

#### Scenario: A place is kept while its fiche shows its top, until it is left
- **GIVEN** an item in progress at 45 % with a fiche, opened from « Reprendre la lecture » without network
- **WHEN** it is scrolled to 0.3 % and 10 seconds pass, then it is left
- **THEN** nothing was recorded before it was left, and « Reprendre la lecture » is absent once it is

#### Scenario: A fiche pulled down at its top keeps its place and the offer
- **GIVEN** an item in progress at 85 % with a fiche, opened from « Reprendre la lecture »
- **WHEN** it is pulled down twice without closing, 10 seconds pass, the app goes to the background, and it is left
- **THEN** « Reprendre à 85 % » was still shown, no position was recorded, and « Reprendre la lecture » still shows it

#### Scenario: A fiche pulled down, then scrolled, is read from there
- **GIVEN** an item in progress at 85 % with a fiche, opened and pulled down
- **WHEN** it is scrolled to 30 % and left
- **THEN** « Reprendre à 85 % » was gone from the first scroll below its top, and the server received `{"read_progress":0.3}`

#### Scenario: Left without network after a pause, the place shown is the last one
- **GIVEN** an item to read with a fiche, just opened without network
- **WHEN** it is scrolled little by little to 45 %, 5 seconds pass without scrolling, and it is left
- **THEN** its row in the library shows « 45 % » beside its check, and its fiche opened again offers « Reprendre à 45 % »

#### Scenario: Leaving a fiche read further on the other iPhone meanwhile changes nothing
- **GIVEN** an item with a fiche, opened, scrolled to 45 %, that position recorded
- **WHEN** a sync brings it at 80 %, and it is left without another scroll
- **THEN** no other position was recorded, and its row in the library shows « 80 % »

### Requirement: The read status can be forced from the menu
The menu SHALL offer « Marquer comme lu » for an item to read, and « Marquer comme non lu » for any other, a fiche just opened included, with or without fiche. While the place of the fiche is kept it SHALL also offer « Ne plus reprendre », right after, which makes the item read without a place. Neither is followed by a message, the fiche showing it; forcing « Non lu » while the fiche is shown SHALL stop recording its position until the fiche is opened again (RG-75, RG-76).

#### Scenario: Marquer comme lu reads the item
- **GIVEN** an item with a fiche, opened, and « Marquer comme non lu » just chosen
- **WHEN** « Marquer comme lu » is chosen
- **THEN** the last progress request the server received is `{"read_status":"read"}`, and « Lu ✓ » is visible

#### Scenario: Marquer comme non lu stops the recording until the fiche is opened again
- **GIVEN** a read item with a fiche, opened
- **WHEN** « Marquer comme non lu » is chosen, the fiche is scrolled to 50 % and left, then opened again
- **THEN** the server received `{"read_status":"to_read"}`, then no position until the second opening, which sent `{"read_progress":0}`

#### Scenario: An item without fiche changes its status only by the gesture
- **GIVEN** an item to read without fiche
- **WHEN** « Marquer comme lu » is chosen
- **THEN** the server received `{"read_status":"read"}` only, and its card reads « Lu »

#### Scenario: A fiche opened by mistake goes back to À lire
- **GIVEN** an item to read with a fiche, just opened from « À lire »
- **WHEN** « Marquer comme non lu » is chosen in its menu, and the fiche left
- **THEN** « À lire » shows the item, and the last progress request the server received is `{"read_status":"to_read"}`

#### Scenario: Ne plus reprendre is in the menu of a fiche left in the middle
- **GIVEN** an item in progress at 40 % with a fiche, and one at 0 %
- **WHEN** each is opened, and « Ne plus reprendre » chosen in the menu of the first
- **THEN** the server received `{"read_status":"read"}`, « Lu ✓ » is visible, « Ne plus reprendre » is no longer in its menu, and never was in that of the second

### Requirement: Reopening a fiche in progress offers to resume
Opening a fiche whose place is kept SHALL show « Reprendre à N % » over the bottom of the fiche, above its reading bar and the bar of the review when they are there, covering neither; it scrolls the fiche to that position. Its ✕, any scroll by the user below the top of the fiche, or a jump of the « Sommaire » SHALL remove it, and so SHALL « Ne plus reprendre », « Marquer comme non lu », and another analysis that replaces the open fiche. Its coming and its leaving MUST NOT move the content. The position resumed SHALL be the one recorded, not the rounded percentage shown: resuming alone MUST NOT mark the fiche « Lu ». What the fiche passes by on its way there MUST NOT be read: the position kept stays the one resumed until the fiche is there or, when a finger stops it on its way, until the user has scrolled a screen from where it stopped, as after a jump (RG-62, RG-75, RG-76, RG-149).

#### Scenario: Reprendre scrolls to the position
- **GIVEN** an item in progress at 40 % with a fiche
- **WHEN** its fiche is opened and « Reprendre à 40 % » is pressed
- **THEN** the fiche is scrolled to 40 % and the offer is gone

#### Scenario: The height of the offer does not move the position resumed
- **GIVEN** an item in progress at 50 % whose fiche is barely taller than the visible area
- **WHEN** its fiche is opened and « Reprendre à 50 % » is pressed
- **THEN** the fiche is at 50 % once the offer is gone

#### Scenario: Resuming near the end does not read the fiche
- **GIVEN** an item in progress at 94.6 % whose fiche is barely taller than the visible area
- **WHEN** its fiche is opened, « Reprendre à 95 % » is pressed and the fiche is left
- **THEN** no position is sent to the server and the item is still « En cours »

#### Scenario: Leaving while the fiche goes back keeps the position
- **GIVEN** an item in progress at 40 % whose « Reprendre à 40 % » was just pressed
- **WHEN** the fiche is left while it scrolls by 5 %
- **THEN** no position is sent, and the item is still at 40 %

#### Scenario: A finger that stops the way back reads from there after a screen
- **GIVEN** an item in progress at 40 %, its fiche ten screens long, whose « Reprendre à 40 % » was just pressed
- **WHEN** a finger stops the fiche at 4 % and scrolls it by less than a screen, then by a whole one
- **THEN** the position is still 40 % the first time, and the second time the one shown

#### Scenario: The offer goes with its ✕ or a scroll
- **GIVEN** an item in progress at 40 % opened twice
- **WHEN** the ✕ of the offer is pressed the first time, and the fiche is scrolled the second time
- **THEN** the offer is gone both times, and the fiche was not moved to 40 %

#### Scenario: The offer goes when the fiche is analysed again
- **GIVEN** an item in progress at 40 % whose fiche is open, « Reprendre à 40 % » shown
- **WHEN** a sync brings another analysis of the item, its position back to 0
- **THEN** the offer is gone, and no position is sent to the server when the fiche is left

#### Scenario: Nothing moves when the offer leaves
- **GIVEN** a fiche opened with « Reprendre à 40 % »
- **WHEN** the user scrolls it by a few points
- **THEN** the offer is gone, and every part of the fiche has the same place in the content as before

#### Scenario: The offer goes once the place is no longer kept
- **GIVEN** an item in progress at 40 % opened, « Reprendre à 40 % » shown, then another the same
- **WHEN** « Ne plus reprendre » is chosen in the menu of the first, « Marquer comme non lu » in that of the second
- **THEN** the offer is gone both times

### Requirement: Offline the fiche says what waits and what needs the network
With the sync state offline, the fiche SHALL show « Hors ligne · N modifications en attente » under its title when the item has pending writes, and the menu SHALL grey the reanalyses and « Supprimer » with « Disponible avec le réseau », while every write of RG-102 stays available (RG-102).

#### Scenario: Offline the pending writes are counted
- **GIVEN** an item, the sync state offline, and a server that does not answer
- **WHEN** it is pinned and its annotations written
- **THEN** the pin is shown, and « Hors ligne · 2 modifications en attente » is visible under the title

#### Scenario: Offline the network actions are greyed
- **GIVEN** an analysed public item and the sync state offline
- **WHEN** its menu is read
- **THEN** « Réanalyser cette nuit », « Réanalyser maintenant » and « Supprimer » are disabled with « Disponible avec le réseau », and « Épingler », « Annoter », « Marquer comme non lu » and « Corriger… » are enabled

### Requirement: The first screen of a fiche arrives once
A fiche opened before any of it was read SHALL bring in turn its header with its origin, then its essential (the portions of a recipe), then its facts: each rises by 24 points and fades in, in 400 ms, 60 ms after the one before; with reduced motion they only fade in, together, in 160 ms. Everything else is there at once. A fiche of which 1 % or more was read, or that was finished or marked as read, SHALL be simply there, its sections further down too, as SHALL a fiche opened again since the app started, even left at once, one that another analysis brings while the item is open, and the first screen of a fiche opened from a card of the review. One that grows from another card SHALL arrive as it grows. What arrives MUST be visible by default: a movement that does not start hides nothing (RG-76, ADR-0051).

#### Scenario: The first screen arrives in turn
- **GIVEN** a `place` fiche never read
- **WHEN** it is opened
- **THEN** its header and its origin arrive at once, « À faire » 60 ms later and its facts 120 ms later, and each is visible even if its movement does not start

#### Scenario: A fiche already read does not arrive again
- **GIVEN** a fiche read up to 40 %, another one « Lu », one just read up to 40 % and left, and one just opened and left at once
- **WHEN** each is opened
- **THEN** its first screen and every section further down are at their place, fully visible, and none moves when scrolled into view

#### Scenario: A fiche that comes while the item is open is simply there
- **GIVEN** an item open without fiche, and a fiche open that a sync replaces by another analysis
- **WHEN** the fiche comes
- **THEN** no part of it arrives nor waits for the scroll

#### Scenario: A fiche never read arrives as its card grows
- **GIVEN** the app just started, a fiche to read and a forgotten one, never opened
- **WHEN** each is opened from its card of Aujourd'hui, then another from a card of the review
- **THEN** the first screen of the two arrives in turn, and that of the last is at its place at once
