## ADDED Requirements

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
- **THEN** « Kubernetes » is created `proposed` directly under « Tech », and the item is filed in it

## MODIFIED Requirements

### Requirement: The référentiel lists types and categories in a stable order
The référentiel SHALL be a `<referentiel>` block holding, in this order: a `<types>` block with one `key | name` line per non-deleted type by creation order, a proposed type ending with `| proposed`; a `<categories>` block with one `id | path | status | description` line per non-deleted category of the user, each category followed by all those below it, the categories of one parent by creation order, the path joining every name from the root down with ` › `, whatever the depth; and the `<tags>` block of the user's tags. It MUST NOT hold the icon nor the colour of a category (RG-52, RG-130).

#### Scenario: A sub-category follows its root with its path
- **GIVEN** a user just created
- **WHEN** the pass sends their batch
- **THEN** the line of « Java & Spring » reads `<id> | Tech › Dev › Java & Spring | active |` and comes after the line of « Dev », itself after the line of « Tech », and before the line of « IA »

#### Scenario: A root category carries its description
- **GIVEN** a user just created
- **WHEN** the pass sends their batch
- **THEN** the line of « Cuisine » reads `<id> | Cuisine | active | Recettes, techniques et astuces de cuisine.`

#### Scenario: Proposed categories are listed with their status
- **GIVEN** a user with the former tree, where « Infra & DevOps » is a root, and a proposed category « Kubernetes » under it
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
- **GIVEN** a user with the former tree, « Spring Boot » created under « Java & Spring », and « Tests » under « Spring Boot »
- **WHEN** the pass sends the batch
- **THEN** the line of « Java & Spring » is followed by `<id> | Dev › Java & Spring › Spring Boot | active |`, then `<id> | Dev › Java & Spring › Spring Boot › Tests | active |`, then the next sub-category of « Dev »

#### Scenario: A moved category is listed at its new place
- **GIVEN** a user with the former tree, a root « Tech » they created, and « Dev » moved under it
- **WHEN** the pass sends the batch
- **THEN** the line of « Tech » is followed by `<id> | Tech › Dev | active | <its description>`, then by the sub-categories of « Dev », « Java & Spring » as `<id> | Tech › Dev › Java & Spring | active |`

#### Scenario: A tree of two levels gives the same block as before
- **GIVEN** the former starting tree, of two levels, and a proposed category under « Infra & DevOps »
- **WHEN** the pass sends the batch
- **THEN** the `<categories>` block is, byte for byte, the one sent before the tree had more than two levels

#### Scenario: An icon changes nothing the AI receives
- **GIVEN** a user with one `extracted` public item, whose request was read
- **WHEN** the user gives « Cuisine » the icon `carrot`, then the pass sends the batch
- **THEN** the référentiel is, byte for byte, the one of before, and holds no key of an icon

## REMOVED Requirements

### Requirement: Every user starts with the categories of metier.md §6
**Reason**: the starting tree now has three levels and 25 categories (RG-130, `metier.md` §6, decided by Ghislain on 16 December 2026), so the scenario « The starting tree has two levels » no longer holds.
**Migration**: replaced by « Every user starts with the tree of metier.md §6 », which keeps its four other scenarios. The tree of an existing user does not change.
