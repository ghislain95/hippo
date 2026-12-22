# library-shelves Specification

## Purpose
The first screen of the library, its shelves: what waits to be sent, the shortcuts by reading status, the tree of categories that unfolds, the types and the tags, read from the local copy only, with the search of the whole copy and the management gestures. Touching one opens its list (`library`).

Terms used below: **the copy** is the app's local copy (`offline-cache`); a **shortcut** is one of « À lire », « En cours », « Épinglés », « À trier » and « Tous les éléments »; a category is **folded** when those under it are not shown. Every scenario runs in jest on a real SQLite copy filled by fake sync pages.

## Requirements

### Requirement: The library opens on its shelves
The library SHALL open on its shelves, its search in sight until they scroll, in this order: the sync line, the captures to send, the shortcuts, « Liste de courses », « Catégories », with « Organiser » when there are two categories or more, the roots and « Nouvelle catégorie », then « Types » and « Tags », folded; without any item the shortcuts read 0, and without any type or carried tag its row is absent (RG-06, RG-131, RG-132).

#### Scenario: The shelves are in order and folded
- **GIVEN** a copy with Tech, Dev under it and Cuisine, the type Recette and the tag `helm`, carried by an item
- **WHEN** the library is shown
- **THEN** it reads, in order, « À jour », « À lire », « En cours », « Épinglés », « À trier », « Tous les éléments », « Liste de courses », « Catégories », « Organiser », Cuisine, Tech, « Nouvelle catégorie », « Types » 1, « Tags » 1, and neither Dev, Recette nor `helm`

#### Scenario: Without any item the shelves are still there
- **GIVEN** a copy with the category Cuisine, without any item, type nor tag
- **WHEN** the library is shown
- **THEN** the five shortcuts and Cuisine read 0, and neither « Types » nor « Tags » is shown

### Requirement: A shortcut counts what its list holds
Each shortcut SHALL show the number of items its list holds, private and pending ones included, and open that list: « À lire » every item never opened, with or without a fiche; « À trier » every item without category (RG-11, RG-13, RG-75, RG-96, RG-131).

#### Scenario: Each number is that of its list
- **GIVEN** items to read with and without fiche, in progress, read, pinned, private, failed, pending and without category
- **WHEN** each shortcut is read, then opened
- **THEN** its number is that of the items listed once its list is scrolled to its end

#### Scenario: A shortcut is one button, on its own line at the accessibility sizes
- **GIVEN** 12 items to read
- **WHEN** the shelves are shown at a standard text size, then at an accessibility size
- **THEN** « À lire » is one button of 44 points at least read « À lire, 12 éléments », beside the three others, then above them

### Requirement: Categories are folded and unfold in place
A category with subcategories SHALL carry an arrow and say to VoiceOver whether it is unfolded. Touching it SHALL show under it « Tout <name> », then those directly under it, or hide them, without moving the touched row nor opening a list. Several can be unfolded; a category folds with what it holds and is found again as it was (RG-51, RG-131).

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

### Requirement: Unfolded categories last while the app runs
Every category, « Types » and « Tags » SHALL be folded when the app starts and keep their state while it runs, whatever is opened meanwhile; « Tout replier », shown while a category is unfolded, SHALL fold them all (RG-131).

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
- **GIVEN** Tech unfolded on Dev
- **WHEN** it is shown at a standard text size, then iOS is set to its largest accessibility size
- **THEN** Dev is set in further than Tech each time, by less at the accessibility size

#### Scenario: The unfolded tree follows the order of the user
- **GIVEN** the roots Tech and Cuisine arranged in that order, a root Actus created since, and Dev and Cloud, never arranged, under Tech
- **WHEN** Tech is unfolded
- **THEN** the categories read, in order, Tech, « Tout Tech », Cloud, Dev, Cuisine, Actus

### Requirement: A row of the shelves leaves its name its room
At the accessibility text sizes a row SHALL give its name the whole line: no empty room for an arrow it has not, its number under the name when both do not fit on a line, and its badge on a line of its own. At the standard sizes the numbers SHALL stay under each other (RG-131).

#### Scenario: At the accessibility sizes a name has the whole line
- **GIVEN** Cuisine, without subcategory, and the proposed Tech with Dev under it
- **WHEN** the shelves are shown at a standard text size, then at an accessibility size
- **THEN** Cuisine keeps the room of an arrow only at the first, and at the second the number can go under each name and « Proposée » has its own line under Tech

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

### Requirement: Types are listed under their row
« Types » SHALL show the number of content types of the copy, read « 7 types », and, unfolded, list each by name with its number of items, zero included, then « Nouveau type », which opens the creation of a type (RG-57, RG-72, ADR-0022).

#### Scenario: Types are listed by name with their counts and badge
- **GIVEN** the active type Tuto with two items and the proposed type Guide vidéo with one item
- **WHEN** « Types » is unfolded
- **THEN** it reads « Types » 2, then Guide vidéo 1 with « Proposé », then Tuto 2 without it

#### Scenario: Nouveau type comes last and opens the creation sheet
- **GIVEN** « Types » folded, then unfolded
- **WHEN** « Nouveau type », absent before, is pressed
- **THEN** it is after the last type, and the sheet « Nouveau type » is shown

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

### Requirement: The shelves say where their gestures are and how to create a category
Every category, type and tag SHALL offer its gestures (`classification-actions`) by a long press, which neither unfolds nor opens it. « Nouvelle catégorie », last of the categories, SHALL open the creation of a root; below the content, « Appui long sur une catégorie, un type ou un tag pour le gérer. » is shown as soon as there is one (RG-56, RG-72, RG-74).

#### Scenario: A category that unfolds keeps its gestures
- **GIVEN** Dev, folded, with the subcategory Java & Spring, and Cuisine
- **WHEN** the actions of Dev are read, and « Modifier… » chosen
- **THEN** they are those of `classification-actions`, the sheet « Modifier » is shown, and Dev is still folded once it is closed

#### Scenario: The help line is shown below the content
- **GIVEN** a copy holding one category, then one holding nothing
- **WHEN** the library is shown
- **THEN** « Appui long sur une catégorie, un type ou un tag pour le gérer. » is below the categories, types and tags, then absent

#### Scenario: Nouvelle catégorie opens the creation sheet
- **GIVEN** a copy without any category
- **WHEN** « Nouvelle catégorie » is pressed
- **THEN** the sheet « Nouvelle catégorie » is shown, with « Catégorie racine » selected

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
