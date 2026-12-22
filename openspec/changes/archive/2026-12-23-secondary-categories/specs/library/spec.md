## MODIFIED Requirements

### Requirement: A row tells what the item is
A row SHALL show, at its left, the icon of its main category, or that of its kind without one; the title; the name of its main category, its site, or its kind without site, and its reading time when known, without an orphan separator; at its right a check when read, the progress in percent when in progress, else the mark of an item to read; a pin when pinned and a lock when private (RG-11, RG-50, RG-59, RG-75, RG-77, RG-130).

#### Scenario: A row shows its category, its site and its time
- **GIVEN** a link of spring.io in Dev › Java & Spring, of 8 minutes
- **WHEN** its row is shown
- **THEN** the icon of Java & Spring and « Java & Spring · spring.io · 8 min » are visible

#### Scenario: A row without category, site nor time has no orphan separator
- **GIVEN** an image without category, site nor reading time
- **WHEN** its row is shown
- **THEN** it shows the icon of an image, and its line reads « Image »

#### Scenario: A row shows reading, pin and lock
- **GIVEN** an item to read, one in progress at 45 %, one read, one pinned and one private
- **WHEN** their rows are shown
- **THEN** the first has the mark of an item to read, the second « 45 % », the third a check and a muted title, the fourth a pin and the fifth a lock

#### Scenario: An invalid category colour falls back to the theme in a row
- **GIVEN** a category whose `display_color` is not a colour
- **WHEN** the row of one of its items is shown
- **THEN** its icon has the theme's accent colour

#### Scenario: On the page of another category a row keeps its main one
- **GIVEN** a link of spring.io in IA, and in Infra as another category
- **WHEN** the page of Infra is opened
- **THEN** it says 1 item, and the row of the link shows the icon of IA and « IA · spring.io »
