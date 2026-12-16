## MODIFIED Requirements

### Requirement: The library opens on its shelves
The library SHALL open on its shelves, its search in sight until they scroll, in this order: the sync line, the captures to send, the shortcuts, « Catégories », with « Organiser » when there are two categories or more, the roots and « Nouvelle catégorie », then « Types » and « Tags », folded; without any item the shortcuts read 0, and without any type or carried tag its row is absent (RG-06, RG-131, RG-132).

#### Scenario: The shelves are in order and folded
- **GIVEN** a copy with Tech, Dev under it and Cuisine, the type Recette and the tag `helm`, carried by an item
- **WHEN** the library is shown
- **THEN** it reads, in order, « À jour », « À lire », « En cours », « Épinglés », « À trier », « Tous les éléments », « Catégories », « Organiser », Cuisine, Tech, « Nouvelle catégorie », « Types » 1, « Tags » 1, and neither Dev, Recette nor `helm`

#### Scenario: Without any item the shelves are still there
- **GIVEN** a copy with the category Cuisine, without any item, type nor tag
- **WHEN** the library is shown
- **THEN** the five shortcuts and Cuisine read 0, and neither « Types » nor « Tags » is shown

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
