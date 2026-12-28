# library-shelves Specification

## Purpose
The first screen of the library, its shelves: what waits to be sent, the shortcuts by reading status, the tree of categories that unfolds, folds again at once and receives a new category, the types and the tags, read from the local copy only, with the search of the whole copy and the management gestures. Touching one opens its list (`library`); a tile grows into its page (`card-opening`) while its neighbours make room. A fast scroll stretches the shelves, and they end in a sea that leads to « Plonger ».

Terms used below: **the copy** is the app's local copy (`offline-cache`); a **shortcut** is one of « À lire », « En cours », « Épinglés », « À trier » and « Tous les éléments »; a category is **folded** when those under it are not shown. Every scenario runs in jest on a real SQLite copy filled by fake sync pages.

## Requirements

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

### Requirement: Touching a shelf opens its list
« Tout <name> », a category without subcategory, a type and a tag SHALL open the list of it alone, without any filter nor search, whatever the library was showing; a category includes its subcategories (RG-51, RG-96, RG-131).

#### Scenario: Tout opens the whole category
- **GIVEN** items in Dev, in Dev › Java & Spring and in Cuisine, and Dev unfolded
- **WHEN** « Tout Dev » is pressed
- **THEN** the page of Dev lists the first two items

#### Scenario: A category without subcategory opens at once
- **GIVEN** an item in Cuisine, without subcategory
- **WHEN** Cuisine is touched
- **THEN** its page is shown with the item, and Cuisine carries no arrow on the shelves

#### Scenario: A type opens its list
- **GIVEN** items of the types Recette and Tuto, and « Types » unfolded
- **WHEN** Recette is touched
- **THEN** the list « Recette » holds the recipes only

#### Scenario: A tag opens its list, leaving the one before
- **GIVEN** an item opened from the page of Dev, filtered on Épinglés, then the user back on the shelves, and items tagged `helm`
- **WHEN** `helm` is touched
- **THEN** the list « helm » holds every item tagged `helm`, and going back shows the shelves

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

### Requirement: A proposal is told, folded or not
A proposed category or type SHALL carry « Proposée » or « Proposé »; a folded category that is not itself a proposal and holds some below it SHALL carry their number, « 1 proposée », « 2 proposées », and « Types », folded, « 1 proposé », « 2 proposés » (RG-53, RG-57, RG-73).

#### Scenario: A proposal carries its badge
- **GIVEN** the root Infra & DevOps and its proposed subcategory Kubernetes
- **WHEN** Infra & DevOps is unfolded
- **THEN** « Proposée » is shown on Kubernetes only, and nothing on Infra & DevOps

#### Scenario: A folded category tells the proposals it holds
- **GIVEN** Tech, Infra & DevOps under it and, under that one, the proposed Kubernetes and Helm
- **WHEN** the library is shown, Tech unfolded, then Infra & DevOps unfolded
- **THEN** « 2 proposées » is on Tech, then on Infra & DevOps only, then on none, and each label read by VoiceOver says it

#### Scenario: Types tells the proposals it holds while folded
- **GIVEN** the active type Tuto and the proposed type Guide vidéo
- **WHEN** the library is shown, then « Types » unfolded
- **THEN** « 1 proposé » is on « Types », then « Proposé » on Guide vidéo only

### Requirement: Tags are listed under their row with their numbers
« Tags » SHALL show the number of tags carried by at least one item, read « 5 tags », and, unfolded, show each of them by name with its number written; a tag carried by no item MUST NOT be shown nor counted (RG-58, RG-74).

#### Scenario: A tag carried by no item is not shown
- **GIVEN** the tag `kubernetes` carried by one item and the tag `vinaigre` carried by none
- **WHEN** « Tags » is unfolded
- **THEN** « Tags » reads 1, `kubernetes` is shown and `vinaigre` is not

#### Scenario: The number of a tag is written beside it
- **GIVEN** the tags `nas` on 1 item, `helm` on 3 and `kubernetes` on 6
- **WHEN** « Tags » is unfolded
- **THEN** it shows, in order, « helm 3 », « kubernetes 6 » and « nas 1 », each a target of 44 points read with its number

#### Scenario: Without any carried tag there is no Tags row
- **GIVEN** a copy whose only tag is carried by no item
- **WHEN** the library is shown
- **THEN** no « Tags » is shown

### Requirement: The search of the shelves covers the whole library
While a search is typed on the shelves, its results in the whole copy SHALL take their place, as the rows of a list without bands, with « Filtrer », the active filters and the number found; emptied, blank or cancelled, it SHALL give way to the shelves as they were, and its filters with it. What it did not find, the whole library or the results of a search left, MUST NOT be shown meanwhile (RG-95, RG-96, RG-97).

#### Scenario: Typing on the shelves shows results in their place
- **GIVEN** items titled « Kubernetes en production », in Dev, and « Tarte tatin », in Cuisine
- **WHEN** `kube` is typed on the shelves
- **THEN** only the first is listed, « 1 résultat » is visible, « Catégories » is not, and no request was sent

#### Scenario: Leaving the search shows the shelves as they were
- **GIVEN** Tech unfolded, then `kube` searched and filtered on Épinglés
- **WHEN** the search is emptied, then `kube` typed again
- **THEN** the shelves were shown with Tech unfolded, and the results come without any filter

#### Scenario: A search shows nothing it did not find
- **GIVEN** « Tous les éléments » opened before, then `tarte` searched and left, and a copy slow to answer
- **WHEN** `tarte`, then `kube`, are typed
- **THEN** no item is listed until the copy answers, then only those found

#### Scenario: The results of the shelves are filtered
- **GIVEN** a recipe and a tutorial holding `levain`, both pinned, and a recipe holding it that is not
- **WHEN** `levain` is typed on the shelves, and Recette and Épinglés are chosen by « Filtrer »
- **THEN** only the pinned recipe is listed, and « Recette » and « Épinglés » are written above it

### Requirement: The shelves show the captures to send first
While captures wait to be sent, the shelves SHALL show the « À envoyer » block (`capture-screen`) above the shortcuts; a search hides it, and a capture to send MUST NOT be in a list, a result nor a count (RG-06, RG-96).

#### Scenario: The block is above the shortcuts
- **GIVEN** a copy with two items and a link captured without network
- **WHEN** the library is shown
- **THEN** « À envoyer · 1 » is visible above « À lire », and « Tous les éléments » reads 2

#### Scenario: A search hides the block and does not find the capture
- **GIVEN** a note `levain` captured without network
- **WHEN** `levain` is searched on the shelves
- **THEN** « À envoyer » is not visible and no result is listed

#### Scenario: A list does not show the block
- **GIVEN** a link captured without network
- **WHEN** « À lire » is opened
- **THEN** « À envoyer » is not visible

### Requirement: The shelves follow the copy, online or not
The shelves SHALL read the local copy only, never the server, show what a sync changed once it has applied it, and keep showing the copy offline; pulling them SHALL request one sync (RG-97, ADR-0018, ADR-0035).

#### Scenario: A sync updates the shelves
- **GIVEN** the shelves showing Cuisine, with « Tags » unfolded
- **WHEN** a sync answers Cuisine renamed Recettes and a new tag `pain` carried by a new item to read
- **THEN** they show Recettes instead of Cuisine, `pain` 1, and one more in « À lire » and « Tous les éléments »

#### Scenario: Offline the shelves show the copy
- **GIVEN** a copy holding Cuisine, and the state offline
- **WHEN** the library is shown
- **THEN** Cuisine is listed and the sync line reads « Hors ligne » with the date of the copy

#### Scenario: Pulling the shelves requests a sync
- **GIVEN** a server that does not answer
- **WHEN** the shelves are pulled
- **THEN** one sync is requested, and the indicator is gone after one second

### Requirement: The library leads to the shopping list
Under « Tous les éléments », the library SHALL show one row « Liste de courses » with the number of rows left to buy, always there, opening the list; the number SHALL be absent while the list was never received (RG-109, RG-131).

#### Scenario: The row counts what is left to buy
- **GIVEN** a list with oignon of two recipes, lait de coco, and « café » ticked
- **WHEN** the library is shown, then the row pressed
- **THEN** it read « Liste de courses » 2, after « Tous les éléments » and before « Catégories », and the list is open

#### Scenario: The row is there for an empty list
- **GIVEN** an empty list
- **WHEN** the library is shown
- **THEN** the row reads « Liste de courses » 0

#### Scenario: A list never received has no number
- **GIVEN** a copy that never received the list
- **WHEN** the library is shown
- **THEN** the row reads « Liste de courses » without a number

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

### Requirement: The curves of the tiles glide with the scroll
While the shelves scroll, the curves of a tile SHALL glide in it by 6 % of the scroll, 52 points at most, always covering the tile, and be at their place when the shelves are at their top. They MUST NOT move by themselves, nor at all with reduced motion.

#### Scenario: The curves glide by a small share of the scroll
- **GIVEN** the shelves at their top
- **WHEN** they are scrolled by 200 points, then back to their top
- **THEN** the curves of the first tiles moved by 12 points, then are at their place, and the tiles followed the scroll as any row

#### Scenario: The curves cover the tile all along
- **GIVEN** the highest tile, on the narrowest and the widest iPhone
- **WHEN** it crosses the whole screen
- **THEN** its curves cover it at each moment, and do not move any more once it is out of sight

#### Scenario: The curves are still with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** the shelves are scrolled
- **THEN** the curves keep their place in each tile

### Requirement: The neighbours of a tile make room
When a page grows from a tile, the tile beside it SHALL slide away to its side, the lines above go up and those below down, with what they unfold, the nearest by some 30 points and the others by less, fading to a quarter, in 460 ms. The tile touched SHALL keep its place, wherever a sync puts it while its page is open. All SHALL come back as the shelves do, and be at their place and whole whenever the shelves are what the user can touch. Nothing SHALL move with reduced motion, nor when a tile unfolds (RG-131, ADR-0051).

#### Scenario: The neighbours part as a tile opens
- **GIVEN** three lines of two tiles
- **WHEN** the left tile of the second line, a category without subcategory, is touched
- **THEN** the tile beside it goes to the right, the first line up, the third down, all fading, and the tile touched does not move

#### Scenario: The neighbours come back with the shelves
- **GIVEN** the page opened from that tile
- **WHEN** the user starts to go back
- **THEN** each neighbour comes back to its place, whole, before the return is over

#### Scenario: The tile touched keeps its place when a sync puts another one before it
- **GIVEN** the page opened from a tile, and a sync that brings a category shown before it
- **WHEN** the user starts to go back
- **THEN** the tile touched is whole and at its place, and its neighbours of now come back to theirs

#### Scenario: The neighbours are never left apart
- **GIVEN** a tile whose page does not open, and a page left without iOS telling of any movement
- **WHEN** a second has passed, and the shelves are shown
- **THEN** every tile is at its place, whole

#### Scenario: A tile that unfolds moves no neighbour
- **WHEN** a tile with subcategories is touched, twice
- **THEN** no other tile is given a movement

#### Scenario: The neighbours stay still with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** a tile opens its page
- **THEN** no tile moves nor fades

### Requirement: The numbers of the tiles roll
The number of items of a tile SHALL roll from 0 the first time the tiles are seen, each tile a little after the one before, and from its last value when it changes. It MUST NOT roll again when the shelves come back, after a search or from another screen (RG-131, ADR-0051).

#### Scenario: The numbers roll when the tiles first come
- **GIVEN** Cuisine with 12 items and Maison with 3
- **WHEN** Aujourd'hui is read for five seconds, then the library is shown for the first time
- **THEN** both numbers start from 0 then and end at 12 and 3, that of Maison after that of Cuisine, and VoiceOver reads 12 and 3 from the first image

#### Scenario: The numbers roll when the copy answers late
- **GIVEN** a copy that has not answered yet
- **WHEN** the library is shown, then the copy answers
- **THEN** the numbers of the tiles roll from 0 as these come

#### Scenario: The numbers are there when the shelves come back
- **GIVEN** the tiles whose numbers have rolled
- **WHEN** a text is searched, then erased
- **THEN** each number is there at once

#### Scenario: A number rolls when a sync changes it
- **GIVEN** Cuisine with 12 items on the shelves
- **WHEN** a sync brings a thirteenth
- **THEN** its units roll from 2 to 3, and its tens do not move

### Requirement: The shelves are stretched by a fast scroll
While the shelves are scrolled fast, their blocks SHALL spread by a part of the speed, 34 points at most for each, so that the room between two of them grows and none ever goes over another, and be at their place again within half a second once the scroll stops. Nothing SHALL move at rest, out of sight, over the results of a search, when the list is pulled below its top, nor with reduced motion (ADR-0051).

#### Scenario: The blocks spread and never overlap
- **GIVEN** the shelves with six lines of tiles, one of them unfolded
- **WHEN** they are thrown down, then up, at 3 000 points a second
- **THEN** at each image each block in sight is moved by 34 points at most, and by no less than the one above it

#### Scenario: The blocks are back once the scroll stops
- **GIVEN** the shelves thrown at 3 000 points a second
- **WHEN** the finger stops them, and half a second goes by
- **THEN** every block is at its place, and nothing is written any more

#### Scenario: A slow scroll does not spread them
- **WHEN** the shelves are scrolled by 60 points in a second
- **THEN** no block is moved by more than a point

#### Scenario: A jump of the list does not spread them
- **GIVEN** a text searched, whose results are scrolled by 2 000 points
- **WHEN** it is erased, and the list goes back to its top at once
- **THEN** no block leaves its place

#### Scenario: The results of a search are not stretched
- **GIVEN** a text searched, whose results are scrolled
- **WHEN** they are thrown back to their top
- **THEN** the line of the sync above them does not leave its place

#### Scenario: A line spreads and makes room at once
- **GIVEN** the shelves that come back together after a throw
- **WHEN** a tile opens its page
- **THEN** the lines around go to the place they make room at, and the tile touched to its own

#### Scenario: The shelves are one block with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** they are thrown at 3 000 points a second
- **THEN** no block leaves its place

### Requirement: The library ends in the sea
Once « Plonger » has something to show, a sea SHALL come after the last shelf, with the number of items of the library, « 347 choses dorment là-dessous. », and a button that opens « Plonger » (RG-152). Its three waves SHALL rise to their place as the end of the shelves comes in, and its water go on under all that is below. It MUST NOT be there without any fiche, nor while a text is searched. With reduced motion all of it SHALL be at its place at once.

#### Scenario: The sea comes with the first fiche
- **GIVEN** a copy whose two items are pending
- **WHEN** the library is shown, then a sync brings the fiche of one of them
- **THEN** there was no sea, then there is one after the last shelf, that says « 2 choses dorment là-dessous. »

#### Scenario: One item sleeps alone
- **GIVEN** a copy with one item, which has its fiche
- **WHEN** the library is shown
- **THEN** the sea says « 1 chose dort là-dessous. »

#### Scenario: The sea leads to « Plonger »
- **WHEN** the button of the sea is pressed
- **THEN** « Plonger » is shown over the shelves

#### Scenario: No sea under the results of a search
- **GIVEN** a library that has its sea
- **WHEN** a text is searched, then erased
- **THEN** the sea is not there, then is there again

#### Scenario: The waves rise with the end of the shelves
- **GIVEN** the sea below the window
- **WHEN** the shelves are scrolled until it is whole, then back
- **THEN** the far, the middle and the near wave go from 160, 110 and 60 points below their place to their place, then back

#### Scenario: Its number rolls when it is reached
- **GIVEN** 347 items
- **WHEN** the shelves are scrolled to the sentence, back to the top, then to the sentence again, and once more after a search
- **THEN** the number is at 0 until then, rolls to 347, and does not roll again

#### Scenario: What is written on the sea is readable
- **WHEN** the sea is shown in the light and in the dark theme
- **THEN** its sentence has a contrast of 4.5:1 at least on the water

#### Scenario: The sea is still with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** the shelves are scrolled to their end
- **THEN** the waves and the mascot are at their place all along, and the number is whole

#### Scenario: At the accessibility text sizes the sea keeps its words
- **GIVEN** an accessibility text size
- **WHEN** the end of the shelves is shown
- **THEN** the sentence and the button are whole, without the mascot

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
