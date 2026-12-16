# Spec Delta

## ADDED Requirements

### Requirement: A card tells what the item is
A card of Aujourd'hui SHALL show the title, the kind, the site, the type name and the reading time when known, without an orphan separator; the icon of its category (`app-shell`) and the whole path of its category, from the root down (« Racine › Sous-catégorie »), never cut, when the copy holds the category; a pin when pinned, a lock when private, « Lu » when read, and the progress in percent when in progress (RG-11, RG-59, RG-75, RG-77, RG-130).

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
A card of Aujourd'hui SHALL show « En attente » for a pending item; « Échec » for a failed one; « À trier » for an item without category that is private, failed or analysed. An item whose category is not in the copy SHALL show neither path, icon of a category nor « À trier » (RG-12, RG-13, RG-36).

#### Scenario: Each state has its badge
- **GIVEN** items without category: a pending link, a private note at `extracted`, a failed link, an analysed link; and items of Dev: an analysed link, a link queued again for analysis, a link whose new analysis failed
- **WHEN** their cards are shown
- **THEN** they show « En attente »; « À trier »; « Échec » and « À trier »; « À trier »; « Dev »; « Dev » and « En attente »; « Dev » and « Échec »

#### Scenario: An item whose category was removed is not À trier
- **GIVEN** an analysed item whose category the copy no longer holds
- **WHEN** its card is shown
- **THEN** it shows neither « À trier » nor a path

### Requirement: A card is one accessible button
A card of Aujourd'hui SHALL be one button whose label holds the whole title, the category path, the type, and every state it shows; the title SHALL be cut after three lines at the standard text sizes only, never at the accessibility sizes (RG-77, RG-11).

#### Scenario: A card is read as one button
- **GIVEN** a pinned private item in progress
- **WHEN** its card is shown
- **THEN** it is one button whose label holds its title, path, type, « épinglé », « privé » and « en cours, 45 % »

#### Scenario: A title is never cut at accessibility sizes
- **WHEN** a card is shown at the standard text size, then at an accessibility size
- **THEN** its title is limited to three lines, then not limited

### Requirement: A card opens the item's fiche
Pressing a card of Aujourd'hui SHALL open the fiche of its item (`item-fiche`) in the same tab, and going back SHALL show Aujourd'hui (RG-45, RG-75).

#### Scenario: A card opens the fiche of its item in Aujourd'hui
- **GIVEN** « À lire » showing a link with the `tech_article` example fiche
- **WHEN** its card is pressed, then the back button
- **THEN** the TL;DR of its fiche was visible in the tab Aujourd'hui, and Aujourd'hui is shown

## MODIFIED Requirements

### Requirement: « Tout voir » opens the library on what is to read
« Tout voir » SHALL show the library's list « À lire », without any other filter nor search, whatever the library tab was showing; going back from it SHALL show the shelves (RG-96, RG-100, RG-131).

#### Scenario: Tout voir replaces the filters and the search
- **GIVEN** the shelves searched for `kube` with the filter Épinglés, then the page of Dev filtered on Épinglés and searched for `kube`
- **WHEN** « Tout voir » is pressed from each
- **THEN** the list « À lire » shows every item to read, without any active filter and with an empty search, and going back shows the shelves, not results

#### Scenario: Tout voir leaves an opened item
- **GIVEN** an item opened in the library tab
- **WHEN** « Tout voir » is pressed in Aujourd'hui
- **THEN** the list « À lire » is shown, and going back shows the shelves, not the item
