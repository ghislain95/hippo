## MODIFIED Requirements

### Requirement: The page of a category says what the category is
The page of a category SHALL open on a header filled with the colour the category displays, its large title included, with its ink pattern, ended by the ink line. It SHALL show its icon and its name as the copy holds them now, the path of the categories above it, none for a root, and the number of items listed, those of its subcategories included; a category the copy no longer holds keeps the last name and the last colour shown. Until it is read, it SHALL say no number, its room kept. The native bar SHALL have the colour of the header as long as some of it is in sight, then that of the page: wherever the page rests, the clock, the title and the buttons MUST have a contrast of 4.5:1 at least on what is under them, whatever the colour of the category and in both themes. Every other list keeps the colour of the page (RG-11, RG-51, RG-59, RG-130, RG-131).

#### Scenario: The page of a subcategory shows its path and its number
- **GIVEN** Tech, Dev under it, one item in Dev and two in Java & Spring, under Dev, one of them private
- **WHEN** the page of Dev is shown
- **THEN** it is titled « Dev » and shows the icon of Dev with « Tech · 3 éléments »

#### Scenario: The page says no number before it is read
- **GIVEN** the root Cuisine with one item, and a copy slow to answer
- **WHEN** its page is opened, then the copy answers
- **THEN** it is titled « Cuisine » without any number, then shows « 1 élément » at the same place

#### Scenario: The page of a root has no path
- **GIVEN** the root Cuisine with one item
- **WHEN** its page is shown
- **THEN** it shows « 1 élément », without a path nor an orphan separator

#### Scenario: The page follows its category
- **GIVEN** the page of Cuisine, with one item
- **WHEN** a sync renames it Recettes, then another removes it, its item moved to Dev
- **THEN** the page is titled « Recettes », then still « Recettes » with « Rien ici »

#### Scenario: The header has the colour of the category
- **GIVEN** Cuisine, orange, Maison, ochre, and « Tous les éléments »
- **WHEN** each is opened
- **THEN** the title, the icon, the path and the number are in white on the orange, in ink on the ochre, and the last one has no header of colour

#### Scenario: The header has its colour before the page is read
- **GIVEN** the root Cuisine, orange, and a copy slow to answer
- **WHEN** its tile is touched
- **THEN** the header is orange at once, and stays so when the copy answers

#### Scenario: The header follows the colour of its category
- **GIVEN** the page of Cuisine, orange
- **WHEN** a sync makes it green, then another removes it
- **THEN** the header is green, then still green

#### Scenario: The buttons of the bar are readable on the header and past it
- **GIVEN** the page of Cuisine, long enough to scroll
- **WHEN** it is scrolled past its header, then back to its top
- **THEN** the buttons of the bar and the status bar are in the colour written on the header, then in those of the theme, then as at first

#### Scenario: The bar is readable wherever the page rests
- **GIVEN** the page of a category in each colour of the palette, then in light, pale, black and white ones outside it
- **WHEN** it is pulled, scrolled down and back up, and stopped at any place, in the light and in the dark theme
- **THEN** the clock, the title, the back button and the icons have a contrast of 4.5:1 at least on what is under them, which is one plain colour: that of the header or that of the page, never between the two

### Requirement: The page of a category narrows to one of its subcategories
The page of a category that has subcategories SHALL show in its header a row with « Tout » and those directly under it, in the order of the shelves, each with its number; at the accessibility text sizes the row SHALL wrap, under the header. Choosing one lists it alone with everything below it, « Tout » the whole category again. One that is no longer directly under the category SHALL give way to « Tout » (RG-51, RG-131, RG-132).

#### Scenario: A subcategory narrows the page
- **GIVEN** Dev with one item, two in Java & Spring and one in Spring Boot, under Java & Spring
- **WHEN** Java & Spring is chosen on the page of Dev, then « Tout »
- **THEN** the row reads « Tout », « Java & Spring 3 », three items are listed with « 3 éléments », then four with « 4 éléments », and the page is titled « Dev » throughout

#### Scenario: A category without subcategory has no row
- **WHEN** the page of a category without subcategory is shown
- **THEN** « Tout » is not visible

#### Scenario: A subcategory moved away gives way to the whole category
- **GIVEN** the page of Dev narrowed to Java & Spring
- **WHEN** a sync moves Java & Spring under Tech
- **THEN** « Tout » is selected and the items left in Dev are listed

#### Scenario: The subcategories are readable on the header
- **GIVEN** the page of Dev narrowed to Java & Spring
- **WHEN** its header is shown in each colour of the palette, and in one outside it
- **THEN** the chip chosen is filled with the colour written on the header and written in the colour of the header, the others are outlined in it, each text with a contrast of 4.5:1 at least

#### Scenario: At the accessibility sizes the subcategories are under the header
- **GIVEN** the page of Dev, with twelve subcategories
- **WHEN** it is shown at an accessibility text size
- **THEN** its header has no curves and ends above the subcategories, which wrap on the page in the colours of the theme
