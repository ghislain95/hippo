# explore Specification

## Purpose
The Explorer tab of the iPhone app: it shows, from the local copy only, how the library is filed (the category tree, the content types and a tag cloud, with their counts and the AI's proposals), opens the library filtered on what is touched, and is where the management gestures are reached.

## Requirements

### Requirement: Explorer shows the category tree with its counts
Explorer SHALL list, from the local copy, the root categories by name, each followed by the categories under it by name, and so on at every level, with the number of the copy's items in it and in every category below it, private items included, an empty category included, and « Proposée » on a proposal. A category SHALL be set in further than its parent down to the fifth level, and no further beyond, by a smaller step at the accessibility text sizes, and VoiceOver SHALL read the path of the categories above it (RG-11, RG-50, RG-51, RG-53, RG-73).

#### Scenario: The tree lists roots and subcategories by name with their counts
- **GIVEN** a copy holding the roots Dev and Cuisine, Dev's subcategories Java & Spring and Bases de données, one item in Dev, two in Java & Spring and one in Cuisine
- **WHEN** Explorer is shown
- **THEN** the categories read, in order, Cuisine 1, Dev 3, Bases de données 0, Java & Spring 2, the last two under Dev

#### Scenario: A proposal carries its badge
- **GIVEN** a copy holding the root Infra & DevOps and its proposed subcategory Kubernetes
- **WHEN** Explorer is shown
- **THEN** « Proposée » is shown on Kubernetes only

#### Scenario: Private items are counted
- **GIVEN** a copy holding a root Ménage with one private item
- **WHEN** Explorer is shown
- **THEN** Ménage counts 1

#### Scenario: A subcategory whose root is not in the copy is listed among the roots
- **GIVEN** a copy holding the subcategory Lille, whose root was removed by a sync
- **WHEN** Explorer is shown
- **THEN** Lille is listed among the roots, with its count

#### Scenario: A tree of four levels is listed in order with its counts
- **GIVEN** a copy holding Tech, Dev and IA under it, Java & Spring under Dev and Spring Boot under Java & Spring, with one item in each
- **WHEN** Explorer is shown
- **THEN** the categories read, in order, Tech 5, Dev 3, Java & Spring 2, Spring Boot 1, IA 1, each set in further than its parent

#### Scenario: Beyond the fifth level the rows are set in no further
- **GIVEN** a copy holding seven categories, each under the one before
- **WHEN** Explorer is shown
- **THEN** the rows of the fifth, sixth and seventh start at the same place, and the seventh is read with the path of the six above it

#### Scenario: At an accessibility text size the rows are set in by a smaller step
- **GIVEN** a copy holding Tech and Dev under it
- **WHEN** Explorer is shown at a standard text size, then iOS is set to its largest accessibility size
- **THEN** Dev is set in further than Tech each time, by less at the accessibility size

#### Scenario: A category whose parent is not in the copy keeps those below it
- **GIVEN** a copy holding Lille, whose parent was removed by a sync, and Vieux-Lille under Lille
- **WHEN** Explorer is shown
- **THEN** Lille is listed among the roots, followed by Vieux-Lille

### Requirement: Explorer shows the content types with their counts
Explorer SHALL list every content type of the copy by name, with the number of the copy's items of that type, and « Proposé » on a proposed type (RG-57, RG-72, ADR-0022).

#### Scenario: Types are listed by name with their counts and badge
- **GIVEN** a copy holding the active type Tuto with two items and the proposed type Guide vidéo with one item
- **WHEN** Explorer is shown
- **THEN** the types read Guide vidéo 1 with « Proposé », then Tuto 2 without it

### Requirement: Explorer shows the tags carried by an item as a cloud
Explorer SHALL show, by name, the tags of the copy carried by at least one item, each in one of three sizes by its number of items: large from two thirds of the most carried tag's count, medium from one third, small below; a tag carried by no item MUST NOT be shown, and without any shown tag the Tags section is absent (RG-58, RG-74).

#### Scenario: A tag carried by no item is not shown
- **GIVEN** a copy holding the tag `kubernetes` carried by one item and the tag `vinaigre` carried by none
- **WHEN** Explorer is shown
- **THEN** `kubernetes` is shown and `vinaigre` is not

#### Scenario: The size of a tag follows its count
- **GIVEN** a copy holding the tags `kubernetes` on 6 items, `helm` on 3 and `nas` on 1
- **WHEN** Explorer is shown
- **THEN** `kubernetes` is large, `helm` is medium and `nas` is small, each read with its count

#### Scenario: Without any carried tag there is no Tags section
- **GIVEN** a copy whose only tag is carried by no item
- **WHEN** Explorer is shown
- **THEN** no « Tags » heading is shown

### Requirement: Touching a row opens the library filtered on it
Touching a category, a type or a tag in Explorer SHALL show the library's list itself filtered on it alone, replacing every other filter and the search, whatever the library tab was showing; a category includes its subcategories (RG-96).

#### Scenario: A category opens the library on it and its subcategories
- **GIVEN** items in Dev, in Dev › Java & Spring and in Cuisine, and the library searched for `kube` and filtered on Épinglés
- **WHEN** Dev is touched in Explorer
- **THEN** the library is shown with the first two items, « Dev » as its only filter and an empty search

#### Scenario: A type opens the library on it
- **GIVEN** items of the types Recette and Tuto
- **WHEN** Recette is touched in Explorer
- **THEN** the library is shown with the recipes only and « Recette » as its only filter

#### Scenario: A tag opens the library on it, leaving an opened item
- **GIVEN** an item opened in the library tab, and items tagged `helm`
- **WHEN** `helm` is touched in Explorer
- **THEN** the library's list is shown with the items tagged `helm` and « helm » as its only filter, and going back does not show the opened item

### Requirement: Explorer follows the copy, online or not
Explorer SHALL read the local copy only, never the server, and SHALL show what a sync changed once that sync has applied it; offline, it SHALL keep showing the copy (RG-97, ADR-0018, ADR-0035).

#### Scenario: A sync updates Explorer
- **GIVEN** Explorer shown with the category Cuisine
- **WHEN** a sync answers Cuisine renamed Recettes and a new tag `pain` carried by an item
- **THEN** Explorer shows Recettes instead of Cuisine, and `pain` in the cloud

#### Scenario: Explorer offline shows the copy
- **GIVEN** a copy holding the category Cuisine, and the state offline
- **WHEN** Explorer is shown
- **THEN** Cuisine is listed and the sync line reads « Hors ligne » with the date of the copy

### Requirement: Explorer says where its gestures are and how to create a category
Below its categories Explorer SHALL show « Nouvelle catégorie », which opens the creation of a root category; below its content, the line « Appui long sur une catégorie, un type ou un tag pour le gérer. » (RG-56).

#### Scenario: The help line is shown below the content
- **GIVEN** a copy holding one category
- **WHEN** Explorer is shown
- **THEN** « Appui long sur une catégorie, un type ou un tag pour le gérer. » is visible after the categories, types and tags

#### Scenario: Nouvelle catégorie opens the creation sheet
- **GIVEN** a copy without any category
- **WHEN** « Nouvelle catégorie » is pressed
- **THEN** the sheet « Nouvelle catégorie » is shown, with « Catégorie racine » selected
