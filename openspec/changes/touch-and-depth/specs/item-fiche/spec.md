# Delta for item-fiche

## ADDED Requirements

### Requirement: The titles of a fiche rise at its first reading
In a fiche that arrives (« What a fiche opens on arrives once »), the title of the item SHALL rise from behind its line with its header, and the title of each section further down SHALL rise as its section enters, once each, its stroke drawn by the scroll. In any other opening, every title SHALL be at its place and every stroke whole, at once. A title SHALL stay what the « Sommaire » and VoiceOver go to, and the one of the item SHALL still be copied by a long press (RG-76, RG-149, ADR-0051).

#### Scenario: The titles of a fiche rise at its first reading
- **GIVEN** a `tech_article` fiche never read, longer than the screen
- **WHEN** it is opened, then scrolled to its end by the user
- **THEN** the title of the item rose with its header, then the one of each section once, as it came into view

#### Scenario: The titles of a fiche already read are simply there
- **GIVEN** a fiche read up to 40 %, another one « Lu », and one opened by the zoom of « Reprendre la lecture »
- **WHEN** each is opened
- **THEN** no title of its first screen rises, and in the first two no title further down does either

#### Scenario: The « Sommaire » finds titles at their place
- **GIVEN** a fiche at its first reading, its sections not reached yet
- **WHEN** a section is chosen in the « Sommaire »
- **THEN** every title is at its place before the page moves, and VoiceOver is on the title chosen
