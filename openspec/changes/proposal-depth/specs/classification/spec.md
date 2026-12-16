# Delta: classification

## ADDED Requirements

### Requirement: A proposed category is at most on the third level
A proposed category whose parent was merged SHALL first be given the final target of its merges as parent, as long as the tombstone of the merged one lives. Then a parent of the first or of the second level SHALL be kept, so that a proposal is at most on the third level, and a deeper one SHALL be replaced by the category of the second level it is under; a parent that does not exist, is deleted by hand (it or that final target), is under no live root, or belongs to another user SHALL make the proposal a root. Such a proposal is never rejected for its parent (RG-51, RG-55, RG-74, RG-90).

#### Scenario: A sub-category directly under a root is kept as parent
- **GIVEN** a valid response proposing « Kubernetes » under the id of « Conteneurs & orchestration », itself under « Infra & DevOps »
- **WHEN** the batch is applied
- **THEN** « Kubernetes » is created `proposed` under « Conteneurs & orchestration », on the third level, and the item is `analyzed`

#### Scenario: An unknown parent makes a root
- **GIVEN** a valid response proposing « Photo » under a category id that does not exist
- **WHEN** the batch is applied
- **THEN** « Photo » is created as a root and the item is `analyzed`

#### Scenario: A deleted parent makes a root
- **GIVEN** a valid response proposing « Bonsaï » under the id of the user's deleted category « Plantes »
- **WHEN** the batch is applied
- **THEN** « Bonsaï » is created as a root

#### Scenario: A merged parent is replaced by its target
- **GIVEN** « Cuisine » merged into « Plantes » after the batch left, and a valid response proposing « Potager » under « Cuisine »
- **WHEN** the batch is applied
- **THEN** « Potager » is created under « Plantes » and the item is `analyzed`

#### Scenario: A parent merged twice is followed to the end
- **GIVEN** « Cuisine » merged into « Plantes », then « Plantes » into « Jeux vidéo », and a valid response proposing « Potager » under « Cuisine »
- **WHEN** the batch is applied
- **THEN** « Potager » is created under « Jeux vidéo »

#### Scenario: A parent merged into a sub-category gives that sub-category
- **GIVEN** « Cuisine » merged into « Astuces pratiques », and a valid response proposing « Potager » under « Cuisine »
- **WHEN** the batch is applied
- **THEN** « Potager » is created under « Astuces pratiques »

#### Scenario: A sub-category reunited by a merge gives the target as parent
- **GIVEN** « Photo » with « Outils » merged into « Dev » with « Outils », and a valid response proposing « Helm » under the « Outils » of « Photo »
- **WHEN** the batch is applied
- **THEN** « Helm » is created under the « Outils » of « Dev »

#### Scenario: A merged parent whose target was deleted makes a root
- **GIVEN** « Cuisine » merged into « Plantes », then « Plantes » deleted by hand, and a valid response proposing « Potager » under « Cuisine »
- **WHEN** the batch is applied
- **THEN** « Potager » is created as a root and the item is `analyzed`

#### Scenario: The match is made under the target of a merged parent
- **GIVEN** « Cuisine » merged into « Plantes », which holds « Potager », and a valid response proposing « potager » under « Cuisine »
- **WHEN** the batch is applied
- **THEN** no category is created and the item is filed in « Potager »

#### Scenario: A parent moved under a root stays the parent
- **GIVEN** « Cuisine » moved under « Maison & quotidien » after the batch left, and a valid response proposing « Desserts » under « Cuisine »
- **WHEN** the batch is applied
- **THEN** « Desserts » is created under « Cuisine »

#### Scenario: Another user's category as parent makes a root
- **GIVEN** a valid response proposing « Photo » under the id of another user's root category
- **WHEN** the batch is applied
- **THEN** « Photo » is created as a root of the item's user, and the other user's categories are unchanged

#### Scenario: A parent of the third level is replaced by the one above it
- **GIVEN** « Dev » moved under « Tech », and a valid response proposing « Quarkus » under the id of « Java & Spring »
- **WHEN** the batch is applied
- **THEN** « Quarkus » is created under « Dev » and the item is `analyzed`

#### Scenario: A parent of the fourth level is replaced by the one of the second level
- **GIVEN** « Dev » moved under « Tech », « Spring Boot » under « Java & Spring », and a valid response proposing « Actuator » under the id of « Spring Boot »
- **WHEN** the batch is applied
- **THEN** « Actuator » is created under « Dev » and the item is `analyzed`

## MODIFIED Requirements

### Requirement: A proposed category reuses a category of the same normalised name
After the parent is corrected, a proposed category SHALL be matched against the user's non-deleted categories, active or proposed, under the same parent: same name once lower-cased, accents removed, inner spaces collapsed and edges trimmed. A match SHALL be reused, the item filed in it unchanged; otherwise one is created (RG-54, RG-90).

#### Scenario: An existing active category is reused
- **GIVEN** a valid response proposing «  ménage » under « Maison & quotidien », which holds the active « Ménage »
- **WHEN** the batch is applied
- **THEN** no category is created and the item is filed in « Ménage »

#### Scenario: An existing proposed category is reused
- **GIVEN** a user with the proposed category « Kubernetes » under « Infra & DevOps », and a valid response proposing « KUBERNETES » under « Infra & DevOps »
- **WHEN** the batch is applied
- **THEN** no category is created and the item is filed in the existing « Kubernetes »

#### Scenario: Inner spaces are collapsed
- **GIVEN** a valid response proposing « Java  &  Spring » under « Dev »
- **WHEN** the batch is applied
- **THEN** no category is created and the item is filed in « Java & Spring »

#### Scenario: Different words make another category
- **GIVEN** a valid response proposing « Java et Spring » under « Dev »
- **WHEN** the batch is applied
- **THEN** a proposed category « Java et Spring » is created under « Dev »

#### Scenario: The same name under another parent makes another category
- **GIVEN** a user with « Kubernetes » under « Infra & DevOps », and a valid response proposing « Kubernetes » as a root
- **WHEN** the batch is applied
- **THEN** a root category « Kubernetes » is created

#### Scenario: The corrected parent is used for the match
- **GIVEN** « Infra & DevOps » moved under « Tech », with « Kubernetes » under it, and a valid response proposing « Kubernetes » under the id of « Conteneurs & orchestration », now of the third level
- **WHEN** the batch is applied
- **THEN** no category is created and the item is filed in the existing « Kubernetes »

#### Scenario: Two items of a batch proposing the same category get one
- **GIVEN** a batch whose two valid responses both propose « Kubernetes » under « Infra & DevOps »
- **WHEN** the batch is applied
- **THEN** one category « Kubernetes » is created and both items are filed in it

#### Scenario: A deleted category of the same name is not reused
- **GIVEN** a user whose category « Plantes » was deleted, and a valid response proposing « Plantes » as a root
- **WHEN** the batch is applied
- **THEN** a new proposed root « Plantes » is created, and the deleted one stays deleted

### Requirement: Every user starts with the tree of metier.md §6
A new user SHALL be created with the starting tree of `metier.md` §6: six active root categories, « Tech » holding « Dev », « IA », « Infra & DevOps » and « Actus », and their active sub-categories on three levels at most, 25 categories in all, each with the description the table gives it for the AI, or none. A user that existed before the categories SHALL get this tree once, at the next start-up; a user who later deletes every category SHALL NOT get it again. The tree of a user who already has one MUST NOT change (RG-50, RG-51, RG-90).

#### Scenario: A new user gets the starting tree
- **GIVEN** a user just created
- **WHEN** the pass sends their batch
- **THEN** the `<categories>` block lists the 25 categories of §6, all `active`: the 6 roots, « Dev », « IA », « Infra & DevOps » and « Actus » with their descriptions, and the 15 others without

#### Scenario: A user created before the categories gets them once
- **GIVEN** a database whose user was created before the categories existed
- **WHEN** the backend starts twice
- **THEN** the user has the 25 starting categories once, not twice

#### Scenario: Deleting every category does not bring them back
- **GIVEN** a user whose starting categories were all deleted
- **WHEN** the backend starts again
- **THEN** the user has no category, and the `<categories>` block of their next batch is empty

#### Scenario: A user never sees another user's categories
- **GIVEN** two users, the second of whom has an extra category « Jardin secret »
- **WHEN** the pass sends both batches
- **THEN** the first user's référentiel does not contain « Jardin secret », and every category id it lists belongs to the first user

#### Scenario: The starting tree has three levels
- **GIVEN** a user just created
- **WHEN** their categories are listed
- **THEN** « Tech » is a root, « Dev », « IA », « Infra & DevOps » and « Actus » are directly under it, « Java & Spring » is under « Dev », and no category has more than two above it

#### Scenario: A user who has the former tree keeps it
- **GIVEN** a user seeded with the 24 starting categories of before, « Dev » and « Actu tech » among its roots
- **WHEN** the backend starts with the new starting tree
- **THEN** the user has the same 24 categories, with the same names, parents, colours and descriptions, and no « Tech » nor « Actus »

#### Scenario: A category proposed for a sub-category of Tech goes under Tech
- **GIVEN** a user just created, and a valid response proposing « Kubernetes » under « Infra & DevOps »
- **WHEN** the batch is applied
- **THEN** « Kubernetes » is created `proposed` directly under « Infra & DevOps », on the third level, and the item is filed in it

## REMOVED Requirements

### Requirement: The parent of a proposed category is corrected, never a reason to reject
**Reason**: RG-55 is amended: a proposal goes down to the third level, so a sub-category of the second level is a valid parent and a deeper one is no longer replaced by its root.
**Migration**: none. The requirement « A proposed category is at most on the third level » keeps the cases that did not change. The categories already created stay where they are.
