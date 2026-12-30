# Spec delta: ink-relief

## MODIFIED Requirements

### Requirement: Three levels of ink raise what opens on a page
A surface that opens something on a page, or that holds rows together on it, SHALL cast a shadow of one of three levels: a **row** (a group of rows, those of « Courses » included, an access, a tile under the edition, the last row of a band), a **card** (an item of Aujourd'hui, the tile of a category, a previous morning, the card in front of a pile, that of the review or of « À lire », and the next one behind it), and what is **held** (the copy dragged in « Organiser », the card in front of a pile under a finger). Each level SHALL reach further below and be softer than the one before, in both themes, in the ink of the text in light and in black in dark; its edge or its lighter surface SHALL still tell the surface apart. A line written on the page, a form (Réglages and the pages of « Ta veille » included), a sheet, a control on glass, the row of categories, the edge of a pile and a card of « Plonger » MUST stay flat (ADR-0051, ADR-0057).

#### Scenario: The three levels are told apart in both themes
- **WHEN** the three levels are compared, in light then in dark
- **THEN** each one goes further below its surface and is softer than the one before, and none is the colour of the page

#### Scenario: What opens on a page is raised at its level
- **GIVEN** an item in progress, items to read, an item that comes back up, a library of nine categories, followed news, past mornings and a shopping list
- **WHEN** Aujourd'hui, the shelves, « Nouvelles suivies », « Matins précédents », then « Courses » are shown
- **THEN** the cards, the tiles and the previous mornings are at the level of a card, and the accesses and the groups of rows at the level of a row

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
