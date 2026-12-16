# library Specification (delta)

## MODIFIED Requirements

### Requirement: A card tells what the item is
A card SHALL show the title, the kind, the site, the type name and the reading time when known, without an orphan separator; its category dot and the whole path of its category, from the root down (« Racine › Sous-catégorie »), never cut, when the copy holds the category; a pin when pinned, a lock when private, « Lu » when read, and the progress in percent when in progress (RG-11, RG-59, RG-75, RG-77).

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
- **THEN** they tell « Épinglé », « Privé », « Lu » and « 45 % »

#### Scenario: An invalid category colour falls back to the theme
- **GIVEN** a category whose `display_color` is not a colour
- **WHEN** the card of one of its items is shown
- **THEN** its dot has the theme's accent colour

#### Scenario: A card shows the whole path of a category at any level
- **GIVEN** an item in Spring Boot, under Java & Spring, under Dev, under Tech
- **WHEN** its card is shown
- **THEN** « Tech › Dev › Java & Spring › Spring Boot » is visible and read in its label

### Requirement: The sheets list the choices with their counts
The sheets SHALL list the categories as a tree, the types and the tags, each with its number of items of the copy, the proposed ones included; VoiceOver SHALL read where a subcategory is after its name, as Explorer does (RG-51, RG-57, RG-58, RG-73).

#### Scenario: The category sheet lists the tree with counts
- **GIVEN** one item in Dev and two in Dev › Java & Spring
- **WHEN** the category sheet is opened
- **THEN** Dev shows 3 and, under it, Java & Spring shows 2

#### Scenario: The category sheet tells apart two categories of the same name
- **GIVEN** a copy holding Tech, Dev under it and Outils under Dev, and Maison, with its own subcategory Outils
- **WHEN** the category sheet is opened
- **THEN** one is read « Outils, dans Tech › Dev » and the other « Outils, dans Maison », both show « Outils » only, and Maison is read without a place
