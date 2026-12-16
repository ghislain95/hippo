# explore Specification (delta)

## MODIFIED Requirements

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
