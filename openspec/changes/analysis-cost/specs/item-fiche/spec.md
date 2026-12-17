# Delta for item-fiche

## ADDED Requirements

### Requirement: The fiche ends with what its item has cost
The fiche SHALL end with « Coût de l'analyse : » and the cost of the item in dollars with four decimals, « 0,0001 $ » at least, with or without a fiche to read, and SHALL show nothing when the item has no cost (RG-97, RG-105).

#### Scenario: The cost closes the fiche
- **GIVEN** an analysed link with a cost of 1 400 millionths
- **WHEN** its fiche is opened
- **THEN** « Coût de l'analyse : 0,0014 $ » is visible, after « Ouvrir l'original »

#### Scenario: The cost has four decimals and is never zero
- **WHEN** costs of 1 400, 28 600, 1 234 567 and 12 millionths are written
- **THEN** they read « 0,0014 $ », « 0,0286 $ », « 1,2346 $ » and « 0,0001 $ »

#### Scenario: An item without cost shows no line
- **GIVEN** an analysed item whose cost is null, and another one that a server without costs answered
- **WHEN** each fiche is opened
- **THEN** « Coût de l'analyse » is not shown

#### Scenario: An item in failure shows what it cost
- **GIVEN** a failed item without fiche, with a cost of 4 200 millionths
- **WHEN** it is opened
- **THEN** « Analyse en échec » and « Coût de l'analyse : 0,0042 $ » are visible

#### Scenario: VoiceOver reads the cost in one piece
- **GIVEN** an item with a cost of 1 400 millionths
- **WHEN** its fiche is opened
- **THEN** one element is labelled « Coût de l'analyse : 0,0014 $ », with plain spaces

#### Scenario: The cost is shown offline
- **GIVEN** a copy holding an item with a cost of 1 400 millionths, and no network
- **WHEN** its fiche is opened
- **THEN** « Coût de l'analyse : 0,0014 $ » is visible
