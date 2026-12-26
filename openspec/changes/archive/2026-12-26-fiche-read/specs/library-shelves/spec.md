# Spec Delta

## MODIFIED Requirements

### Requirement: A shortcut counts what its list holds
Each shortcut SHALL show the number of items its list holds, private and pending ones included, and open that list: « À lire » every item never opened, with or without a fiche; « En cours » every item read whose place is kept; « À trier » every item without category. Their names MUST NOT be cut in the middle of a word: the four SHALL stand on one line where each name has its room, two by two otherwise (RG-11, RG-13, RG-75, RG-96, RG-131).

#### Scenario: Each number is that of its list
- **GIVEN** items to read with and without fiche, in progress at 45 % and at 0 %, read, pinned, private, failed, pending and without category
- **WHEN** each shortcut is read, then opened
- **THEN** its number is that of the items listed once its list is scrolled to its end

#### Scenario: A shortcut is one button, on its own line at the accessibility sizes
- **GIVEN** 12 items to read
- **WHEN** the shelves are shown at a standard text size, then at an accessibility size
- **THEN** « À lire » is one button of 44 points at least read « À lire, 12 éléments », beside the three others, then above them

#### Scenario: The shortcuts stand two by two when a name has no room
- **WHEN** the shelves are laid out 320, 375, 402 and 440 points wide, at the standard text size, then at 1.235 and 1.353 times it
- **THEN** the shortcuts keep their order, two by line at each size on 320, four then two and two on 375, four, four and two on 402, and four at each size on 440
