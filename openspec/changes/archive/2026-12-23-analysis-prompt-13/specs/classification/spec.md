## ADDED Requirements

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

## MODIFIED Requirements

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
