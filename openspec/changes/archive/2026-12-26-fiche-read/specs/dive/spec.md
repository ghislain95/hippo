# Spec Delta

## MODIFIED Requirements

### Requirement: A card shows the item and opens its fiche
A card SHALL be one button on the cover of its item, or on its ink pattern without one, with its category, « À lire », « Lu », or « Lu, laissé à 45 % » when its place is kept, its pin, its lock and its title, whole for VoiceOver. What is written SHALL be readable on a white picture. Touched, it SHALL open the fiche, which goes back into the card when it is closed (RG-75, RG-147).

#### Scenario: A card says where its item stands
- **GIVEN** in one stop an item to read, one read at 45 % and a pinned one, read
- **WHEN** it is shown
- **THEN** the cards read « À lire », « Lu, laissé à 45 % » and « Lu » with its pin, each with its category and its title

#### Scenario: A card opens its fiche and is found again
- **GIVEN** « Plonger » scrolled to its tenth stop
- **WHEN** a card is pressed, then the fiche closed
- **THEN** the fiche of its item was shown in the tab Bibliothèque, and the tenth stop is where it was
