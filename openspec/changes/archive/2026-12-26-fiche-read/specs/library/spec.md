# Spec Delta

## MODIFIED Requirements

### Requirement: A row tells what the item is
A row SHALL show, at its left, the icon of its main category, or that of its kind without one; the title; the name of its main category, its site, or its kind without site, and its reading time when known, without an orphan separator; at its right a check when read, which an item is once opened, with the progress in percent before it when its place is kept, else the mark of an item to read; a pin when pinned and a lock when private (RG-11, RG-50, RG-59, RG-75, RG-77, RG-130).

#### Scenario: A row shows its category, its site and its time
- **GIVEN** a link of spring.io in Dev › Java & Spring, of 8 minutes
- **WHEN** its row is shown
- **THEN** the icon of Java & Spring and « Java & Spring · spring.io · 8 min » are visible

#### Scenario: A row without category, site nor time has no orphan separator
- **GIVEN** an image without category, site nor reading time
- **WHEN** its row is shown
- **THEN** it shows the icon of an image, and its line reads « Image »

#### Scenario: A row shows reading, pin and lock
- **GIVEN** an item to read, one in progress at 45 %, one read, one pinned, one private, and one in progress at 0 %
- **WHEN** their rows are shown
- **THEN** the first has the mark of an item to read, the second « 45 % », a check and a muted title, the third a check and a muted title, the fourth a pin, the fifth a lock, and the sixth what the third has

#### Scenario: An invalid category colour falls back to the theme in a row
- **GIVEN** a category whose `display_color` is not a colour
- **WHEN** the row of one of its items is shown
- **THEN** its icon has the theme's accent colour

#### Scenario: On the page of another category a row keeps its main one
- **GIVEN** a link of spring.io in IA, and in Infra as another category
- **WHEN** the page of Infra is opened
- **THEN** it says 1 item, and the row of the link shows the icon of IA and « IA · spring.io »

### Requirement: A row is one accessible button
A row SHALL be one button of 44 points at least whose label holds what the label of a card holds, the whole title, the whole path of the category, the kind and the type included, and « à lire » for an item to read; its title SHALL be cut after two lines and its other line after one at the standard text sizes only, never at the accessibility sizes (RG-51, RG-57).

#### Scenario: A row is read as one button
- **GIVEN** a pinned private link in progress at 45 %, in Tech › Dev, of the type Article technique, and a pending note to read
- **WHEN** their rows are shown
- **THEN** each is one button; the label of the first holds its title, « Tech › Dev », « Article technique », « épinglé », « privé » and « lu, laissé à 45 % », and that of the second « en attente » and « à lire »

#### Scenario: A row is never cut at accessibility sizes
- **WHEN** a row is shown at the standard text size, then at an accessibility size
- **THEN** its title is limited to two lines and its other line to one, then neither is limited

### Requirement: A row opens the item's fiche
Pressing a row SHALL open the fiche of its item (`item-fiche`) in the same tab; opening an item to read that has a fiche records its reading, so that its row is that of a read item when the list is shown again (RG-45, RG-75, RG-76).

#### Scenario: A row opens the fiche of its item
- **GIVEN** « Tous les éléments » with a link to read with the `tech_article` example fiche
- **WHEN** its row is pressed, then the back button
- **THEN** the TL;DR of its fiche was visible, and the same list is shown, the row read « lu »

### Requirement: The filters are in one sheet and combine
From any list, and from the results of the shelves, one button « Filtrer » SHALL open a sheet with Épinglés, À lire, En cours, Lu, À trier, the category, the type and the tags; they combine with what the list names, with each other and with the search. À lire, En cours and Lu replace each other: Lu holds every item opened or marked as read, En cours those of them whose place is kept. Category and type hold one choice, tags are all required (RG-13, RG-75, RG-95, RG-96, RG-131).

#### Scenario: Filters combine
- **GIVEN** « Tous les éléments », and items that Épinglés and the type Recette tell apart
- **WHEN** both are chosen in the sheet
- **THEN** only the pinned recipes are listed

#### Scenario: A filter combines with the page and the search
- **GIVEN** the page of Dev, with items that the type Tuto and the word `kube` tell apart, and the same in Cuisine
- **WHEN** Tuto is chosen in the sheet and `kube` searched
- **THEN** only the tutorials of Dev holding `kube` are listed

#### Scenario: Reading statuses replace each other
- **GIVEN** « Tous les éléments » with the filter « À lire »
- **WHEN** « En cours » is chosen in the sheet
- **THEN** only « En cours » is selected, and choosing it again leaves no reading status

#### Scenario: A category includes its subcategories
- **GIVEN** items in Dev, in Dev › Java & Spring and in Cuisine
- **WHEN** Dev is chosen as the category of « Tous les éléments »
- **THEN** the first two items are listed, and « Dev » is written above them

#### Scenario: Several tags are all required
- **WHEN** two tags are chosen in the sheet
- **THEN** only the items carrying both are listed

#### Scenario: A sheet clears its filters
- **GIVEN** the page of Dev searched for `kube`, with a type and a tag chosen
- **WHEN** « Effacer » is pressed in the sheet
- **THEN** no filter remains, and the page is still that of Dev searched for `kube`

#### Scenario: A sheet without choice says so
- **GIVEN** a copy without any tag, type nor category
- **WHEN** the choices of tags, types and categories are opened
- **THEN** « Aucun tag », « Aucun type » and « Aucune catégorie » are visible

#### Scenario: Lu holds the fiches left in the middle too
- **GIVEN** « Tous les éléments » with an item to read, one in progress at 45 %, one at 0 % and one read to its end
- **WHEN** « Lu », then « En cours » is chosen in the sheet
- **THEN** the last three are listed, then the one at 45 % only
