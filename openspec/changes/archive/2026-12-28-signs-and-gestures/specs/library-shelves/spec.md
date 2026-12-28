## MODIFIED Requirements

### Requirement: The library opens on its shelves
The library SHALL open on its shelves, its search in sight until they scroll, in this order: the sync line when it has something to say, the captures to send, the shortcuts, « Tous les éléments » last, « Plonger dans ta mémoire » once an item has a fiche, « Liste de courses », « Catégories », with « Organiser » when there are two categories or more and the plus « Nouvelle catégorie », the roots, « Tout replier » while one is unfolded, then « Types » and « Tags », folded, and the sea once an item has a fiche; without any item the shortcuts read 0, and without any type or carried tag its row is absent (RG-06, RG-131, RG-132, RG-152).

#### Scenario: The shelves are in order and folded
- **GIVEN** a copy with Tech, Dev under it and Cuisine, the type Recette and the tag `helm`, carried by an item that has a fiche
- **WHEN** the library is shown
- **THEN** it reads, in order, « À lire », « En cours », « Épinglés », « À trier », « Tous les éléments », « Plonger dans ta mémoire », « Liste de courses », « Catégories », « Organiser », « Nouvelle catégorie », Cuisine, Tech, « Types » 1, « Tags » 1, « 1 chose dort là-dessous. », « Plonger dans ta mémoire », and neither Dev, Recette nor `helm`

#### Scenario: Without any item the shelves are still there
- **GIVEN** a copy with the category Cuisine, without any item, type nor tag
- **WHEN** the library is shown
- **THEN** the five shortcuts and Cuisine read 0, and neither « Plonger dans ta mémoire », « Types » nor « Tags » is shown

#### Scenario: « Plonger dans ta mémoire » comes with the first fiche
- **GIVEN** a copy whose two items are pending
- **WHEN** the library is shown, then a sync brings the fiche of one of them, and the row « Plonger dans ta mémoire » is pressed
- **THEN** the row was absent, then there without any number, and « Plonger » is shown over the shelves

## ADDED Requirements

### Requirement: The types are listed under their row, which has a plus
« Types » SHALL show the number of content types of the copy, read « 7 types », and, unfolded, list each by name with its number of items, zero included. While it is unfolded, a plus read « Nouveau type » SHALL stand on its line, drawn as the one of « Catégories », and open the creation of a type; it is a button of its own, of 44 points at least, that neither folds nor unfolds the line. It MUST NOT come where the arrow is, nor move the name, the number or the arrow: a second touch at the same place folds the line (RG-57, RG-72, ADR-0022).

#### Scenario: Types are listed by name with their counts and badge
- **GIVEN** the active type Tuto with two items and the proposed type Guide vidéo with one item
- **WHEN** « Types » is unfolded
- **THEN** it reads « Types » 2, then Guide vidéo 1 with « Proposé », then Tuto 2 without it

#### Scenario: The plus of Types opens the creation sheet
- **GIVEN** « Types » folded, at a standard text size, then at the largest accessibility size
- **WHEN** it is unfolded, and the plus read « Nouveau type », absent before, pressed
- **THEN** each time the plus was a target of 44 points at least on the line of « Types », with no row « Nouveau type » after the last type, the sheet « Nouveau type » is shown, and « Types » is still unfolded once it is closed

#### Scenario: The line of Types folds beside its plus
- **GIVEN** « Types » unfolded
- **WHEN** its line is touched again
- **THEN** it is folded, the plus is gone, no sheet was opened, and the place of its name, its number and its arrow was the same in both states

### Requirement: Every shelf has its gestures, and a plus creates a category
Every category, type and tag SHALL offer its gestures (`classification-actions`) by a long press, which neither unfolds nor opens it; the menu « ⋯ » of its list has them too (`library`), and no line of the shelves explains the long press. Beside « Organiser », or alone, a plus read « Nouvelle catégorie » SHALL open the card of a new root, at every text size (RG-56, RG-72, RG-74).

#### Scenario: A category that unfolds keeps its gestures
- **GIVEN** Dev, folded, with the subcategory Java & Spring, and Cuisine
- **WHEN** the actions of Dev are read, and « Modifier… » chosen
- **THEN** they are those of `classification-actions`, the card of Dev is shown, and Dev is still folded once it is closed

#### Scenario: No line explains the long press
- **GIVEN** a copy holding a category, a type and a carried tag
- **WHEN** the library is shown, « Types » and « Tags » unfolded
- **THEN** no text of the shelves speaks of a long press, and each of the three still offers its gestures

#### Scenario: Nouvelle catégorie opens the creation sheet
- **GIVEN** a copy without any category, at a standard text size, then at the largest accessibility size
- **WHEN** the plus read « Nouvelle catégorie », on the line of « Catégories », is pressed
- **THEN** each time it is a target of 44 points at least, the card « Nouvelle catégorie » is shown with « Premier niveau » chosen, and there is no row « Nouvelle catégorie »

## REMOVED Requirements

### Requirement: Types are listed under their row
**Reason**: the last row « Nouveau type » was far from the word « Types » once the list is long, and unlike the plus of « Catégories » (validated by Ghislain, 28 December 2026).
**Migration**: « The types are listed under their row, which has a plus » keeps the rest as it was, with its other scenario.

### Requirement: The shelves say where their gestures are and how to create a category
**Reason**: every gesture of a long press now has a visible button, the menu « ⋯ » of the list; the grey line that explained the long press has nothing left to explain (validated by Ghislain, 28 December 2026).
**Migration**: « Every shelf has its gestures, and a plus creates a category » keeps the rest as it was, with its other scenarios.
