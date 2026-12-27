## MODIFIED Requirements

### Requirement: Three levels of ink raise what opens on a page
A surface that opens something on a page, or that holds rows together on it, SHALL cast a shadow of one of three levels: a **row** (a group of rows, those of « Courses » included, an access, a tile under the edition, the last row of a band), a **card** (an item of Aujourd'hui, the tile of a category, the card in front of a pile, that of the review or of « À lire », and the next one behind it), and what is **held** (the copy dragged in « Organiser », the card in front of a pile under a finger). Each level SHALL reach further below and be softer than the one before, in both themes, in the ink of the text in light and in black in dark; its edge or its lighter surface SHALL still tell the surface apart. A line written on the page, a form (Réglages and the pages of « Ta veille » included), a sheet, a control on glass, the row of categories, the edge of a pile and a card of « Plonger » MUST stay flat (ADR-0051, ADR-0057).

#### Scenario: The three levels are told apart in both themes
- **WHEN** the three levels are compared, in light then in dark
- **THEN** each one goes further below its surface and is softer than the one before, and none is the colour of the page

#### Scenario: What opens on a page is raised at its level
- **GIVEN** an item in progress, items to read, an item that comes back up, a library of nine categories, followed news, past mornings and a shopping list
- **WHEN** Aujourd'hui, the shelves, « Nouvelles suivies », « Matins précédents », then « Courses » are shown
- **THEN** the cards and the tiles are at the level of a card, and the accesses and the groups of rows at the level of a row

#### Scenario: The copy that is dragged is held
- **WHEN** a category is dragged in « Organiser »
- **THEN** its copy is at the level of what is held, and the list under it does not change

#### Scenario: What is flat stays flat
- **WHEN** the events of the edition, a sheet, Réglages, the row of categories, the edge of the pile and « Plonger » are shown
- **THEN** none of them casts a shadow

#### Scenario: The cards of the review are raised
- **GIVEN** a review of three items, with one of them passed
- **WHEN** it is shown in both themes
- **THEN** the card in front and the next one are at the level of a card

### Requirement: What is pressed goes down one level
While a finger holds it, a card SHALL have the shadow of a row, and a row SHALL have none; each SHALL have its own again once let go. The card in front of a pile, which the finger lifts instead of pressing, SHALL go up to the level of what is held, and back. A shadow MUST NOT be animated itself, with or without reduced motion: it changes at once, or, for that card, the deeper one comes by its opacity alone (ADR-0051).

#### Scenario: A held card goes down one level
- **WHEN** a finger holds the card of « Reprendre la lecture » and an access of the shelves, then lets each go
- **THEN** the card has the shadow of a row and the access none, then each its own again, and the shadow follows the card: as it gives way, nothing of the page shows between the two

#### Scenario: A shadow is never animated
- **WHEN** a raised control is pressed and let go
- **THEN** the only thing given to the engine of the movements for it is its size

#### Scenario: A swiped card keeps its shadow
- **WHEN** the card of « Reprendre la lecture » is swiped to the side, then comes back
- **THEN** its shadow stays around the place of the card, which the colour of the action fills

#### Scenario: The card of the review goes up under the finger
- **WHEN** a finger holds the card in front, then lets it go
- **THEN** the shadow of what is held came by its opacity, then went, neither of the two shadows changing by itself

### Requirement: Relief has a limit
A surface SHALL cast one shadow, in one layer; the card in front of a pile SHALL have two, that of a card and that of what is held, seen together only while a finger holds it. In a list of items, only the last row of a band SHALL cast one, whatever the number of rows, and it MUST NOT fall on the row above it. No other list SHALL raise its rows one by one (RG-131).

#### Scenario: Each surface casts one shadow
- **WHEN** Aujourd'hui and the shelves are shown with all their blocks
- **THEN** no surface has more than one shadow in sight, and there is no more than one for each card, tile, access and group

#### Scenario: A long list casts one shadow a band
- **GIVEN** a list of sixty items in three bands
- **WHEN** all its rows are drawn
- **THEN** three of them cast a shadow, the last one of each band, and what it casts starts under the row above it
