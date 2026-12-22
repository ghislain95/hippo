## MODIFIED Requirements

### Requirement: The référentiel lists types and categories in a stable order
The référentiel SHALL be a `<referentiel>` block holding, in this order: a `<types>` block with one line per non-deleted type by creation order, `key | name | status | description` for a type that has a description, `key | name` for another, ending with `| proposed` for a proposed one; a `<categories>` block with one `id | path | status | description` line per non-deleted category of the user, each category followed by all those below it, the categories of one parent by creation order, the path joining every name from the root down with ` › `, whatever the depth; and the `<tags>` block of the user's tags. It MUST NOT hold the icon nor the colour of a category, the reason of a proposed type, nor anything of a private item (RG-12, RG-52, RG-57, RG-130).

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

#### Scenario: A created type reaches the AI by its name and description only
- **GIVEN** the created type `podcast` « Podcast » described « Un épisode à écouter. », given to a private item titled `zanzibar` with the note `zanzibar`, and one `extracted` public item
- **WHEN** the pass sends the batch
- **THEN** the `<types>` block ends with `podcast | Podcast | active | Un épisode à écouter.`, and the request holds neither `zanzibar` nor the private item

#### Scenario: A described proposed type is listed with its status, never its reason
- **GIVEN** a type `event` « Évènement » proposed for the reason `zanzibar`, then described over two lines by the user
- **WHEN** the pass sends the batch
- **THEN** its line reads `event | Évènement | proposed | <the description on one line>`, and the request does not hold `zanzibar`

#### Scenario: Types without a description give the same block as before
- **GIVEN** the seven starting types, a proposed type `event` and an accepted type `podcast`, none described
- **WHEN** the pass sends the batch
- **THEN** the `<types>` block is, byte for byte, the one sent before a type could have a description

### Requirement: A proposed type is created without template and keeps a generic fiche
When a valid response proposes a type whose key no type holds, or only one deleted by hand (`content-type-management`) or merged into one deleted by hand since, the backend SHALL create it `proposed` with its key, name and reason and without template, the item keeping its `generic` fiche. When the key is a live type's, the item SHALL be filed under that type with its `generic` fiche; when it is a merged type's whose tombstone is not purged, under the live type its merges end at, with its `generic` fiche, without an attempt counted. Types stay shared by all users (RG-57, RG-72, ADR-0022).

#### Scenario: A proposed type is created
- **GIVEN** a valid response proposing the type `event` « Évènement » with a reason, and a `generic` fiche
- **WHEN** the batch is applied
- **THEN** a type `event` exists, `proposed`, without template, with that name and reason and a `change_seq`, and the item has the type `event` and its `generic` fiche

#### Scenario: Two items of a batch proposing the same type get one
- **GIVEN** a batch whose two valid responses both propose the type `event`
- **WHEN** the batch is applied
- **THEN** one type `event` exists and both items have it

#### Scenario: A proposed type whose key exists is filed under the existing type
- **GIVEN** a valid response proposing the type `recipe` « Recette maison » with a `generic` fiche
- **WHEN** the batch is applied
- **THEN** no type is created, the type `recipe` keeps its name and template, and the item has the type `recipe` and its `generic` fiche

#### Scenario: A proposed type is offered to every user
- **GIVEN** a type `event` proposed from an item of a first user
- **WHEN** the pass sends a second user's batch
- **THEN** the second user's `<types>` block holds the line `event | Évènement | proposed`

#### Scenario: A proposal of a merged type's key is filed under its target
- **GIVEN** `podcast` merged into `resource`, and a `submitted` item whose valid response proposes the type `podcast` « Podcast » with a `generic` fiche
- **WHEN** the batch is applied
- **THEN** no type is created, the item is `analyzed` with the type `resource`, its `generic` fiche and `attempts` 0, and it is not queued

#### Scenario: A proposal of a purged merged type's key creates a new type
- **GIVEN** `podcast` merged into `resource` 31 days ago and purged, and a valid response proposing the type `podcast` « Podcast »
- **WHEN** the batch is applied
- **THEN** a new type `podcast` exists, `proposed`, and the item has it

#### Scenario: A proposal of a key merged into a type deleted since takes the key back
- **GIVEN** `audio` merged into `podcast`, then `podcast` deleted by hand, and two `submitted` items whose valid responses carry a `generic` fiche, one proposing the type `audio` « Audio » with a reason, the other choosing `podcast`
- **WHEN** the batch is applied
- **THEN** `audio` is live again, `proposed`, with this name and reason, the first item is `analyzed` with the type `audio` and `attempts` 0, `podcast` stays deleted and the second item is `extracted` with one more attempt
