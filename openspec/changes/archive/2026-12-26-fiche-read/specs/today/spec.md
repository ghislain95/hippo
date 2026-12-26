# Spec Delta

## REMOVED Requirements

### Requirement: The scene says the date and one thing to do
**Reason**: an item opened and left without a scroll has no place to go back to, so the scene no longer offers it: « An item just begun is said without a share » no longer holds (RG-75, RG-101).
**Migration**: replaced by « The scene says the date and at most one thing to do », which keeps every other scenario; « A fiche left at its very top is not offered » takes the place of that one.

## ADDED Requirements

### Requirement: The scene says the date and at most one thing to do
The scene of Aujourd'hui (`today-scene`) SHALL say the date of the day and one thing to do at most, whatever the hour: the review of the night when one waits; else, when a fiche is to resume, « Tu en étais à N % de « <title> ». » with « Reprendre », which opens it, for the item of « Reprendre la lecture »; else nothing, the date being then its title. A private item SHALL have its lock beside the sentence, and « privé » in the label of « Reprendre ». It SHALL be read from the copy only, and say the date alone while there is no copy; until the copy answers, the date SHALL be where it is with something to do, over the room of a sentence and its button (RG-70, RG-97, RG-100, RG-101).

#### Scenario: A review that waits comes first
- **GIVEN** a copy with an item analysed since the review, and an item in progress
- **WHEN** Aujourd'hui is shown at 09:00, then at 15:00
- **THEN** the scene offers « Faire la revue » both times and not « Reprendre », and the item in progress is in « Reprendre la lecture » below

#### Scenario: Without a review the reading is offered
- **GIVEN** a copy without any review to do, and « Spring Boot » in progress at 42 %
- **WHEN** « Reprendre » is pressed in the scene
- **THEN** it said « Tu en étais à 42 % de « Spring Boot ». », and the fiche of that item is shown in the tab Aujourd'hui

#### Scenario: A private item in progress has its lock
- **GIVEN** a copy without any review to do, and a private item in progress at 42 %
- **WHEN** Aujourd'hui is shown
- **THEN** a lock is beside the sentence, hidden from VoiceOver, and the button is read « Reprendre, Spring Boot, privé, laissé à 42 % »

#### Scenario: The scene does not move as the copy opens
- **GIVEN** a copy with a review to do, which takes a moment to open
- **WHEN** the app is launched
- **THEN** the date is in the sky from the first drawing, and still there once the review is said

#### Scenario: With nothing to do the date is the title
- **GIVEN** a copy without any review to do nor item in progress, on Thursday 3 December 2026
- **WHEN** Aujourd'hui is shown
- **THEN** « Jeudi 3 décembre » is the header of the scene, once, and the scene has no button

#### Scenario: Before the first sync the scene says the date only
- **GIVEN** an app never synced and a server that does not answer
- **WHEN** Aujourd'hui is shown
- **THEN** the scene says the date without a button, above the reason why the screen is empty

#### Scenario: A fiche left at its very top is not offered
- **GIVEN** a copy without any review to do, and « Spring Boot » opened, then left without a scroll
- **WHEN** Aujourd'hui is shown
- **THEN** the date is the header of the scene, which has no button

## MODIFIED Requirements

### Requirement: « Reprendre la lecture » shows the item read last
Aujourd'hui SHALL show the item to resume with its title, category path, type, remaining time when known (reading time of the original times what is left, rounded up, 1 at least) and progress, on one large card absent when there is none; pressing it SHALL open the item. Only an item whose place is kept SHALL be there: opened, its end not reached, and read up to a percentage that rounds to 1 % or more (RG-25, RG-75, RG-101).

#### Scenario: The item to resume is shown with what is left
- **GIVEN** an item in progress at 45 % with a reading time of 11 minutes
- **WHEN** Aujourd'hui is shown
- **THEN** « Reprendre la lecture », its title and « encore ~7 min » are visible

#### Scenario: An unknown reading time shows no remaining time
- **GIVEN** an item in progress without reading time
- **WHEN** Aujourd'hui is shown
- **THEN** the block shows its title and no remaining time

#### Scenario: Nothing in progress shows no resume block
- **GIVEN** no item in progress
- **WHEN** Aujourd'hui is shown
- **THEN** « Reprendre la lecture » is absent

#### Scenario: The card to resume is a large cover
- **GIVEN** an item in progress with the cover C1, and one item to read
- **WHEN** Aujourd'hui is shown
- **THEN** the card of « Reprendre la lecture » shows the image C1 over the whole width, its title on it, and its progress under it

#### Scenario: A fiche left at its very top is not to resume
- **GIVEN** an item in progress at 0 % read last, and another in progress at 20 % read the day before
- **WHEN** Aujourd'hui is shown, then the second one is finished
- **THEN** « Reprendre la lecture » shows the second, then is absent

### Requirement: A card tells what the item is
A card of Aujourd'hui SHALL show the title, the kind, the site, the type name and the reading time when known, without an orphan separator; the icon of its category (`app-shell`) and the whole path of its category, from the root down (« Racine › Sous-catégorie »), never cut, when the copy holds the category; a pin when pinned, a lock when private, « Lu » when read, which an item is once opened, and beside it the progress in percent when its place is kept (RG-11, RG-59, RG-75, RG-77, RG-130).

#### Scenario: A card shows its category, type and time
- **GIVEN** a link of spring.io in Dev › Java & Spring, of type Article technique, 8 minutes
- **WHEN** its card is shown
- **THEN** « Dev › Java & Spring » and « spring.io · Article technique · 8 min » are visible

#### Scenario: A card without site, type nor time has no orphan separator
- **GIVEN** an image without site, with a type the copy does not hold and no reading time
- **WHEN** its card is shown
- **THEN** its line reads « Image »

#### Scenario: A card shows pin, lock, read and progress
- **GIVEN** a pinned item, a private item, a read item and an item in progress at 45 %
- **WHEN** their cards are shown
- **THEN** they tell « Épinglé », « Privé », « Lu », and « Lu » with « 45 % »

#### Scenario: An invalid category colour falls back to the theme
- **GIVEN** a category whose `display_color` is not a colour
- **WHEN** the card of one of its items is shown
- **THEN** its icon has the theme's accent colour

#### Scenario: A card shows the whole path of a category at any level
- **GIVEN** an item in Spring Boot, under Java & Spring, under Dev, under Tech
- **WHEN** its card is shown
- **THEN** « Tech › Dev › Java & Spring › Spring Boot » is visible and read in its label

### Requirement: A card is one accessible button
A card of Aujourd'hui SHALL be one button whose label holds the whole title, the category path, the type, and every state it shows; the title SHALL be cut after three lines at the standard text sizes only, never at the accessibility sizes. A card of « À lire » SHALL also offer, as custom actions, the actions of its long-press menu but « Ouvrir » (`item-gestures`) (RG-77, RG-11, RG-137).

#### Scenario: A card is read as one button
- **GIVEN** a pinned private item in progress
- **WHEN** its card is shown
- **THEN** it is one button whose label holds its title, path, type, « épinglé », « privé » and « lu, laissé à 45 % »

#### Scenario: A title is never cut at accessibility sizes
- **WHEN** a card is shown at the standard text size, then at an accessibility size
- **THEN** its title is limited to three lines, then not limited

#### Scenario: A card of À lire keeps its label with its actions
- **GIVEN** a pinned item to read of Dev, of type Article technique
- **WHEN** Aujourd'hui is shown
- **THEN** its card is one button whose label holds its title, « Dev », « Article technique » and « épinglé », and whose custom actions are « Ne plus épingler », « Annoter », « Marquer comme lu » and « Corriger… »

### Requirement: An item forgotten comes back up
Aujourd'hui SHALL show last, under « Remonté à la surface », one item to read that has a fiche, was captured more than 30 days ago, and is not among those of « À lire »: drawn from the copy, without the network nor the AI, the same all day by the date of the phone unless an item enters the draw or leaves it, and the same on every iPhone whose copy holds the same items. An item that enters SHALL take its place or change nothing, and one that leaves SHALL change nothing unless it is the one shown. The 30 days SHALL be counted in days of the phone, so that no item becomes old enough in the middle of one. Once it is no longer to read, which opening it is enough for, another SHALL take its place; without any, the block SHALL be absent. It SHALL say how long ago the item was captured, and open its fiche; it has neither swipe, button nor menu (RG-75, RG-100, RG-151).

#### Scenario: An old item comes back up
- **GIVEN** five items to read captured this week and one captured 61 days ago, all with a fiche, and a server that does not answer
- **WHEN** Aujourd'hui is shown, and the card under « Remonté à la surface » pressed
- **THEN** it was the item of 61 days ago, with « Capturé il y a 2 mois, toujours à lire », and its fiche is shown in the tab Aujourd'hui

#### Scenario: The same item stays all day
- **GIVEN** five recent items to read and twenty captured more than 30 days ago
- **WHEN** Aujourd'hui is shown at 08:00, then at 22:00 after a restart, then on a second iPhone whose copy holds the same items
- **THEN** the same item is shown the three times

#### Scenario: The item shown stays while others come and go
- **GIVEN** five recent items to read and twenty captured more than 30 days ago, one of them shown
- **WHEN** the nineteen others are deleted one by one
- **THEN** the same item is shown after each

#### Scenario: Another day draws again
- **GIVEN** the same twenty-five items
- **WHEN** Aujourd'hui is shown on ten days in a row
- **THEN** more than one item was shown

#### Scenario: An item opened gives its place
- **GIVEN** two items captured more than 30 days ago, one of them shown
- **WHEN** the one shown is opened, then closed
- **THEN** the other one is shown, and the first, read, is in neither « À lire » nor « Reprendre la lecture »

#### Scenario: What À lire shows does not come back up
- **GIVEN** three items to read, all captured more than 30 days ago
- **WHEN** Aujourd'hui is shown
- **THEN** the three are in « À lire », and « Remonté à la surface » is absent

#### Scenario: Neither recent, pending nor read items come back up
- **GIVEN** five recent items to read, one captured 30 days ago to the minute, and three older ones: one without a fiche, one read, one in progress
- **WHEN** Aujourd'hui is shown
- **THEN** « Remonté à la surface » is absent

#### Scenario: An item becomes old enough at midnight
- **GIVEN** five recent items to read, and one captured on 16 November at 00:00
- **WHEN** Aujourd'hui is shown on 16 December at 23:59, then on 17 December at 00:00
- **THEN** « Remonté à la surface » is absent, then shows it

#### Scenario: A private item may come back up
- **GIVEN** five recent items to read, and a private one with a fiche captured 40 days ago
- **WHEN** Aujourd'hui is shown
- **THEN** it is shown with its lock, and the server received no request about it but the one for its cover, when it has one
