## MODIFIED Requirements

### Requirement: Types are listed under their row
« Types » SHALL show the number of content types of the copy, read « 7 types », and, unfolded, list each by name with its number of items, zero included, then « Nouveau type », which opens the creation of a type (RG-57, RG-72, ADR-0022).

#### Scenario: Types are listed by name with their counts and badge
- **GIVEN** the active type Tuto with two items and the proposed type Guide vidéo with one item
- **WHEN** « Types » is unfolded
- **THEN** it reads « Types » 2, then Guide vidéo 1 with « Proposé », then Tuto 2 without it

#### Scenario: Nouveau type comes last and opens the creation sheet
- **GIVEN** « Types » folded, then unfolded
- **WHEN** « Nouveau type », absent before, is pressed
- **THEN** it is after the last type, and the sheet « Nouveau type » is shown
