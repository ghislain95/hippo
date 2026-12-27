## ADDED Requirements

### Requirement: The ways out of the edition are tiles
Under the edition, « Nouvelles suivies », « Matins précédents » and « Régler ta veille » SHALL be tiles side by side, in this order, of the same height, each only when its own rule shows it: two or one take the whole width. Each SHALL be one button with its icon and its name, whole: at the text sizes where a name does not hold in its tile, they SHALL be one under the other (RG-122, RG-124, RG-126, RG-128).

#### Scenario: Three tiles are side by side
- **GIVEN** a copy with three active follows and another morning, and an edition shown
- **WHEN** Aujourd'hui is shown
- **THEN** « Nouvelles suivies », with 3, « Matins précédents » and « Régler ta veille » are on one line in this order, of the same width and height, 44 points high at least

#### Scenario: A tile alone takes the whole width
- **GIVEN** a copy without follows nor another morning, and an edition shown
- **WHEN** Aujourd'hui is shown
- **THEN** « Régler ta veille » is the only tile, as wide as the edition

#### Scenario: The tiles are one under the other at the largest texts
- **WHEN** Aujourd'hui is shown at an accessibility text size
- **THEN** the tiles are one under the other, and no name is cut

## MODIFIED Requirements

### Requirement: The previous mornings stay readable
The edition block SHALL have a tile « Matins précédents » under the edition, in every state, when the copy holds another edition of the last seven days than the one shown. It SHALL open their list, the latest first, each with its date and its number of events, « Aucun événement » for an empty one, and each SHALL open its edition, shown as in Aujourd'hui, ending with « Fin de l'édition », without « J'ai terminé », whether it was read or not (RG-97, RG-124).

#### Scenario: A previous morning is read offline
- **GIVEN** a copy that holds the editions of 16, 15 and 13 December, the last one empty, and a server that does not answer
- **WHEN** « Matins précédents » is touched, then « Mardi 15 décembre », and the line of an event
- **THEN** the list held « Mardi 15 décembre » and « Dimanche 13 décembre », the first with its number of events, the screen of the event shows its sentences with their tags, and « J'ai terminé » is not in the edition

#### Scenario: Without another morning there is no line
- **GIVEN** a copy that holds the edition of the day only
- **WHEN** Aujourd'hui is shown
- **THEN** « Matins précédents » is absent

#### Scenario: Yesterday's edition shown is not a previous morning
- **GIVEN** a copy that holds the editions of 15 and 14 December, on 16 December at 07:00
- **WHEN** « Matins précédents » is touched
- **THEN** the list holds « Lundi 14 décembre » only

#### Scenario: A morning that is gone says so
- **GIVEN** the edition of 10 December opened from the list
- **WHEN** a sync of 17 December no longer lists it, and a link opens the edition `hier`
- **THEN** each screen says « Cette édition n'est plus disponible. »

### Requirement: The edition leads to the page of the watch
The edition block SHALL end with a tile « Régler ta veille », in every state in which it shows something, which opens the page « Ta veille » in the same tab (RG-122, RG-126).

#### Scenario: The line under the edition opens the page
- **GIVEN** an edition to read, then the same one read
- **WHEN** « Régler ta veille » is pressed on each
- **THEN** the page « Ta veille » is open, and going back shows Aujourd'hui

### Requirement: The line under the edition opens the followed events
The edition block SHALL show a tile « Nouvelles suivies » with the number of active follows, before « Matins précédents », in every state in which it shows something, when the copy holds a follow, active or stopped. It SHALL open the list of the followed events in the same tab (RG-122, RG-128).

#### Scenario: The line counts the active follows
- **GIVEN** a copy with three active follows and one stopped, and an edition read
- **WHEN** « Nouvelles suivies », which shows 3 and is read « Nouvelles suivies · 3 », is pressed
- **THEN** the list of the followed events is open, and going back shows Aujourd'hui

#### Scenario: Without any follow there is no line
- **GIVEN** a copy without follows
- **WHEN** Aujourd'hui is shown
- **THEN** « Nouvelles suivies » is absent
