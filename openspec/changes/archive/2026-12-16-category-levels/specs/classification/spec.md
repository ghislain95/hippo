# classification Specification (delta)

## MODIFIED Requirements

### Requirement: The référentiel lists types and categories in a stable order
The référentiel SHALL be a `<referentiel>` block holding, in this order: a `<types>` block with one `key | name` line per non-deleted type by creation order, a proposed type ending with `| proposed`; a `<categories>` block with one `id | path | status | description` line per non-deleted category of the user, each category followed by all those below it, the categories of one parent by creation order, the path joining every name from the root down with ` › `, whatever the depth; and the `<tags>` block of the user's tags (RG-52).

#### Scenario: A sub-category follows its root with its path
- **GIVEN** a user just created
- **WHEN** the pass sends their batch
- **THEN** the line of « Java & Spring » reads `<id> | Dev › Java & Spring | active |` and comes after the line of « Dev » and before the next root

#### Scenario: A root category carries its description
- **GIVEN** a user just created
- **WHEN** the pass sends their batch
- **THEN** the line of « Cuisine » reads `<id> | Cuisine | active | Recettes, techniques et astuces de cuisine.`

#### Scenario: Proposed categories are listed with their status
- **GIVEN** a user with a proposed category « Kubernetes » under « Infra & DevOps »
- **WHEN** the pass sends their batch
- **THEN** its line reads `<id> | Infra & DevOps › Kubernetes | proposed | <its description>` and follows the starting sub-categories of « Infra & DevOps »

#### Scenario: A deleted category is not listed
- **GIVEN** a user whose category « Plantes » was deleted
- **WHEN** the pass sends their batch
- **THEN** no line of the référentiel names « Plantes »

#### Scenario: The tags block is empty
- **GIVEN** a user without any tag and with one `extracted` public item
- **WHEN** the pass sends their batch
- **THEN** the référentiel ends with an empty `<tags>` block followed by `</referentiel>`

#### Scenario: A category of the fourth level is listed with its whole path
- **GIVEN** « Spring Boot » created under « Java & Spring », and « Tests » under « Spring Boot »
- **WHEN** the pass sends the batch
- **THEN** the line of « Java & Spring » is followed by `<id> | Dev › Java & Spring › Spring Boot | active |`, then `<id> | Dev › Java & Spring › Spring Boot › Tests | active |`, then the next sub-category of « Dev »

#### Scenario: A moved category is listed at its new place
- **GIVEN** a root « Tech » created by the user, and « Dev » moved under it
- **WHEN** the pass sends the batch
- **THEN** the line of « Tech » is followed by `<id> | Tech › Dev | active | <its description>`, then by the sub-categories of « Dev », « Java & Spring » as `<id> | Tech › Dev › Java & Spring | active |`

#### Scenario: A tree of two levels gives the same block as before
- **GIVEN** the starting tree and a proposed category under « Infra & DevOps »
- **WHEN** the pass sends the batch
- **THEN** the `<categories>` block is, byte for byte, the one sent before the tree had more than two levels

### Requirement: The parent of a proposed category is corrected, never a reason to reject
A proposed category whose parent was merged SHALL first be given the final target of its merges as parent, as long as the tombstone of the merged one lives. Then a parent that is a sub-category, at any level, SHALL be replaced by the root it is under; a parent that does not exist, is deleted by hand (it or that final target), or belongs to another user SHALL make the proposal a root. Such a proposal is never rejected for its parent (RG-51, RG-55, RG-74, RG-90).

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

#### Scenario: A parent of the third level is replaced by its root
- **GIVEN** « Dev » moved under « Tech », and a valid response proposing « Quarkus » under the id of « Java & Spring »
- **WHEN** the batch is applied
- **THEN** « Quarkus » is created under « Tech » and the item is `analyzed`
