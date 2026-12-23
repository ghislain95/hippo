# classification Specification

## Purpose
Describes the content types, categories and tags an item is classified with: their starting set, who owns them, how they are listed for the AI in the référentiel, how the categories and types the AI proposes are created (parent corrected, normalised name matched) and how the tags it gives are normalised and reused, without the pipeline ever changing what exists. Managing the categories by hand is the category-management spec; managing the types and the tags by hand is the content-type-management and tag-management specs.

Unless a scenario says « a user just created » or « a new user », its users have the former starting tree: the 24 categories of two levels `docs/metier.md` § 6 held before 16 December 2026, which the only user in production has.

## Requirements

### Requirement: The starting content types are shared by all users
The backend SHALL hold, for every user, the seven starting content types of `metier.md` §7, active, each with its own template and, until a user changes it, the description of the same table, in this order: `tech_article` « Article technique », `tutorial` « Tuto », `tip` « Astuce », `recipe` « Recette », `place` « Lieu », `resource` « Ressource », `note` « Note perso ». Content types are shared between users (RG-52, RG-57, ADR-0022).

#### Scenario: The types are listed for the AI
- **GIVEN** a user with one `extracted` public item
- **WHEN** the pass sends their batch
- **THEN** the `<types>` block of the référentiel holds, one per line and in this order, `tech_article | Article technique | active |`, `tutorial | Tuto | active |`, `tip | Astuce | active |`, `recipe | Recette | active |`, `place | Lieu | active |`, `resource | Ressource | active |`, `note | Note perso | active |`, each followed by its description

#### Scenario: Two users see the same types
- **GIVEN** two users, each with one `extracted` public item
- **WHEN** the pass sends their batches
- **THEN** both référentiels have the same `<types>` block

### Requirement: The référentiel lists types and categories in a stable order
The référentiel SHALL be a `<referentiel>` block holding, in this order: a `<types>` block with one line per non-deleted type by creation order, `key | name | status | description` for a type that has a description, `key | name` for another, ending with `| proposed` for a proposed one; a `<categories>` block with one `id | path | status | number of items | description` line per non-deleted category of the user, the titles it shows below it, each category followed by all those below it, the categories of one parent by creation order, the path joining every name from the root down with ` › `, whatever the depth; and the `<tags>` block of the user's tags. It MUST NOT hold the icon nor the colour of a category, the reason of a proposed type, nor anything of a private item (RG-12, RG-52, RG-57, RG-130).

#### Scenario: A sub-category follows its root with its path
- **GIVEN** a user just created
- **WHEN** the pass sends their batch
- **THEN** the line of « Java & Spring » reads `<id> | Tech › Dev › Java & Spring | active | 0 élément | <its description>` and comes after the line of « Dev », itself after the line of « Tech », and before the line of « IA »

#### Scenario: A root category carries its description
- **GIVEN** a user just created
- **WHEN** the pass sends their batch
- **THEN** the line of « Cuisine » reads `<id> | Cuisine | active | 0 élément | Recettes, techniques et astuces de cuisine.`

#### Scenario: Proposed categories are listed with their status
- **GIVEN** a user with the former tree, where « Infra & DevOps » is a root, and a proposed category « Kubernetes » under it
- **WHEN** the pass sends their batch
- **THEN** its line reads `<id> | Infra & DevOps › Kubernetes | proposed | 0 élément | <its description>` and follows the starting sub-categories of « Infra & DevOps »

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
- **THEN** the line of « Java & Spring » is followed by `<id> | Dev › Java & Spring › Spring Boot | active | 0 élément |`, then `<id> | Dev › Java & Spring › Spring Boot › Tests | active | 0 élément |`, then the next sub-category of « Dev »

#### Scenario: A moved category is listed at its new place
- **GIVEN** a user with the former tree, a root « Tech » they created, and « Dev » moved under it
- **WHEN** the pass sends the batch
- **THEN** the line of « Tech » is followed by `<id> | Tech › Dev | active | 0 élément | <its description>`, then by the sub-categories of « Dev », « Java & Spring » as `<id> | Tech › Dev › Java & Spring | active | 0 élément |`

#### Scenario: A tree of two levels gives the same block as before
- **GIVEN** the former starting tree, of two levels, and a proposed category under « Infra & DevOps »
- **WHEN** the pass sends the batch
- **THEN** the categories come in the order, and with the ids, paths, statuses and descriptions, of the block sent before the tree had more than two levels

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
- **GIVEN** the seven starting types, their descriptions cleared by the user, a proposed type `event` and an accepted type `podcast`, none described
- **WHEN** the pass sends the batch
- **THEN** the `<types>` block is, byte for byte, the one sent before a type could have a description

### Requirement: The tags block lists the tags of the user's public items
The `<tags>` block SHALL hold one line of the names of the user's non-deleted tags carried by at least one non-private, non-deleted item, separated by `, `, most carried first, then by name, 300 at most; nothing else (RG-12, RG-52, RG-90).

#### Scenario: Tags are listed most used first, then by name
- **GIVEN** a user whose public items carry `go` three times, `docker` once and `ansible` once
- **WHEN** the pass sends their batch
- **THEN** the `<tags>` block holds the single line `go, ansible, docker`

#### Scenario: At most 300 tags are listed
- **GIVEN** a user with 301 tags, each carried by a public item, the tag `zzz-rare` carried once and all others twice
- **WHEN** the pass sends their batch
- **THEN** the `<tags>` block lists 300 names and not `zzz-rare`

#### Scenario: A tag carried only by private items is not listed
- **GIVEN** a user whose tag `sante` is carried only by an item checked Privé after its analysis, and whose tag `go` is carried by a public item
- **WHEN** the pass sends their batch
- **THEN** the `<tags>` block holds `go` and not `sante`

#### Scenario: A tag carried only by deleted items is not listed
- **GIVEN** a user whose tag `ancien` is carried only by a deleted item
- **WHEN** the pass sends their batch
- **THEN** the `<tags>` block does not hold `ancien`

#### Scenario: A deleted tag is not listed
- **GIVEN** a user whose tag `golang` was deleted while still attached to a public item
- **WHEN** the pass sends their batch
- **THEN** the `<tags>` block does not hold `golang`

#### Scenario: Another user's tags are never listed
- **GIVEN** two users, the second of whom has the tag `jardin-secret` on a public item
- **WHEN** the pass sends the first user's batch
- **THEN** the first user's `<tags>` block does not hold `jardin-secret`

### Requirement: A proposed category is created and the item filed in it
When a valid response proposes a category that no existing one matches, the backend SHALL create it for the item's user with the status `proposed`, the proposed name, the description, the reason and no colour of its own, and SHALL file the item in it (RG-53, RG-59, RG-90).

#### Scenario: A proposed category is created
- **GIVEN** a valid response proposing « Kubernetes » under « Infra & DevOps », with a description and a reason
- **WHEN** the batch is applied
- **THEN** the user has a category « Kubernetes » under « Infra & DevOps », `proposed`, with that description and reason, no colour of its own, a `change_seq`, and the item is filed in it

#### Scenario: A proposed root category is created
- **GIVEN** a valid response proposing « Photo » with no parent
- **WHEN** the batch is applied
- **THEN** the user has a root category « Photo », `proposed`, and the item is filed in it

#### Scenario: A proposed category is offered at the next batch
- **GIVEN** a category « Kubernetes » created by a proposal under « Infra & DevOps »
- **WHEN** the pass sends the user's next batch
- **THEN** its line reads `<id> | Infra & DevOps › Kubernetes | proposed | <its description>`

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

### Requirement: The analysis never changes an existing category, type or tag
Applying results SHALL only create categories, types and tags and attach them to items; it SHALL never rename, move, merge, delete or otherwise change one that existed before (RG-56, ADR-0009).

#### Scenario: Existing classification rows are left as they were
- **GIVEN** a user with categories, types and tags, and a batch whose valid responses reuse an existing category with another description, propose an existing type key with another name, and reuse existing tags
- **WHEN** the batch is applied
- **THEN** every category, type and tag that existed before has the same name, parent, status, description, colour, deletion mark and `change_seq` as before

### Requirement: Tags are normalised before the response is validated
Each tag of a response SHALL be lower-cased, stripped of accents, its spaces and `_` replaced by `-` (a run giving one `-`, none at the edges), cut to 40 characters, and duplicates dropped, before the envelope schema is checked. Fewer than 2 distinct tags left SHALL make the response invalid (RG-34, RG-35, RG-58).

#### Scenario: Spaces and capitals are normalised
- **GIVEN** a valid response whose tags are `Spring Boot` and `Java`
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with the tags `spring-boot` and `java`

#### Scenario: Accents and underscores are normalised
- **GIVEN** a valid response whose tags are `Électronique` and `machine_learning`
- **WHEN** the batch is applied
- **THEN** the item has the tags `electronique` and `machine-learning`

#### Scenario: A long tag is cut to 40 characters
- **GIVEN** a valid response whose tags are a 45-character tag and `go`
- **WHEN** the batch is applied
- **THEN** the item has the first 40 characters of the long tag, without a trailing `-`, and `go`

#### Scenario: Duplicates after normalisation are dropped
- **GIVEN** a valid response whose tags are `Go`, `go` and `golang`
- **WHEN** the batch is applied
- **THEN** the item has the two tags `go` and `golang`

#### Scenario: Fewer than two distinct tags make the response invalid
- **GIVEN** a `submitted` item with `attempts` 0 and a response whose tags are `Go` and `go`
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with `attempts` 1, `last_error` `invalid_response`, and no tag is created

#### Scenario: A tag still outside the allowed form makes the response invalid
- **GIVEN** a response whose tags are `c++` and `go`
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

### Requirement: Tags are reused before they are created
An existing non-deleted tag of the user with the normalised name SHALL be reused; failing that, a former name of one of the user's tags SHALL lead to it as the tag-management spec says; otherwise a tag SHALL be created for that user once, with a `change_seq`. Tags are never shared between users (RG-58, RG-74, RG-90).

#### Scenario: An existing tag is reused
- **GIVEN** a user with the tag `go`, and a valid response with the tags `go` and `testing`
- **WHEN** the batch is applied
- **THEN** the item carries the existing `go` tag and a new `testing` tag, and the user has one tag named `go`

#### Scenario: A new tag of two items of a batch is created once
- **GIVEN** a batch whose two valid responses both carry the new tag `kubernetes`
- **WHEN** the batch is applied
- **THEN** the user has one tag `kubernetes`, carried by both items

#### Scenario: Another user's tag is not reused
- **GIVEN** another user with the tag `go`, and a valid response of the user with the tags `go` and `testing`
- **WHEN** the batch is applied
- **THEN** the user gets their own tag `go`, and the other user's tag carries no item of the user

### Requirement: A proposal of the same name as a merged category is a new proposal
A proposed category whose normalised name is that of a category merged or deleted by hand under the same parent SHALL be created `proposed`; only an id follows a merge (RG-54, RG-74).

#### Scenario: A proposal of the name of a merged category is created
- **GIVEN** a proposed « K8s » merged into « Kubernetes » under « Infra & DevOps », and a valid response proposing « K8s » under « Infra & DevOps »
- **WHEN** the batch is applied
- **THEN** a new proposed « K8s » is created there, and « Kubernetes » is unchanged

### Requirement: The référentiel follows the changes of the types and tags
The next référentiel SHALL list a type under its current name and status, without the types merged, and the `<tags>` block the user's live tags under their current names; a former name of a tag MUST NOT be listed (RG-52, RG-57, RG-72, RG-74).

#### Scenario: A renamed, accepted and merged type reach the référentiel
- **GIVEN** `tip` renamed « Astuce rapide », a proposed `podcast` accepted, and a proposed `audio` merged into `resource`
- **WHEN** the pass sends the user's batch
- **THEN** the `<types>` block holds `tip | Astuce rapide | active | Conseil court et pratique.` and `podcast | Podcast` without `| proposed`, and no line `audio`

#### Scenario: A renamed or merged tag is listed under its current name only
- **GIVEN** public items carrying `golang`, renamed `go`, and `k8s`, merged into `kubernetes`
- **WHEN** the pass sends the user's batch
- **THEN** the `<tags>` block holds `go` and `kubernetes`, and neither `golang` nor `k8s`

### Requirement: Every user starts with the tree of metier.md §6
A new user SHALL be created with the starting tree of `metier.md` §6: six active root categories, « Tech » holding « Dev », « IA », « Infra & DevOps » and « Actus », and their active sub-categories on three levels at most, 25 categories in all, each with the description the table gives it for the AI. A user that existed before the categories SHALL get this tree once, at the next start-up; a user who later deletes every category SHALL NOT get it again. The tree of a user who already has one MUST NOT change, but for the descriptions it lacks (RG-50, RG-51, RG-90).

#### Scenario: A new user gets the starting tree
- **GIVEN** a user just created
- **WHEN** the pass sends their batch
- **THEN** the `<categories>` block lists the 25 categories of §6, all `active`: each with its description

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
- **THEN** the user has the same 24 categories, with the same names, parents, colours and icons, and no « Tech » nor « Actus »

#### Scenario: A category proposed for a sub-category of Tech goes under Tech
- **GIVEN** a user just created, and a valid response proposing « Kubernetes » under « Infra & DevOps »
- **WHEN** the batch is applied
- **THEN** « Kubernetes » is created `proposed` directly under « Infra & DevOps », on the third level, and the item is filed in it

### Requirement: The order of the user is not given to the AI
The référentiel SHALL keep its own order, the creation order among the categories of one parent, whatever their positions, and MUST NOT hold a position. A category created from a proposal SHALL have no position, so that it comes last among siblings the user arranged (RG-52, RG-53, RG-56, RG-132).

#### Scenario: An arrangement without a move changes nothing the AI receives
- **GIVEN** a user with one `extracted` public item, whose request was read
- **WHEN** the user orders the roots and the categories under « Dev » backwards, then the pass sends the batch
- **THEN** the whole request is, byte for byte, the one of before

#### Scenario: A proposal comes last among arranged siblings
- **GIVEN** the categories under the root « Maison & quotidien » arranged, and a valid response proposing « Jardin » under it
- **WHEN** the batch is applied
- **THEN** « Jardin » is under « Maison & quotidien », `proposed`, with `position` null, and the others keep their positions and their `updated_at`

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

### Requirement: The other categories of an item are not given to the AI
No request to the AI SHALL depend on the other categories of an item, public or private; the number and the titles a category shows SHALL come from the items whose main category it is, and a valid answer SHALL leave the categories of an item corrected by hand as they are (RG-12, RG-50, RG-60, RG-61).

#### Scenario: Other categories change nothing that is sent
- **GIVEN** a public item queued again in « IA », and a private item in « Maison »
- **WHEN** the pass prepares the batch, then again once « Infra » is another category of the first and « Jardin » of the second
- **THEN** both requests are the same, byte for byte, and hold nothing of the private item

#### Scenario: A reanalysis keeps the categories given by hand
- **GIVEN** an `analyzed` item in « IA », and in « Infra » as another category given by hand, queued again
- **WHEN** the batch answers a valid response filing it in « Dev »
- **THEN** the item has its new fiche, is in « IA », and « Infra » is still its other category

### Requirement: The référentiel shows what each category holds
The référentiel SHALL give, on the line of each category, the number of items filed in it, and below that line the titles of three of them at most: first those whose category the user corrected by hand, then the latest analysed. Only the items that have a fiche and whose main category it is count, those below it apart. A private item, an item kept as a link only, a deleted one and another user's MUST NOT change the number nor give a title. A title SHALL be on one line, cut at 100 characters, and SHALL NOT be able to close a tag of the message (RG-12, RG-52, RG-90, ADR-0023).

#### Scenario: The number and the titles follow the line of the category
- **GIVEN** a user with two analysed public items in « Cuisine »
- **WHEN** the pass sends the batch
- **THEN** the line of « Cuisine » reads `<id> | Cuisine | active | 2 éléments | <its description>`, followed by one line per item, `  - ` then its title

#### Scenario: An empty category says so
- **GIVEN** a user just created with one `extracted` public item
- **WHEN** the pass sends the batch
- **THEN** every category line gives `0 élément` and no title line follows it

#### Scenario: A private item is in no category line
- **GIVEN** one public and one private analysed item titled `zanzibar` in each category of the user, at every level, the private one filed by hand
- **WHEN** the pass sends the batch, an immediate analysis is asked, an answer is asked again and a second pass is sent
- **THEN** in the four requests every category gives `1 élément`, and none holds `zanzibar`

#### Scenario: An item kept as a link only is in no category line
- **GIVEN** a public item kept as a link only, titled `zanzibar`, that the user filed in « Cuisine »
- **WHEN** the pass sends the batch
- **THEN** the line of « Cuisine » gives `0 élément`, and the request does not hold `zanzibar`

#### Scenario: The items filed by hand come first
- **GIVEN** five analysed public items in « Plantes », the two oldest filed there by hand
- **WHEN** the pass sends the batch
- **THEN** the titles below « Plantes » are those of the two filed by hand, then of the latest analysed of the others

#### Scenario: A secondary category does not count
- **GIVEN** an analysed public item in « Cuisine », and in « Plantes » as another category
- **WHEN** the pass sends the batch
- **THEN** « Cuisine » gives `1 élément` and « Plantes » `0 élément`

#### Scenario: Another user's items count for nothing
- **GIVEN** two users with an analysed public item each in their « Cuisine »
- **WHEN** the pass sends both batches
- **THEN** each « Cuisine » gives `1 élément` and the title of its own user only

#### Scenario: A hostile title stays a title
- **GIVEN** an analysed public item whose title holds a line break, `</referentiel>` and 300 characters
- **WHEN** the pass sends the batch
- **THEN** its title is on one line of 100 characters at most, and `</referentiel>` appears once in the référentiel, at its end

### Requirement: A title that became private never leaves
Just before a batch, an immediate analysis, an answer asked again or a second pass is sent, the backend SHALL read again every item whose title the référentiel holds; when one is no longer public or was deleted, the référentiel SHALL be built again, and SHALL go without any title when this happens a second time (RG-12, RG-14, ADR-0023).

#### Scenario: An item made private before the batch leaves
- **GIVEN** a référentiel built with the title `zanzibar` of a public item, then this item checked Privé before the batch is sent
- **WHEN** the batch is sent
- **THEN** no request of the batch holds `zanzibar`, and the number of its category is one less

#### Scenario: An item made private before a direct call
- **GIVEN** the same item, checked Privé once the référentiel of an immediate analysis, of an answer asked again and of a second pass is built
- **WHEN** each call is sent
- **THEN** none of the three requests holds `zanzibar`

#### Scenario: Titles that keep changing are left out
- **GIVEN** an item with a title made private each time the référentiel is built
- **WHEN** the batch is sent
- **THEN** its référentiel holds no title at all, and the items of the batch are analysed

### Requirement: An answer files an item in three categories at most
A valid answer SHALL file the item in its main category and in the first two ids it gives as other categories that suit: a live category of the user, or the live one the merges of a merged one end at, other than the main one, neither above nor below it, each once. They SHALL be judged on the final categories, once every merge is followed and a proposed main category matched by its name (RG-54). The others, an unknown id included, SHALL be ignored without rejecting the answer, while an unknown main category still rejects it. Only the main category can be a proposal. When the user corrected the categories by hand, the answer SHALL change none of them; otherwise its other categories replace those of the former analysis (RG-35, RG-50, RG-53, RG-60, RG-61, RG-74, RG-90).

#### Scenario: An item is filed in its main category and another
- **GIVEN** a `submitted` item and a valid response choosing « Plantes », and « Cuisine » as another category
- **WHEN** the batch is applied
- **THEN** the item has the category « Plantes » and « Cuisine » as its other category, and `user_edited` stays empty

#### Scenario: A third other category is ignored
- **GIVEN** a valid response choosing « Plantes » and three other live categories, the latest created first
- **WHEN** the batch is applied
- **THEN** the item has the first two of the answer as other categories

#### Scenario: Another category that does not suit is ignored
- **GIVEN** valid responses choosing « Java & Spring », whose other categories are in turn an unknown id, a category of another user, one deleted by hand, « Java & Spring » itself, « Dev » above it and a category below it
- **WHEN** the batch is applied
- **THEN** every item is `analyzed` with `attempts` 0, in « Java & Spring » only

#### Scenario: A merged other category gives its target
- **GIVEN** « Balcon » merged into « Plantes », and a valid response choosing « Cuisine » and « Balcon » as another category
- **WHEN** the batch is applied
- **THEN** the item has « Plantes » as its other category

#### Scenario: Two ids that end at the same category count once
- **GIVEN** « Balcon » merged into « Plantes », and a valid response choosing « Cuisine », with « Balcon », « Plantes » and « Jeux vidéo » as other categories
- **WHEN** the batch is applied
- **THEN** the item has « Plantes » and « Jeux vidéo » as other categories

#### Scenario: Another category that ends at the main one is ignored
- **GIVEN** « Balcon » merged into « Plantes », a valid response choosing « Plantes » with « Balcon » as another category, and one proposing the root « cuisine » with « Cuisine », which exists, as another category
- **WHEN** the batch is applied
- **THEN** the first item is in « Plantes » only, the second in « Cuisine » only, and no category is created

#### Scenario: A proposed main category goes with an existing one
- **GIVEN** a valid response proposing the category « Photo », with « Cuisine » as another category
- **WHEN** the batch is applied
- **THEN** « Photo » exists, `proposed`, the item is filed in it, and « Cuisine » is its other category

#### Scenario: A reanalysis replaces the categories the AI gave
- **GIVEN** an `analyzed` item in « Cuisine » and « Plantes », both given by the AI, queued again
- **WHEN** a valid response choosing « Cuisine » without another category is applied
- **THEN** the item is in « Cuisine » only

#### Scenario: A new filing changes the item once
- **GIVEN** an `analyzed` item in « Cuisine » and « Plantes », both given by the AI, queued again, and a full sync done
- **WHEN** a valid response choosing « Jeux vidéo » with « Cuisine » as another category is applied, then the user syncs with the former token
- **THEN** the sync gives the item once, in « Jeux vidéo » and « Cuisine », and its `change_seq` is the only one the answer advanced

#### Scenario: An item sent back to À trier stays there
- **GIVEN** an item the user sent back to À trier, queued again, and a valid response with a main and another category
- **WHEN** the batch is applied
- **THEN** the item has its new fiche and no category at all

### Requirement: A type without a format of its own has the generic fiche
An answer that chooses a type without a template of its own, whether proposed, accepted or created by the user, SHALL be accepted with a `generic` fiche and with no other (RG-57, RG-60).

#### Scenario: A created type chosen by the AI
- **GIVEN** the created type `podcast`, and a valid response choosing it with a `generic` fiche
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with the type `podcast` and its `generic` fiche

#### Scenario: A created type given by hand
- **GIVEN** a `submitted` item whose type was corrected to `podcast`, and a response choosing `tech_article` with a `tech_article` fiche
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt, and its next request holds `type_choisi: podcast`

### Requirement: The starting descriptions reach the users who have none
At the update, each starting type without a description SHALL get the one of `metier.md` §7, and each starting sub-category that the user neither renamed, described nor deleted the one of `metier.md` §6, wherever it was moved. A description written by a user MUST NOT change, and the next incremental sync SHALL give the rows that changed (RG-51, RG-52, RG-57, RG-90).

#### Scenario: A starting sub-category without a description gets one
- **GIVEN** a database of before the update, whose user has « CI/CD » from the starting tree, without a description, moved under « Dev »
- **WHEN** the backend starts twice
- **THEN** « CI/CD » has the description of §6, is still under « Dev », and an incremental sync gives it once

#### Scenario: What the user wrote is kept
- **GIVEN** the same database, where the user described « Cloud », renamed « Ménage » to « Propreté », created another « Lille » by hand, and described the type `tip`
- **WHEN** the backend starts
- **THEN** these four rows are unchanged, `updated_at` included

#### Scenario: An updated tree and a new one say the same
- **GIVEN** a user of before the update who changed nothing, and a user created after it
- **WHEN** their categories and the types are listed
- **THEN** each starting sub-category and type has the same description for both
