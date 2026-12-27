## ADDED Requirements

### Requirement: The pile of « À lire » is gone through without an action
« Suivante », beside the place of the card in front, SHALL bring the next card in front and put the one passed behind the last: after the last card comes the first. It MUST NOT write nor change anything. With one item there SHALL be neither a place nor « Suivante ». The card in front SHALL stay in front while other cards leave the pile or come behind it, and when Aujourd'hui is left and shown again; an item newer than all those of the pile SHALL come in front, unless a finger is on the card there: it then waits for its turn. When the item of the card in front leaves, opened or no longer to read, the one that followed it SHALL be in front (RG-75, RG-100).

#### Scenario: « Suivante » passes a card and writes nothing
- **GIVEN** three items to read, and a server that does not answer
- **WHEN** « Suivante » is pressed
- **THEN** the second item is in front with « 2 sur 3 », the three are still to read, no message is shown, and nothing was queued

#### Scenario: After the last card comes the first
- **GIVEN** two items to read
- **WHEN** « Suivante » is pressed twice
- **THEN** the second item was in front, then the first is again, with « 1 sur 2 »

#### Scenario: One item alone has neither a place nor « Suivante »
- **GIVEN** one item to read
- **WHEN** Aujourd'hui is shown
- **THEN** its card has its two buttons, and neither « 1 sur 1 » nor « Suivante » is there

#### Scenario: The card in front stays while another leaves the pile
- **GIVEN** three items to read, the second in front
- **WHEN** a sync brings the first read
- **THEN** the second is still in front, with « 1 sur 2 »

#### Scenario: A newer item comes in front
- **GIVEN** three items to read, the second in front
- **WHEN** a sync brings a newer item with a fiche
- **THEN** it is in front, with « 1 sur 4 »

#### Scenario: A newer item waits while a finger is on the card in front
- **GIVEN** three items to read, and a finger that rests on the card in front
- **WHEN** a sync brings a newer item with a fiche, then the finger is lifted
- **THEN** the first card is still in front, with « 2 sur 4 »

#### Scenario: The next card is in front once a fiche is closed
- **GIVEN** three items to read
- **WHEN** the card in front is touched, and its fiche closed
- **THEN** the second item is in front, with « 1 sur 2 »

### Requirement: The next card of « À lire » is there at once
The card after the one in front SHALL be drawn whole behind it. When the one in front leaves, by an action or by « Suivante », the next SHALL take its place at once, its title, its picture and the buttons under it usable before the other is out of sight. An item that comes back, by « Annuler » or because the iPhone could not keep the action, SHALL be in front again (RG-100, RG-137).

#### Scenario: The next card is in front once the first is read
- **GIVEN** the default setting, six items to read, all with a cover, and a server that does not answer
- **WHEN** the first is marked read, and « Annuler » is still offered
- **THEN** the second is in front with « 1 sur 5 », its cover, which was drawn already, over the whole width, « Lu » under it reads it, and the sixth item came last in the pile

#### Scenario: « Annuler » puts the card back in front
- **GIVEN** the first card just marked read, the second in front
- **WHEN** « Annuler » is pressed
- **THEN** the first is in front again, with « 1 sur 5 », and the second is the next one

#### Scenario: A card that could not be marked read comes back
- **GIVEN** two items to read, and a copy that cannot be written
- **WHEN** the card in front is swiped to the right beyond a third
- **THEN** it is in front again, at its place, and the iPhone says that nothing was kept

### Requirement: The pile fans out as it comes up the screen
At the standard text sizes, as the pile comes up the screen, the cards behind the one in front SHALL show above it, turned a little to one side, then to the other: the next one by the top of its picture, the one after by a sheet of the colour of its category. They SHALL be hidden behind it while the pile is at the bottom of the screen, and MUST NOT go over the title of the block. With reduced motion and at the accessibility text sizes the pile SHALL NOT fan out (RG-100, ADR-0051).

#### Scenario: The cards behind come out as the pile comes up
- **GIVEN** three items to read, each in a category of its own
- **WHEN** Aujourd'hui is scrolled until the pile, which was at the bottom of the screen, is in its middle
- **THEN** the two behind were hidden, then show above the first by some points, turned each to its side, the third by a sheet of the colour of its category, and neither reaches « À lire »

#### Scenario: The pile does not fan out with reduced motion
- **GIVEN** iOS set to reduce motion, and three items to read
- **WHEN** Aujourd'hui is scrolled to the pile
- **THEN** no card is turned nor shows above the one in front

### Requirement: Aujourd'hui is stretched by a fast scroll
While Aujourd'hui is scrolled fast, its blocks, from the first room of the ink thread on, SHALL spread by a part of the speed, 34 points at most for each, so that the room between two of them grows and none ever goes over another, and be at their place again within half a second once the scroll stops. The scene and what is above that room SHALL NOT move. Nothing SHALL move at rest, out of sight, when the page is pulled below its top, at the accessibility text sizes, nor with reduced motion; the previous mornings SHALL NOT be stretched (ADR-0051).

#### Scenario: The blocks of Aujourd'hui spread and never overlap
- **GIVEN** Aujourd'hui with an edition of two sections, an item in progress, items to read and an item that comes back up
- **WHEN** it is thrown down, then up, at 3 000 points a second
- **THEN** at each image each block in sight is moved by 34 points at most, and by no less than the one above it

#### Scenario: The blocks of Aujourd'hui are back once the scroll stops
- **GIVEN** Aujourd'hui thrown at 3 000 points a second
- **WHEN** the finger stops it, and half a second goes by
- **THEN** every block is at its place, and nothing is written any more

#### Scenario: The scene keeps its place under a fast scroll
- **GIVEN** a server that does not answer, and a link to send
- **WHEN** Aujourd'hui is thrown up at 3 000 points a second
- **THEN** neither the scene, « Hors ligne » nor « À envoyer » is moved, and no block goes over them

#### Scenario: Aujourd'hui is one block with reduced motion and with large texts
- **WHEN** Aujourd'hui is thrown at 3 000 points a second with reduced motion, then at an accessibility text size
- **THEN** no block leaves its place

#### Scenario: A previous morning is not stretched
- **WHEN** an edition opened from « Matins précédents » is thrown at 3 000 points a second
- **THEN** none of its sections leaves its place

## MODIFIED Requirements

### Requirement: « À lire » shows the newest items ready to read
Aujourd'hui SHALL show the items to read that have a fiche as one pile of cards, the newest capture on top, five at most, in a block absent when there is none: one card is whole, the others are behind it. With two or more, the block SHALL say the place of the card in front, « 1 sur 5 ». It SHALL have « Tout voir (n) », n being the number of items to read of the library, pending items included (RG-100).

#### Scenario: À lire shows five items at most, newest first
- **GIVEN** seven analysed items to read, two pending items, one item in progress and one read
- **WHEN** Aujourd'hui is shown, then « Suivante » pressed until the first card is back
- **THEN** the five newest analysed items to read were in front in order, one at a time, with « 1 sur 5 » to « 5 sur 5 », and « Tout voir (9) » was there all along

#### Scenario: An item analysed again keeps its place
- **GIVEN** an item to read with a fiche, queued again for analysis
- **WHEN** Aujourd'hui is shown
- **THEN** it is in « À lire », with « En attente »

#### Scenario: Pending items alone show no À lire block
- **GIVEN** twelve pending items only
- **WHEN** Aujourd'hui is shown
- **THEN** the « À lire » block is absent and « Rien à lire » is visible

### Requirement: A card is one accessible button
A card of Aujourd'hui SHALL be one button whose label holds the whole title, the category path, the type, and every state it shows; the title SHALL be cut after three lines at the standard text sizes only, never at the accessibility sizes. The card in front of « À lire » SHALL also say its place, and offer, as custom actions, the actions of its long-press menu but « Ouvrir », then « Suivante » (`item-gestures`) (RG-77, RG-11, RG-100, RG-137).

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

### Requirement: The large cards of Aujourd'hui carry their title on their cover
« Reprendre la lecture » and the cards of « À lire » SHALL be large: the cover of their item, or its pattern (`item-covers`), with its title written on it. The item that comes back up SHALL show it beside its title. A title on a picture SHALL have a contrast of 4.5:1 at least whatever the picture, a white one included. At the accessibility text sizes the cards SHALL have no picture (RG-100, RG-101, RG-147).

#### Scenario: A title is readable on a white picture
- **WHEN** the colour of a title and what is laid under it are checked over a white picture, then over a black one
- **THEN** the contrast is 4.5:1 at least on both

#### Scenario: The cards leave their pictures at the largest texts
- **GIVEN** an item in progress and two items to read, all with a cover
- **WHEN** Aujourd'hui is shown at an accessibility text size
- **THEN** no picture is shown, and the titles of the cards have no limit of lines, that of the second item to read once it is in front too

## REMOVED Requirements

### Requirement: The first card of « À lire » leads
**Reason**: « À lire » is one pile: every card is large, and the next one is drawn whole behind the one in front, so that no picture has to fade in.

**Migration**: « The next card of « À lire » is there at once » and « The large cards of Aujourd'hui carry their title on their cover » say what a card in front is.
