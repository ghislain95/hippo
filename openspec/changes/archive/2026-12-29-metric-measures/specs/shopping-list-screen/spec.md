# shopping-list-screen Delta

## ADDED Requirements

### Requirement: The list is in metric first
A line in cups, ounces or pounds SHALL be shown, and added up, in its metric equivalent, after « ≈ », the detail giving the measure of the recipe; the total of a row SHALL carry « ≈ » as soon as one of its lines is converted; the sheet of a recipe SHALL show its ingredients the same way (RG-109, RG-166, decided by Ghislain on 29 December 2026).

#### Scenario: Cups and grams make one row
- **GIVEN** « 250 g » of farine of Crêpes and « 2 tasses » of farine of a Gâteau aux myrtilles
- **WHEN** the list is opened
- **THEN** one row Farine reads « ≈ 490 g », with « Crêpes 250 g · Gâteau aux myrtilles 2 tasses »

#### Scenario: A food without a known weight is in millilitres
- **GIVEN** « 1 tasse » of myrtilles of a recipe
- **WHEN** the list is opened
- **THEN** Myrtilles reads « ≈ 240 ml », with the recipe and « 1 tasse »

#### Scenario: Two measures of one recipe are given as one part
- **GIVEN** « 100 g » and « 1 tasse » of sucre of a Tarte, and « 50 g » of a Curry
- **WHEN** the list is opened
- **THEN** one row Sucre reads « ≈ 350 g », with « Tarte ≈ 300 g · Curry 50 g »

#### Scenario: A list without American measures is as before
- **GIVEN** « 200 g » of farine and « 2 c. à soupe » of sucre
- **WHEN** the list is opened
- **THEN** no « ≈ » is shown

#### Scenario: The sheet of a recipe is in metric first
- **GIVEN** a recipe with « 2 tasses » of farine
- **WHEN** its sheet is opened
- **THEN** Farine reads « ≈ 240 g », with « 2 tasses » under it

#### Scenario: A row that grows across two measures loses its tick
- **GIVEN** « 200 g » of farine ticked in the list, its recipe reanalysed with « 2 tasses »
- **WHEN** its sheet is saved
- **THEN** Farine is not ticked any more
