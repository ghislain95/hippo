# Delta: classification

## MODIFIED Requirements

### Requirement: The parent of a proposed category is corrected, never a reason to reject
A proposed category whose parent was merged SHALL first be given the final target of its merges as parent, as long as the tombstone of the merged one lives. Then a parent that is a sub-category SHALL be replaced by its root; a parent that does not exist, is deleted by hand (it or that final target), or belongs to another user SHALL make the proposal a root. Such a proposal is never rejected for its parent (RG-51, RG-55, RG-74, RG-90).

#### Scenario: A sub-category as parent is replaced by its root
- **GIVEN** a valid response proposing « Kubernetes » under the id of « Conteneurs & orchestration »
- **WHEN** the batch is applied
- **THEN** « Kubernetes » is created under « Infra & DevOps » and the item is `analyzed`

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

#### Scenario: A parent merged into a sub-category gives its root
- **GIVEN** « Cuisine » merged into « Astuces pratiques », and a valid response proposing « Potager » under « Cuisine »
- **WHEN** the batch is applied
- **THEN** « Potager » is created under « Maison & quotidien »

#### Scenario: A sub-category reunited by a merge gives the target as parent
- **GIVEN** « Photo » with « Outils » merged into « Dev » with « Outils », and a valid response proposing « Helm » under the « Outils » of « Photo »
- **WHEN** the batch is applied
- **THEN** « Helm » is created under « Dev »

#### Scenario: A merged parent whose target was deleted makes a root
- **GIVEN** « Cuisine » merged into « Plantes », then « Plantes » deleted by hand, and a valid response proposing « Potager » under « Cuisine »
- **WHEN** the batch is applied
- **THEN** « Potager » is created as a root and the item is `analyzed`

#### Scenario: The match is made under the target of a merged parent
- **GIVEN** « Cuisine » merged into « Plantes », which holds « Potager », and a valid response proposing « potager » under « Cuisine »
- **WHEN** the batch is applied
- **THEN** no category is created and the item is filed in « Potager »

#### Scenario: A parent moved under a root gives that root
- **GIVEN** « Cuisine » moved under « Maison & quotidien » after the batch left, and a valid response proposing « Desserts » under « Cuisine »
- **WHEN** the batch is applied
- **THEN** « Desserts » is created under « Maison & quotidien »

#### Scenario: Another user's category as parent makes a root
- **GIVEN** a valid response proposing « Photo » under the id of another user's root category
- **WHEN** the batch is applied
- **THEN** « Photo » is created as a root of the item's user, and the other user's categories are unchanged

## ADDED Requirements

### Requirement: A proposal of the same name as a merged category is a new proposal
A proposed category whose normalised name is that of a category merged or deleted by hand under the same parent SHALL be created `proposed`; only an id follows a merge (RG-54, RG-74).

#### Scenario: A proposal of the name of a merged category is created
- **GIVEN** a proposed « K8s » merged into « Kubernetes » under « Infra & DevOps », and a valid response proposing « K8s » under « Infra & DevOps »
- **WHEN** the batch is applied
- **THEN** a new proposed « K8s » is created there, and « Kubernetes » is unchanged
