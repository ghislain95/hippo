# Delta for edition-gestures

## MODIFIED Requirements

### Requirement: The setting of the edition swipes the lines of an edition only
Swipes by the setting of the edition, the menu and the VoiceOver actions of an event SHALL be offered on the lines of an edition, in Aujourd'hui and in a previous morning, and nowhere else; the cards of « À lire » follow their own setting (`item-gestures`), never this one. An edition answered by a server that gives no identifier to its events SHALL offer neither read, unread nor « Pas pour moi », and its lines still open (RG-134, RG-137).

#### Scenario: A previous morning is swiped too
- **GIVEN** the edition of 15 December, opened from « Matins précédents »
- **WHEN** an event is swiped to the left beyond a third
- **THEN** it is dismissed

#### Scenario: À lire does not use the setting of the edition
- **GIVEN** a copy whose setting of the edition is `{"right":"dismiss","left":"none"}` and that holds no setting of « À lire », and two items in « À lire »
- **WHEN** the first button of the first card is pressed, then the second button of the next card
- **THEN** the first said « Lu » and the first item is read, then the second said « Épingler » and the second item is pinned

#### Scenario: An older server offers no mark
- **GIVEN** an edition whose events have no `id`
- **WHEN** the menu of a line is opened
- **THEN** it holds neither « Marquer lue » nor « Pas pour moi », and « Ouvrir » opens the event
