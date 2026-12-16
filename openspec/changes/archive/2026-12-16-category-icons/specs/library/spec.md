## MODIFIED Requirements

### Requirement: A card tells what the item is
A card SHALL show the title, the kind, the site, the type name and the reading time when known, without an orphan separator; the icon of its category (`app-shell`) and the whole path of its category, from the root down (« Racine › Sous-catégorie »), never cut, when the copy holds the category; a pin when pinned, a lock when private, « Lu » when read, and the progress in percent when in progress (RG-11, RG-59, RG-75, RG-77, RG-130).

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
- **THEN** its icon has the theme's accent colour

#### Scenario: A card shows the whole path of a category at any level
- **GIVEN** an item in Spring Boot, under Java & Spring, under Dev, under Tech
- **WHEN** its card is shown
- **THEN** « Tech › Dev › Java & Spring › Spring Boot » is visible and read in its label

### Requirement: A card tells where the item stands
A card SHALL show « En attente » for a pending item; « Échec » for a failed one; « À trier » for an item without category that is private, failed or analysed. An item whose category is not in the copy SHALL show neither path, icon of a category nor « À trier » (RG-12, RG-13, RG-36).

#### Scenario: Each state has its badge
- **GIVEN** items without category: a pending link, a private note at `extracted`, a failed link, an analysed link; and items of Dev: an analysed link, a link queued again for analysis, a link whose new analysis failed
- **WHEN** their cards are shown
- **THEN** they show « En attente »; « À trier »; « Échec » and « À trier »; « À trier »; « Dev »; « Dev » and « En attente »; « Dev » and « Échec »

#### Scenario: An item whose category was removed is not À trier
- **GIVEN** an analysed item whose category the copy no longer holds
- **WHEN** its card is shown
- **THEN** it shows neither « À trier » nor a path
