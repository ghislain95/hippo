# Spec Delta

## MODIFIED Requirements

### Requirement: A card is one accessible button
A card of Aujourd'hui SHALL be one button whose label holds the whole title, the category path, the type, and every state it shows; the title SHALL be cut after three lines at the standard text sizes only, never at the accessibility sizes. A card of « À lire » SHALL also offer, as custom actions, the actions of its long-press menu but « Ouvrir » (`item-gestures`) (RG-77, RG-11, RG-135).

#### Scenario: A card is read as one button
- **GIVEN** a pinned private item in progress
- **WHEN** its card is shown
- **THEN** it is one button whose label holds its title, path, type, « épinglé », « privé » and « en cours, 45 % »

#### Scenario: A title is never cut at accessibility sizes
- **WHEN** a card is shown at the standard text size, then at an accessibility size
- **THEN** its title is limited to three lines, then not limited

#### Scenario: A card of À lire keeps its label with its actions
- **GIVEN** a pinned item to read of Dev, of type Article technique
- **WHEN** Aujourd'hui is shown
- **THEN** its card is one button whose label holds its title, « Dev », « Article technique » and « épinglé », and whose custom actions are « Ne plus épingler », « Annoter », « Marquer comme lu » and « Corriger… »
