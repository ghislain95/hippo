## ADDED Requirements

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
- **THEN** they read line by line, from left to right, in that order, followed by « Nouvelle catégorie »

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

### Requirement: The curves of the tiles glide with the scroll
While the shelves scroll, the curves of a tile SHALL glide in it by a small fixed share of the scroll, 24 points at most, always covering the tile, and be at their place when the shelves are at their top. They MUST NOT move by themselves, nor at all with reduced motion.

#### Scenario: The curves glide by a small share of the scroll
- **GIVEN** the shelves at their top
- **WHEN** they are scrolled by 200 points, then back to their top
- **THEN** the curves of the first tiles moved by 4 points, then are at their place, and the tiles followed the scroll as any row

#### Scenario: The curves cover the tile all along
- **GIVEN** the highest tile, on the narrowest and the widest iPhone
- **WHEN** it crosses the whole screen
- **THEN** its curves cover it at each moment, and do not move any more once it is out of sight

#### Scenario: The curves are still with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** the shelves are scrolled
- **THEN** the curves keep their place in each tile

## MODIFIED Requirements

### Requirement: A shortcut counts what its list holds
Each shortcut SHALL show the number of items its list holds, private and pending ones included, and open that list: « À lire » every item never opened, with or without a fiche; « À trier » every item without category. Their names MUST NOT be cut in the middle of a word: the four SHALL stand on one line where each name has its room, two by two otherwise (RG-11, RG-13, RG-75, RG-96, RG-131).

#### Scenario: Each number is that of its list
- **GIVEN** items to read with and without fiche, in progress, read, pinned, private, failed, pending and without category
- **WHEN** each shortcut is read, then opened
- **THEN** its number is that of the items listed once its list is scrolled to its end

#### Scenario: A shortcut is one button, on its own line at the accessibility sizes
- **GIVEN** 12 items to read
- **WHEN** the shelves are shown at a standard text size, then at an accessibility size
- **THEN** « À lire » is one button of 44 points at least read « À lire, 12 éléments », beside the three others, then above them

#### Scenario: The shortcuts stand two by two when a name has no room
- **WHEN** the shelves are laid out 320, 375, 402 and 440 points wide, at the standard text size, then at 1.235 and 1.353 times it
- **THEN** the shortcuts keep their order, two by line at each size on 320, four then two and two on 375, four, four and two on 402, and four at each size on 440

### Requirement: Categories are folded and unfold in place
A category with subcategories SHALL carry an arrow and say to VoiceOver whether it is unfolded. Touching it SHALL show under it « Tout <name> », then those directly under it, or hide them, without moving what was touched nor opening a list; what a tile unfolds SHALL come right under its line, edged with its colour, and when both tiles of a line are unfolded, one after the other in their order. Several can be unfolded; a category folds with what it holds and is found again as it was (RG-51, RG-131).

#### Scenario: Touching a category unfolds it in place
- **GIVEN** Tech, Dev under it, and Cuisine, all folded
- **WHEN** Tech is touched, then touched again
- **THEN** it is said unfolded and followed by « Tout Tech » and Dev, then folded and followed by « Nouvelle catégorie »; no list was opened, and the screen was sent no scroll command

#### Scenario: Nothing above the touched row changes
- **GIVEN** Cuisine and Tech, with Dev under it, all folded
- **WHEN** Tech is unfolded, the first one to be
- **THEN** « Tout replier » appears in the heading « Catégories », whose height is the same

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

### Requirement: The tree has its order, its counts and its setting in
The shelves SHALL list the roots and, once unfolded, those under a category, at every level, in the order of the user: those arranged first, as arranged, then the others by name, each with the number of the copy's items in it and below it, private items included, an empty category included. A category SHALL be set in further than its parent down to the fifth level, and no further beyond, by a smaller step at the accessibility text sizes, and VoiceOver SHALL read the path above it (RG-11, RG-50, RG-51, RG-132).

#### Scenario: The unfolded tree lists its levels by name with their counts
- **GIVEN** Dev, its subcategories Java & Spring and Bases de données, and Cuisine, with one item in Dev, two in Java & Spring and one in Cuisine
- **WHEN** Dev is unfolded
- **THEN** it reads, in order, Cuisine 1, Dev 3, « Tout Dev » 3, Bases de données 0, Java & Spring 2

#### Scenario: Private items are counted
- **GIVEN** a root Ménage with one private item
- **WHEN** the library is shown
- **THEN** Ménage reads 1

#### Scenario: A subcategory whose root is not in the copy is listed among the roots
- **GIVEN** the subcategory Lille, whose root was removed by a sync
- **WHEN** the library is shown
- **THEN** Lille is listed among the roots, with its count

#### Scenario: A category whose parent is not in the copy keeps those below it
- **GIVEN** Lille, whose parent was removed by a sync, and Vieux-Lille under Lille
- **WHEN** Lille is unfolded among the roots
- **THEN** Vieux-Lille is under it

#### Scenario: A tree of four levels is unfolded in order with its counts
- **GIVEN** Tech, Dev and IA under it, Java & Spring under Dev and Spring Boot under Java & Spring, with one item in each
- **WHEN** Tech, Dev and Java & Spring are unfolded
- **THEN** the categories read, in order, Tech 5, Dev 3, Java & Spring 2, Spring Boot 1, IA 1, each set in further than its parent

#### Scenario: Beyond the fifth level the rows are set in no further
- **GIVEN** seven categories, each under the one before
- **WHEN** they are all unfolded
- **THEN** the rows of the fifth, sixth and seventh start at the same place, and the seventh is read with the path of the six above it

#### Scenario: At an accessibility text size the rows are set in by a smaller step
- **GIVEN** Tech unfolded on Dev, itself unfolded on Java & Spring
- **WHEN** it is shown at a standard text size, then iOS is set to its largest accessibility size
- **THEN** Java & Spring is set in further than Dev each time, by less at the accessibility size

#### Scenario: The unfolded tree follows the order of the user
- **GIVEN** the roots Tech and Cuisine arranged in that order, a root Actus created since, and Dev and Cloud, never arranged, under Tech
- **WHEN** Tech is unfolded, two tiles standing side by side, then one by line
- **THEN** the categories read, in order, Tech, Cuisine, « Tout Tech », Cloud, Dev, Actus, then Tech, « Tout Tech », Cloud, Dev, Cuisine, Actus

### Requirement: A row of the shelves leaves its name its room
At the accessibility text sizes a row SHALL give its name the whole line: no empty room for an arrow it has not, its number under the name when both do not fit on a line, and its badge on a line of its own. At the standard sizes the numbers of the rows SHALL stay under each other (RG-131).

#### Scenario: At the accessibility sizes a name has the whole line
- **GIVEN** Tech unfolded on Cloud, without subcategory, and on the proposed Dev, with Java & Spring under it
- **WHEN** the shelves are shown at a standard text size, then at an accessibility size
- **THEN** Cloud keeps the room of an arrow only at the first, and at the second the number can go under each name and « Proposée » has its own line under Dev
