## ADDED Requirements

### Requirement: A category just created lands where it lives
When a category is created from the shelves, those above it SHALL be unfolded, the shelves brought to its tile or its row when it is out of sight or under the message that says where it is, and the header of the card SHALL leave the card, shrink and land there, in the colour and with the icon of the category, in less than 600 ms. It SHALL hold nothing: the category is there, read by VoiceOver and answering a touch, before it lands, and it MUST NOT take a touch nor be read. Nothing SHALL fly with reduced motion, nor while a screen reader runs, nor when the place is not seen: during a search, over another screen than the shelves, or when the card was closed before the answer (RG-51, RG-131, RG-132, ADR-0051).

#### Scenario: The header lands on the tile of a new root
- **GIVEN** the shelves with Cuisine and Tech
- **WHEN** the root Jardin is created, green
- **THEN** a green header with its icon goes from where the header of the card was to the tile of Jardin, and is gone 600 ms after; the tile was there from the start

#### Scenario: A subcategory lands on its row
- **GIVEN** the shelves with Tech, Dev under it, folded, below what is in sight
- **WHEN** Rust is created under Dev
- **THEN** Tech and Dev are unfolded, the shelves are brought to the row of Rust, and the header lands on it

#### Scenario: Nothing waits for the landing
- **GIVEN** a header on its way to the tile of Jardin
- **WHEN** the tile of Cuisine is touched
- **THEN** its page opens, and nothing is left of the header

#### Scenario: Nothing flies where the place is not seen
- **GIVEN** in turn iOS set to reduce motion, VoiceOver on, a text searched on the shelves, the page of Voyages, and a card closed before the answer
- **WHEN** a category is created
- **THEN** nothing flies, and the category is at its place once the shelves are shown

## MODIFIED Requirements

### Requirement: The library opens on its shelves
The library SHALL open on its shelves, its search in sight until they scroll, in this order: the sync line when it has something to say, the captures to send, the shortcuts, « Tous les éléments » last, « Plonger dans ta mémoire » once an item has a fiche, « Liste de courses », « Catégories », with « Organiser » when there are two categories or more and the plus « Nouvelle catégorie », the roots, « Tout replier » while one is unfolded, then « Types » and « Tags », folded, the line that says where the gestures are, and the sea once an item has a fiche; without any item the shortcuts read 0, and without any type or carried tag its row is absent (RG-06, RG-131, RG-132, RG-152).

#### Scenario: The shelves are in order and folded
- **GIVEN** a copy with Tech, Dev under it and Cuisine, the type Recette and the tag `helm`, carried by an item that has a fiche
- **WHEN** the library is shown
- **THEN** it reads, in order, « À lire », « En cours », « Épinglés », « À trier », « Tous les éléments », « Plonger dans ta mémoire », « Liste de courses », « Catégories », « Organiser », « Nouvelle catégorie », Cuisine, Tech, « Types » 1, « Tags » 1, the help line, « 1 chose dort là-dessous. », « Plonger dans ta mémoire », and neither Dev, Recette nor `helm`

#### Scenario: Without any item the shelves are still there
- **GIVEN** a copy with the category Cuisine, without any item, type nor tag
- **WHEN** the library is shown
- **THEN** the five shortcuts and Cuisine read 0, and neither « Plonger dans ta mémoire », « Types » nor « Tags » is shown

#### Scenario: « Plonger dans ta mémoire » comes with the first fiche
- **GIVEN** a copy whose two items are pending
- **WHEN** the library is shown, then a sync brings the fiche of one of them, and the row « Plonger dans ta mémoire » is pressed
- **THEN** the row was absent, then there without any number, and « Plonger » is shown over the shelves

### Requirement: Categories are folded and unfold in place
A category with subcategories SHALL carry an arrow and say to VoiceOver whether it is unfolded. Touching it SHALL show under it « Tout <name> », then those directly under it, or hide them, without moving what was touched nor opening a list; what a tile unfolds SHALL come right under its line, edged with its colour, and when both tiles of a line are unfolded, one after the other in their order. Several can be unfolded; a category folds with what it holds and is found again as it was (RG-51, RG-131).

#### Scenario: Touching a category unfolds it in place
- **GIVEN** Tech, Dev under it, and Cuisine, all folded
- **WHEN** Tech is touched, then touched again
- **THEN** it is said unfolded and followed by « Tout Tech » and Dev, then folded, and followed by neither; no list was opened, and the screen was sent no scroll command

#### Scenario: Nothing above the touched row changes
- **GIVEN** Cuisine and Tech, with Dev under it, all folded
- **WHEN** Tech is unfolded, the first one to be
- **THEN** « Tout replier » appears under the categories, and the heading « Catégories » is the same

#### Scenario: A folded category keeps what was unfolded in it
- **GIVEN** Tech, Dev and Java & Spring, each under the one before, Tech and Dev unfolded
- **WHEN** Tech is folded, then unfolded
- **THEN** Java & Spring is shown again under Dev

#### Scenario: The arrow turns at once with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** Tech is unfolded
- **THEN** its arrow points down at once, without animation

#### Scenario: Two tiles of a line unfold one after the other
- **GIVEN** Maison with Ménage under it, Tech with Dev under it, side by side, and Voyages on the next line
- **WHEN** Tech is unfolded, then Maison
- **THEN** it reads, in order, Maison, Tech, « Tout Maison », Ménage, « Tout Tech », Dev, Voyages

#### Scenario: A deep subcategory takes one touch by level
- **GIVEN** five categories, each under the one before, all folded
- **WHEN** the first four are touched in turn, then the fifth
- **THEN** each of the four unfolded in place, and the page of the fifth is shown

### Requirement: Unfolded categories last while the app runs
Every category, « Types » and « Tags » SHALL be folded when the app starts and keep their state while it runs, whatever is opened meanwhile; « Tout replier », right under the categories and shown only while one is unfolded, SHALL fold them all and bring « Catégories » back in sight when it had left it (RG-131).

#### Scenario: The state is kept until the app starts again
- **GIVEN** Tech and « Tags » unfolded
- **WHEN** a list is opened and left, the user goes to Aujourd'hui and back, a sync is applied, then the app starts again
- **THEN** both were still unfolded until then, and are folded after it

#### Scenario: Going back finds the shelves where they were
- **GIVEN** Tech unfolded on Dev, and the shelves scrolled down
- **WHEN** Dev is touched, then the user goes back
- **THEN** the shelves are sent no scroll command

#### Scenario: Tout replier folds every category
- **GIVEN** Tech, Dev under it and Maison unfolded, and « Types » unfolded
- **WHEN** « Tout replier » is pressed, then Tech unfolded
- **THEN** only the roots were shown, « Tout replier » was gone, « Types » stayed unfolded, and Dev is folded

#### Scenario: Tout replier leaves the eye on the categories
- **GIVEN** Tech unfolded on forty subcategories, and the shelves scrolled to « Tout replier », « Catégories » being above the window
- **WHEN** it is pressed, then Tech is unfolded again without scrolling and « Tout replier » pressed
- **THEN** « Catégories » is brought in sight the first time, and the shelves are sent no scroll command the second

### Requirement: The shelves say where their gestures are and how to create a category
Every category, type and tag SHALL offer its gestures (`classification-actions`) by a long press, which neither unfolds nor opens it. Beside « Organiser », or alone, a plus read « Nouvelle catégorie » SHALL open the card of a new root, at every text size; below the content, « Appui long sur une catégorie, un type ou un tag pour le gérer. » is shown as soon as there is one (RG-56, RG-72, RG-74).

#### Scenario: A category that unfolds keeps its gestures
- **GIVEN** Dev, folded, with the subcategory Java & Spring, and Cuisine
- **WHEN** the actions of Dev are read, and « Modifier… » chosen
- **THEN** they are those of `classification-actions`, the card of Dev is shown, and Dev is still folded once it is closed

#### Scenario: The help line is shown below the content
- **GIVEN** a copy holding one category, then one holding nothing
- **WHEN** the library is shown
- **THEN** « Appui long sur une catégorie, un type ou un tag pour le gérer. » is below the categories, types and tags, then absent

#### Scenario: Nouvelle catégorie opens the creation sheet
- **GIVEN** a copy without any category, at a standard text size, then at the largest accessibility size
- **WHEN** the plus read « Nouvelle catégorie », on the line of « Catégories », is pressed
- **THEN** each time it is a target of 44 points at least, the card « Nouvelle catégorie » is shown with « Premier niveau » chosen, and there is no row « Nouvelle catégorie »

### Requirement: The roots are tiles in their colour
At the standard text sizes, the shelves SHALL show each root category as a tile filled with the colour it displays, with its ink pattern, its icon, its whole name, its number of items, its badge and, when it has subcategories, its arrow. Two tiles SHALL stand side by side and have the same size, whatever they count; the last one, alone on its line, SHALL take the whole width. Where two would be too narrow for the text, there SHALL be one by line. At the accessibility text sizes the roots SHALL be rows (RG-51, RG-59, RG-130, RG-131, RG-132).

#### Scenario: A root is a tile in its colour
- **GIVEN** Cuisine, orange, with 13 items, and Maison, ochre, with one
- **WHEN** the library is shown
- **THEN** each is a tile filled with its colour, with its icon, its name and « 13 éléments » or « 1 élément », written in white on the orange and in ink on the ochre

#### Scenario: The size of a tile does not tell its number
- **GIVEN** Cuisine without any item beside Tech with 9999
- **WHEN** the library is shown, then a sync adds 20 items to Cuisine
- **THEN** both tiles have the same width and height, before and after, at the same place

#### Scenario: A tile alone on its line takes the whole width
- **GIVEN** a copy with one category, then with three
- **WHEN** the library is shown
- **THEN** the only tile, then the third one, is as wide as the shelves

#### Scenario: Forty roots keep the order of the user
- **GIVEN** forty roots arranged by the user
- **WHEN** the library is shown
- **THEN** they read line by line, from left to right, in that order

#### Scenario: A long name is written whole
- **GIVEN** a root whose name has 60 characters, beside Cuisine
- **WHEN** the library is shown
- **THEN** the name is not limited to a number of lines, and Cuisine is as high as it

#### Scenario: The number of columns follows the width and the text size
- **WHEN** the shelves are laid out 320, 375, 402 and 440 points wide, at the standard text size, then at 1.235 and 1.353 times it
- **THEN** there is one column at each size on 320, two then one and one on 375, two, two and one on 402, and two at each size on 440

#### Scenario: At the accessibility sizes the roots are rows
- **GIVEN** Tech, with Dev under it, and the proposed Cuisine
- **WHEN** the library is shown at an accessibility text size
- **THEN** each is a row without fill nor pattern, with its icon, its name, its number and its badge, and Tech unfolds in place

#### Scenario: VoiceOver reads a tile as one button
- **GIVEN** Tech with 5 items, hiding two proposals, folded
- **WHEN** its tile is read
- **THEN** it is one button read « Tech, 2 proposées, 5 éléments », said folded, with its gestures as actions, and its icon and its pattern are not read

#### Scenario: What is written on a tile is readable over its curves
- **WHEN** each colour of the palette, and one outside it, fills a tile
- **THEN** its texts have a contrast of 4.5:1 at least on the fill and on the curves
