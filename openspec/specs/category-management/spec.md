# category-management Specification

## Purpose
Describes how the user keeps the tree of categories in order: listing it, creating, renaming, moving, describing and recolouring a category, accepting what the AI proposed, deleting an empty category and merging one into another.

Terms used below: **the user** is the authenticated user, **another user** a second user of the same database; a **live** row is not deleted; a **root** has no parent; a category **merged** was deleted by a merge, **deleted by hand** by `DELETE`; **creating**, **editing**, **deleting** and **merging** are `POST /api/categories`, `PATCH` and `DELETE /api/categories/{category_id}`, `POST /api/categories/{category_id}/merge`; **writes nothing** means that the next sync with the token of a sync done just before answers an empty page. Every scenario runs on a real SQLite database with every migration applied; proposed categories and the other user's data are written by test fixtures.

Unless a scenario says « a user just created » or « a new user », its users have the former starting tree: the 24 categories of two levels `docs/metier.md` § 6 held before 16 December 2026, which the only user in production has.

## Requirements

### Requirement: The categories are listed flat
`GET /api/categories` SHALL answer every live category of the user, active and proposed, in creation order, flat with `parent_id`, each as the sync answers it: its own and displayed colours, and the count of the user's live items in it and in every category below it, private ones included. A category without a colour of its own SHALL be displayed in the colour of the nearest category above it that has one and, when none has, in the default category colour `#3F71D3`, the blue of the category palette. Another user's categories MUST NOT be answered (RG-51, RG-59, RG-90).

#### Scenario: The starting tree is listed
- **GIVEN** a user just created
- **WHEN** the user lists the categories
- **THEN** the answer is `200` with the 25 starting categories in creation order, each under the parent `metier.md` §6 gives it, « Java & Spring » under « Dev », itself under « Tech », and each without a colour of its own with `color` null and the `display_color` of the nearest one above that has one

#### Scenario: A proposed category is listed with its reason
- **GIVEN** a proposed category « Kubernetes » under « Infra & DevOps », with a reason
- **WHEN** the user lists the categories
- **THEN** it is answered `proposed` with its `proposal_reason` and its `parent_id`

#### Scenario: A deleted or merged category is not listed
- **GIVEN** a category deleted by hand and a category merged into another
- **WHEN** the user lists the categories
- **THEN** neither is answered

#### Scenario: The list counts live items, private ones included
- **GIVEN** a root with a private item and a deleted item, and its subcategory with a public item
- **WHEN** the user lists the categories
- **THEN** the root has `item_count` 2 and the subcategory 1

#### Scenario: The list gives the colour to display
- **GIVEN** a root coloured `#3A7D44`, its subcategory without colour, a root without colour and its subcategory without colour
- **WHEN** the user lists the categories
- **THEN** the first subcategory has `color` null and `display_color` `#3A7D44`, and the other root and its subcategory `color` null and `display_color` `#3F71D3`

#### Scenario: Another user's categories are never listed
- **GIVEN** another user with a category « Jardin secret »
- **WHEN** the user lists the categories
- **THEN** no category « Jardin secret » is answered

#### Scenario: The list counts every level below
- **GIVEN** a root, a category under it, one under that one and a fourth under the third, with one item in each, the deepest one private
- **WHEN** the user lists the categories
- **THEN** their `item_count` are, from the root down, 4, 3, 2 and 1

#### Scenario: The list gives the colour of the nearest category above that has one
- **GIVEN** a root coloured `#3A7D44`, a category without colour under it, one coloured `#AA0000` under that one, and one without colour under the third
- **WHEN** the user lists the categories
- **THEN** their `display_color` are, from the root down, `#3A7D44`, `#3A7D44`, `#AA0000` and `#AA0000`

### Requirement: A name is unique under its parent
Creating, renaming or moving a category to a parent where another live category of the user, active or proposed, has the same normalised name MUST answer `409 name-taken` and write nothing. A deleted category's name is free (RG-54, RG-74).

#### Scenario: A name taken is refused at creation
- **GIVEN** the starting « Ménage » under « Maison & quotidien »
- **WHEN** the user creates «  menage » under it
- **THEN** the answer is `409 name-taken` and the list is unchanged

#### Scenario: A name held by a proposal is taken
- **GIVEN** a proposed root « Photo »
- **WHEN** the user creates a root « photo »
- **THEN** the answer is `409 name-taken`

#### Scenario: The same name is free under another parent
- **WHEN** the user creates « Cloud » under « Dev », while « Infra & DevOps » holds one
- **THEN** the answer is `201`

#### Scenario: The name of a deleted category is free
- **GIVEN** « Plantes » deleted by hand
- **WHEN** the user creates a root « Plantes »
- **THEN** the answer is `201` with another id

#### Scenario: A created category is matched by a later proposal
- **GIVEN** « Rust » created under « Dev », and a valid response proposing « rust » under « Dev »
- **WHEN** the batch is applied
- **THEN** the item is filed in the created « Rust » and no category is created

#### Scenario: Renaming to a taken name is refused
- **WHEN** the user renames « Cloud » to « ci/cd », a name its parent already holds
- **THEN** the answer is `409 name-taken` and « Cloud » is unchanged

#### Scenario: Moving where the name is taken is refused
- **GIVEN** « Cloud » created under « Dev »
- **WHEN** the user moves it under « Infra & DevOps »
- **THEN** the answer is `409 name-taken` and it stays under « Dev »

#### Scenario: Only the final parent counts
- **GIVEN** « Cloud » under « Infra & DevOps »
- **WHEN** the user edits it with the name « CI/CD » and the parent « Dev »
- **THEN** the answer is `200` with « CI/CD » under « Dev », although « Infra & DevOps » holds a « CI/CD »

### Requirement: A name is trimmed and fits on one line
A name SHALL be stored without surrounding white space, its inner spaces kept, and be, once trimmed, 1 to 50 characters with at least one visible one and no line break nor control character; any other name MUST answer `400 about:blank` and write nothing (RG-09, RG-74).

#### Scenario: A name is trimmed
- **WHEN** the user creates «  Jeux  de société  »
- **THEN** the category is named « Jeux  de société »

#### Scenario: A name of 50 characters is accepted
- **WHEN** the user creates a category named by 50 accented characters surrounded by spaces
- **THEN** the answer is `201` with the 50 characters

#### Scenario: A name of 51 characters is refused
- **WHEN** the user creates, then renames a category to, a name of 51 characters
- **THEN** both answers are `400 about:blank` and nothing is written

#### Scenario: A blank name is refused
- **WHEN** the user creates categories named by nothing, by spaces, and by a zero-width space alone
- **THEN** each answer is `400 about:blank`

#### Scenario: A name on several lines is refused
- **WHEN** the user creates categories whose name holds a line feed, a tab, U+0085, U+2028 and a NUL character
- **THEN** each answer is `400 about:blank`

### Requirement: A description is trimmed and holds 200 characters at most
A description SHALL be stored without surrounding white space, 200 characters at most once trimmed; blank or null, it is cleared. A longer one, or one with a control character other than a line break or a tab, MUST answer `400 about:blank` and write nothing (RG-09, RG-74).

#### Scenario: A description is trimmed and changed
- **WHEN** the user edits « Cuisine » with the description «  Recettes d'ici.  »
- **THEN** the answer is `200` with « Recettes d'ici. »

#### Scenario: A blank or null description is cleared
- **WHEN** the user edits « Cuisine » with the description «   », and « Plantes » with null
- **THEN** both have `description` null

#### Scenario: A description of 201 characters is refused
- **WHEN** the user edits « Cuisine » with a description of 201 characters
- **THEN** the answer is `400 about:blank` and the description is unchanged

#### Scenario: A description with a control character is refused
- **WHEN** the user edits « Cuisine » with a description that holds a NUL character
- **THEN** the answer is `400 about:blank`

### Requirement: A colour is a six-digit hexadecimal colour
A colour SHALL be `#` and six hexadecimal digits, stored in upper case; null inherits the colour of the nearest category above it that has one. Any other value MUST answer `400 about:blank` and write nothing (RG-59).

#### Scenario: A colour is stored in upper case
- **WHEN** the user edits « Cuisine » with the colour `#3a7d44`
- **THEN** the answer is `200` with `color` and `display_color` `#3A7D44`

#### Scenario: A null colour inherits again
- **GIVEN** a root coloured `#3A7D44` and its subcategory coloured `#AA0000`
- **WHEN** the user edits the subcategory with the colour null
- **THEN** it is answered with `color` null and `display_color` `#3A7D44`

#### Scenario: A malformed colour is refused
- **WHEN** the user edits « Cuisine » with the colours `red`, `#FFF`, `#GGGGGG` and an empty text
- **THEN** each answer is `400 about:blank` and the colour is unchanged

### Requirement: An edit applies every member it carries, all or nothing
Editing SHALL apply every member of the body together and answer `200` with the category; an absent member changes nothing, a refused member applies none. A body that changes nothing MUST write nothing (RG-72, RG-90).

#### Scenario: Several members are applied together
- **WHEN** the user edits « Cloud » with another name, description, colour and parent
- **THEN** the answer holds the four, a later `updated_at`, and the same `status`

#### Scenario: A refused member applies none
- **WHEN** the user edits « Cloud » with a new description and an unknown parent
- **THEN** the answer is `400 unknown-category` and the description is unchanged

#### Scenario: An edit that changes nothing writes nothing
- **WHEN** the user edits « Cuisine » with its current name surrounded by spaces, its current description, parent and colour, and the status `active`
- **THEN** the answer is `200` with the category unchanged, `updated_at` included, and it writes nothing

### Requirement: Accepting and renaming make a proposal active
Sending `status` `active`, or a name that differs once trimmed from the stored name trimmed, SHALL make a proposed category `active`, its `proposal_reason` kept; moving, describing or recolouring it MUST NOT, and the status of no category above it changes. An active category never becomes proposed (RG-72).

#### Scenario: A proposal is accepted
- **GIVEN** a proposed « Kubernetes » under « Infra & DevOps »
- **WHEN** the user edits it with the status `active`
- **THEN** it is `active` with its name and its reason

#### Scenario: Renaming a proposal accepts it
- **GIVEN** a proposed root « Photo »
- **WHEN** the user renames it « Photographie »
- **THEN** it is « Photographie », `active`

#### Scenario: Changing the case of a name is a rename
- **GIVEN** a proposed root « photo »
- **WHEN** the user renames it « Photo »
- **THEN** it is « Photo », `active`

#### Scenario: Moving, describing or recolouring does not accept
- **GIVEN** a proposed « Kubernetes » under « Infra & DevOps »
- **WHEN** the user moves it under « Dev », then describes it, then recolours it
- **THEN** it has these values and is still `proposed`

#### Scenario: Edge spaces written by the AI are no rename
- **GIVEN** a proposed root stored with the name « Photo » preceded by a space
- **WHEN** the user edits it with the name « Photo » and a colour
- **THEN** it has the colour and is still `proposed`

#### Scenario: Accepting a subcategory leaves its root proposed
- **GIVEN** a proposed root « Photo » and its proposed subcategory « Argentique »
- **WHEN** the user accepts « Argentique »
- **THEN** « Argentique » is `active` and « Photo » still `proposed`

#### Scenario: Another status is refused
- **WHEN** the user edits « Cuisine » with the status `proposed`
- **THEN** the answer is `400 about:blank` and « Cuisine » is still `active`

#### Scenario: Accepting a category leaves every category above it proposed
- **GIVEN** a proposed root « Photo », a proposed « Argentique » under it and a proposed « Labo » under « Argentique »
- **WHEN** the user accepts « Labo »
- **THEN** « Labo » is `active`, « Argentique » and « Photo » still `proposed`

### Requirement: Only an empty category is deleted
Deleting SHALL answer `204` and delete for good a category, active or proposed, with no live item of the user, private ones and those it is only another category of included, and no live subcategory, proposed ones included; otherwise it MUST answer `409 category-not-empty` and write nothing (RG-50, RG-74).

#### Scenario: An empty category is deleted
- **WHEN** the user deletes « Plantes », which holds nothing
- **THEN** the answer is `204`, and the list and the next référentiel no longer hold it

#### Scenario: An empty proposal is deleted
- **GIVEN** a proposed category whose only item was moved elsewhere
- **WHEN** the user deletes it
- **THEN** the answer is `204`, and neither the list nor the review holds it

#### Scenario: A category with an item is kept
- **GIVEN** an item in « Plantes »
- **WHEN** the user deletes « Plantes »
- **THEN** the answer is `409 category-not-empty` and « Plantes » is still listed

#### Scenario: A private item keeps its category
- **GIVEN** a private item given the category « Plantes »
- **WHEN** the user deletes « Plantes »
- **THEN** the answer is `409 category-not-empty`

#### Scenario: A proposed subcategory keeps its root from being deleted
- **GIVEN** a root « Photo » whose only subcategory is proposed and empty
- **WHEN** the user deletes « Photo »
- **THEN** the answer is `409 category-not-empty`

#### Scenario: A deleted item does not keep its category
- **GIVEN** a deleted item that was the only one of « Plantes », and a deleted item whose tombstone still references it
- **WHEN** the user deletes « Plantes »
- **THEN** the answer is `204`

#### Scenario: A category an analysis just filled is kept
- **GIVEN** « Plantes » listed empty, then a valid response choosing it, applied
- **WHEN** the user deletes « Plantes »
- **THEN** the answer is `409 category-not-empty`

#### Scenario: Another category of an item is kept
- **GIVEN** a private item in « Maison », and in « Plantes » as another category
- **WHEN** the user deletes « Plantes », then once the item is no longer in it
- **THEN** the answers are `409 category-not-empty`, « Plantes » still among the item's categories, then `204`

### Requirement: Deleting a category is repeatable
Deleting a category already deleted by hand or merged, and not purged yet, SHALL answer `204` and write nothing; an unknown or purged one `404` (RG-74, RG-79).

#### Scenario: Deleting a category twice
- **GIVEN** « Plantes » deleted by hand
- **WHEN** the user deletes it again
- **THEN** the answer is `204`, and it writes nothing

#### Scenario: Deleting a merged category
- **GIVEN** « Cuisine » merged into « Plantes »
- **WHEN** the user deletes « Cuisine »
- **THEN** the answer is `204`, it writes nothing, and the AI's answers naming it are still filed in « Plantes »

#### Scenario: Deleting a purged category
- **GIVEN** a category deleted 31 days ago and purged
- **WHEN** the user deletes it
- **THEN** the answer is `404`

### Requirement: The tombstone of a category holds no content
A category deleted by hand or merged SHALL keep no name, description, reason nor colour in the database, and another live category MAY take its name (RG-79).

#### Scenario: A deleted category leaves no content
- **GIVEN** a category named `zanzibar`, described `zanzibar`, proposed for the reason `zanzibar`
- **WHEN** the user deletes it
- **THEN** no row of the database's categories holds `zanzibar`, and a restart of the service changes nothing

#### Scenario: A merged category leaves no content
- **GIVEN** a root named `zanzibar` with a subcategory described `zanzibar`, and another root with a subcategory of the same name as the latter
- **WHEN** the user merges the first root into the other
- **THEN** no row of the database's categories holds `zanzibar`

### Requirement: A merge moves what the category holds, then deletes it
Merging SHALL move every live item, private ones included, and every live category directly under the category, each with all that is below it, into the target, delete the category, and answer `200` with the target, whose name, colour and description MUST NOT change; the target takes the place of the category among the other categories of an item too, and an item is then in the target once, as its main category when either was; a category may be merged into any category that is not below it, its own parent and those above included. It is all or nothing (RG-50, RG-72, RG-74).

#### Scenario: A proposal is merged into a category
- **GIVEN** a proposed « K8s » with two items, one private, and an active « Kubernetes », described and coloured, with one
- **WHEN** the user merges « K8s » into « Kubernetes »
- **THEN** the answer is « Kubernetes » unchanged but `item_count` 3, the three items are in it, and « K8s » is neither listed nor in the review

#### Scenario: Subcategories move under the target
- **GIVEN** « Dev » with items in its subcategories
- **WHEN** the user merges « Dev » into « IA »
- **THEN** its subcategories are under « IA » with the same ids, colours and items, and take the displayed colour of « IA » when they have none

#### Scenario: A subcategory is merged into its own root
- **GIVEN** an item in « Cloud »
- **WHEN** the user merges « Cloud » into « Infra & DevOps »
- **THEN** the item is in « Infra & DevOps » itself

#### Scenario: A root without subcategory is merged into a subcategory
- **GIVEN** an item in « Cuisine »
- **WHEN** the user merges « Cuisine » into « Astuces pratiques »
- **THEN** the item is in « Astuces pratiques »

#### Scenario: The items go to the target, not to its subcategory of the same name
- **GIVEN** a root « Cloud » with an item, and « Infra & DevOps » with its subcategory « Cloud »
- **WHEN** the user merges the root into « Infra & DevOps »
- **THEN** the item is in « Infra & DevOps » itself

#### Scenario: An item being analysed moves with its category
- **GIVEN** a `submitted` item queued again from « Cuisine », then « Cuisine » merged into « Plantes »
- **WHEN** its request is reported in error
- **THEN** the item is `extracted`, in « Plantes », with its fiche

#### Scenario: A merge that fails writes nothing
- **GIVEN** a database that refuses the write of the second item of « Cuisine »
- **WHEN** the user merges « Cuisine » into « Plantes »
- **THEN** the answer is `500`, both items are in « Cuisine », and « Cuisine » is listed

#### Scenario: A category with subcategories is merged into a subcategory
- **GIVEN** « Cuisine » holding « Desserts », with one item in each
- **WHEN** the user merges « Cuisine » into « Astuces pratiques »
- **THEN** the item of « Cuisine » is in « Astuces pratiques », and « Desserts » is under it with the same id and its item

#### Scenario: A subcategory moved by a merge keeps what is below it
- **GIVEN** « Dev » holding « Java & Spring », which holds « Spring Boot », with an item
- **WHEN** the user merges « Dev » into « IA »
- **THEN** « Java & Spring » is under « IA », « Spring Boot » still under « Java & Spring », and the item is unchanged, its `updated_at` included

#### Scenario: A merge replaces the category among the others of an item
- **GIVEN** an item in « IA », and in « K8s » and « Dev » as other categories
- **WHEN** the user merges « K8s » into « Kubernetes »
- **THEN** the item is in « IA », with « Dev » and « Kubernetes » as other categories, and « Kubernetes » counts it

#### Scenario: An item in both categories is in the target once
- **GIVEN** three items: one in « K8s » and in « Kubernetes » as another category; one in « Kubernetes » and in « K8s » as another; one in « IA », and in both as others
- **WHEN** the user merges « K8s » into « Kubernetes »
- **THEN** the first two are in « Kubernetes » without another category, the third in « IA » with « Kubernetes » as its only other, and « Kubernetes » has `item_count` 3

#### Scenario: The other categories follow the subcategories reunited
- **GIVEN** « Photo » and « Dev », each holding « Outils », and an item in « IA », and in the « Outils » of « Photo » as another category
- **WHEN** the user merges « Photo » into « Dev »
- **THEN** the item has the « Outils » of « Dev » as its only other category, and its `user_edited` is unchanged

### Requirement: A merge reunites the subcategories of the same name
A category directly under the merged one whose normalised name a live category directly under the target has SHALL be merged into it: its items move there and it is deleted; the target's keeps its name, colour and description. The categories under these two SHALL be reunited in the same way, level after level. The merged category itself MUST NOT count among those under the target: merged into a category above it, it gives its place to a category of the same name that it holds (RG-54, RG-74).

#### Scenario: Subcategories of the same normalised name are reunited
- **GIVEN** « Dev » with « Outils », two items, and « Photo » with « OUTILS » and « Argentique », one item in each
- **WHEN** the user merges « Photo » into « Dev »
- **THEN** « Dev » has one « Outils », its own, with three items, and « Argentique » with its item

#### Scenario: A deleted subcategory of the target reunites nothing
- **GIVEN** « Dev » whose « Outils » was deleted by hand, and « Photo » with « Outils »
- **WHEN** the user merges « Photo » into « Dev »
- **THEN** the « Outils » of « Photo » moves under « Dev » with its id

#### Scenario: Subcategories are reunited level after level
- **GIVEN** « Dev » holding « Outils », which holds « Tests », and « Photo » holding « outils », which holds « TESTS » and « Retouche », with one item in each of the seven
- **WHEN** the user merges « Photo » into « Dev »
- **THEN** « Dev » has one « Outils », its own, with two items of its own, which has one « Tests », its own, with two items, and « Retouche », with the same id and its item

#### Scenario: A category merged into its parent gives its place to the one of the same name it holds
- **GIVEN** « Infra & DevOps » holding « Cloud », which holds « cloud », with one item in each of the last two
- **WHEN** the user merges « Cloud » into « Infra & DevOps »
- **THEN** the item of « Cloud » is in « Infra & DevOps » itself, « cloud » is directly under it with the same id and its item, and « Cloud » is no longer listed

#### Scenario: A category merged above its parent is reunited with the branch it leaves
- **GIVEN** « Tech » holding « Dev », which holds « Outils », which holds another « Dev », which holds another « Outils », with one item in each of the last two
- **WHEN** the user merges the first « Outils » into « Tech »
- **THEN** the item of the second « Dev » is in the first, the second « Outils » is directly under the first « Dev » with the same id and its item, and neither the first « Outils » nor the second « Dev » is listed

### Requirement: An active category makes the proposal it is merged into active
A proposed target SHALL become `active` when the category merged into it is active, and so SHALL a proposed subcategory, at any level, when the one reunited with it is; no other status changes (RG-72, RG-74).

#### Scenario: An active category makes a proposed target active
- **GIVEN** an active « Cuisine » and a proposed root « Recettes »
- **WHEN** the user merges « Cuisine » into « Recettes »
- **THEN** « Recettes » is `active`

#### Scenario: A proposal leaves a proposed target proposed
- **GIVEN** two proposed roots
- **WHEN** the user merges one into the other
- **THEN** the target is still `proposed`

#### Scenario: Each reunited pair is considered on its own
- **GIVEN** a proposed root with an active « Outils » and a proposed « Argentique », and a proposed target with « Outils » and « Argentique », both proposed
- **WHEN** the user merges the first into the target
- **THEN** the target's « Outils » is `active`, and « Argentique » and the target still `proposed`

#### Scenario: A subcategory made active leaves its root proposed
- **GIVEN** an active « Cuisine » and a proposed subcategory of a proposed root
- **WHEN** the user merges « Cuisine » into the subcategory
- **THEN** the subcategory is `active` and its root still `proposed`

#### Scenario: A pair reunited two levels down is considered on its own
- **GIVEN** a proposed root holding a proposed « Outils », which holds an active « Tests », and a proposed target holding the same two, both proposed
- **WHEN** the user merges the first into the target
- **THEN** the target's « Tests » is `active`, and its « Outils » and the target still `proposed`

### Requirement: A merge keeps pins, corrections and analyses
A merge SHALL leave the pin, the manual corrections, the analysis date, the status and the fiche of every item it moves unchanged, queue nothing for analysis, and list no item again in the review (RG-61, RG-70, RG-74, RG-77).

#### Scenario: Pins and corrections are kept
- **GIVEN** a pinned item of « Cuisine » with a category corrected by hand, and an item without any correction
- **WHEN** the user merges « Cuisine » into « Plantes »
- **THEN** the first is pinned, first in « Plantes », with the same `user_edited`, and the second has an empty one

#### Scenario: A corrected category stays locked on the target
- **GIVEN** an item whose category was corrected to « Cuisine », merged into « Plantes »
- **WHEN** a reanalysis answers another category
- **THEN** the item stays in « Plantes »

#### Scenario: A merge brings nothing back to the review
- **GIVEN** analysed items of « Cuisine » and a review completed
- **WHEN** the user merges « Cuisine » into « Plantes »
- **THEN** the review lists no item, and no item is queued

### Requirement: A merge sent again answers its target
Merging a category already merged, and not purged yet, into the live category that is the final target of its merges SHALL answer `200` with that category and write nothing; into any other one, `404` (RG-74).

#### Scenario: A merge sent twice
- **GIVEN** « Cuisine » merged into « Plantes »
- **WHEN** the user merges « Cuisine » into « Plantes » again
- **THEN** the answer is `200` with « Plantes », and it writes nothing

#### Scenario: A merge sent again after the target was merged
- **GIVEN** « Cuisine » merged into « Plantes », then « Plantes » into « Jeux vidéo »
- **WHEN** the user merges « Cuisine » into « Jeux vidéo », then into « Dev »
- **THEN** the answers are `200` with « Jeux vidéo », then `404`

#### Scenario: A merge of a category deleted by hand
- **GIVEN** « Cuisine » deleted by hand
- **WHEN** the user merges « Cuisine » into « Plantes »
- **THEN** the answer is `404`

### Requirement: The bodies follow the contract strictly
A body with an undeclared member, data after the value, a wrong type, a missing required member, null for a member that cannot be cleared, or without any member for an edit MUST answer `400 about:blank` and write nothing (ADR-0017).

#### Scenario: A creation outside the contract is refused
- **WHEN** the user creates with `{}`, a null name, a numeric name, an undeclared member `status`, and data after the object
- **THEN** each answer is `400 about:blank` and the list is unchanged

#### Scenario: An edit outside the contract is refused
- **WHEN** the user edits « Cuisine » with `{}`, a null name, a null status, and an undeclared member
- **THEN** each answer is `400 about:blank` and « Cuisine » is unchanged

#### Scenario: A merge outside the contract is refused
- **WHEN** the user merges « Cuisine » with `{}`, a null target, a target of `0`, and an undeclared member
- **THEN** each answer is `400 about:blank` and « Cuisine » is still listed

#### Scenario: The refusals come in a fixed order
- **WHEN** the user edits an unknown category with a malformed colour, then an unknown category with a taken name, then « Cloud » with an unknown parent and a taken name, then « Cuisine » under itself with a taken name
- **THEN** the answers are `400 about:blank`, `404`, `400 unknown-category`, `400 category-loop`

### Requirement: Only the owner manages a category
Every category operation SHALL require the token, and answer `404` for a category of its path that is unknown, deleted (`DELETE` and a merge sent again excepted) or another user's, writing nothing; an arrangement answers `400 unknown-category` for one in its body (RG-90).

#### Scenario: The category operations need the token
- **WHEN** a client sends each of the six operations without a token, then with a wrong one
- **THEN** each answer is `401` and nothing is written

#### Scenario: Another user's category is not found
- **GIVEN** another user's empty category
- **WHEN** the user edits, deletes and merges it, then names it in an arrangement as a category to move, as a parent and as a sibling
- **THEN** the first three answers are `404`, the others `400 unknown-category`, and the other user's categories and items are unchanged

#### Scenario: A deleted category is not edited
- **GIVEN** a category deleted by hand and a merged one
- **WHEN** the user edits each
- **THEN** both answers are `404`

#### Scenario: A merged category cannot be chosen by hand
- **GIVEN** « Cuisine » merged into « Plantes »
- **WHEN** the user gives an item the category « Cuisine »
- **THEN** the answer is `400 unknown-category` and the item is unchanged

### Requirement: Managing categories sends nothing to the AI and logs no content
No category operation SHALL call the AI service nor queue an item; their log lines and error answers MUST hold ids and counts only, never a name, description, colour or title (RG-12, RG-56, ADR-0027).

#### Scenario: Managing categories sends nothing to the AI
- **GIVEN** public and private items, analysed and waiting
- **WHEN** the user creates, edits, arranges, merges, deletes and lists categories
- **THEN** the AI service receives no call and no item changes its status

#### Scenario: Managing categories logs no content
- **GIVEN** a category named and described `zanzibar` with an item titled `zanzibar`, and the log level `debug`
- **WHEN** the user creates, edits, arranges, merges and deletes it, with refused requests of each kind, and one that fails on a database error
- **THEN** no log line nor problem body contains `zanzibar`

### Requirement: The starting roots carry the colours of the category palette
Nine categories of the starting tree of `metier.md` §6 SHALL each carry their own colour of the category palette: Tech `#3F71D3`, IA `#895FC9`, Infra & DevOps `#088187`, Actus `#667789`, Maison & quotidien `#946F04`, Cuisine `#BC5805`, Plantes `#32851B`, Jeux vidéo `#AD52A7`, Voyages & sorties `#C64955`; the others, Dev included, have no colour of their own and inherit the nearest one above. A new user SHALL get them with the starting tree. A database migrated from version 13 SHALL give its palette colour to each live root of each user that was seeded with the starting tree of before (nine roots, Dev `#3F71D3` and Actu tech `#667789` in place of Tech and Actus), still has no colour of its own and still bears exactly the name of one of these roots; a root the user or the AI created, a root renamed (case included), moved under another root, deleted, merged or already coloured MUST keep its colour, and this migration MUST NOT change any member of a category but its colour, its `updated_at` and its modification sequence. The migration runs once: a colour the user changes afterwards MUST NOT be given back (RG-59, RG-90, ADR-0032).

#### Scenario: A new user's starting roots carry their palette colour
- **GIVEN** a user just created
- **WHEN** the user lists the categories
- **THEN** each of the nine categories of the palette has `color` and `display_color` its colour; « Dev » and its subcategories have `color` null and `display_color` `#3F71D3`, the colour of « Tech »; and each other category `color` null and the `display_color` of the one it is under

#### Scenario: An existing starting tree gets the palette
- **GIVEN** a database at version 13 whose user has the 24 starting categories of before, untouched, without colour
- **WHEN** the backend migrates it and the user lists the categories
- **THEN** each root has its palette colour and each subcategory `color` null and the `display_color` of its root

#### Scenario: A starting root renamed, moved or coloured by the user is left as it is
- **GIVEN** a database at version 13 where the user renamed « Actu tech » to « actu tech » and « Plantes » to « Plantes vertes », moved « Cuisine » under « Maison & quotidien », coloured « Infra & DevOps » `#AA0000` and its subcategory « Modèles » of « IA » `#123456`
- **WHEN** the backend migrates it and the user lists the categories
- **THEN** « actu tech », « Plantes vertes » and « Cuisine » have `color` null, « Cuisine » the `display_color` `#946F04` of « Maison & quotidien », « actu tech » and « Plantes vertes » `#3F71D3`; « Infra & DevOps » keeps `#AA0000` and its subcategories display it; « Modèles » keeps `#123456`; « Dev », « IA », « Maison & quotidien » and « Voyages & sorties » have their palette colour

#### Scenario: A root created later keeps no colour, even under a starting name
- **GIVEN** a database at version 13 where, after « Plantes » was renamed, the user created a root « Plantes », and the AI proposed a root
- **WHEN** the backend migrates it and the user lists the categories
- **THEN** both have `color` null and `display_color` `#3F71D3`

#### Scenario: A deleted or merged starting root gets no colour
- **GIVEN** a database at version 13 where « Jeux vidéo » was merged into « IA » and its tombstone still bears its name, and another category was deleted by hand
- **WHEN** the backend migrates it
- **THEN** neither tombstone has a colour, and neither is listed

#### Scenario: Every user's starting roots get their colour
- **GIVEN** a database at version 13 with two users, the second with its starting root « Cuisine » without colour and a root of its own
- **WHEN** the backend migrates it and each user lists the categories
- **THEN** the second user's « Cuisine » has `#BC5805` and its own root `display_color` `#3F71D3`, and each user's list holds only its own categories

#### Scenario: The palette is given once
- **GIVEN** a database migrated from version 13, where the user then edits « Cuisine » with the colour null and « Voyages & sorties » with `#AA0000`
- **WHEN** the backend starts again and the user lists the categories
- **THEN** « Cuisine » has `color` null and `display_color` `#3F71D3`, « Voyages & sorties » `#AA0000`, and its subcategory « Lille » the `display_color` `#AA0000`

### Requirement: A category is created active, at any level
Creating SHALL answer `201` with an `active` category of the user, a root or under any live category of the user, at any level, active or proposed, whose status does not change. A parent that is unknown, deleted, merged or another user's MUST answer `400 unknown-category`; nothing is written then (RG-51, RG-72, RG-90).

#### Scenario: A root category is created
- **WHEN** the user creates « Photo » without a parent
- **THEN** the answer is `201` with a root « Photo », `active`, without description, colour nor reason, and the list holds it

#### Scenario: A subcategory is created with its description and colour
- **WHEN** the user creates « Rust » under « Dev » with a description and the colour `#aa0000`
- **THEN** the answer is `201` with the description, the parent and the colour `#AA0000`

#### Scenario: A category created under a proposed root leaves it proposed
- **GIVEN** a proposed root « Photo »
- **WHEN** the user creates « Argentique » under it
- **THEN** « Argentique » is `active` and « Photo » still `proposed`

#### Scenario: An unknown parent is refused at creation
- **WHEN** the user creates « Photo » under an id that does not exist, a category deleted by hand, a merged category, and another user's root
- **THEN** each answer is `400 unknown-category` and the list is unchanged

#### Scenario: A category is created at any level
- **WHEN** the user creates « Spring Boot » under « Java & Spring », then « Tests » under « Spring Boot »
- **THEN** both answers are `201` with their `parent_id`, and the list holds both

### Requirement: A category moves under any other, with all it holds
A category SHALL move under any live category of the user, at any level, active or proposed, or become a root with a null parent. Every category below it, proposed ones included, SHALL follow it; a move MUST NOT change them, except their displayed colour when it is inherited, nor any item. A parent that is the category itself or a category below it MUST answer `400 category-loop`; an unknown, deleted, merged or another user's parent `400 unknown-category`; nothing is written then (RG-51, RG-90).

#### Scenario: A subcategory moves under another root
- **WHEN** the user moves « Cloud » under « Dev »
- **THEN** the answer is `200` with the parent « Dev », and its items stay in it

#### Scenario: A subcategory becomes a root
- **WHEN** the user edits « Cloud » with the parent null
- **THEN** it is a root

#### Scenario: A root without subcategory moves under a root
- **WHEN** the user moves « Cuisine » under « Maison & quotidien »
- **THEN** it is its subcategory

#### Scenario: An unknown parent is refused at a move
- **WHEN** the user moves « Cuisine » under an id that does not exist, a category deleted by hand, a merged category, and another user's root
- **THEN** each answer is `400 unknown-category` and « Cuisine » is still a root

#### Scenario: A category moves with everything below it
- **GIVEN** a root « Tech », and a pinned item in « Java & Spring », read halfway, its category corrected by hand
- **WHEN** the user moves « Dev » under « Tech »
- **THEN** the answer is `200` with the parent « Tech », « Java & Spring » is still under « Dev », and the item is unchanged, its `updated_at`, pin, reading position and `user_edited` included

#### Scenario: A category moves under a subcategory
- **WHEN** the user moves « Cuisine » under « Cloud »
- **THEN** the answer is `200` with the parent « Cloud », which is still under « Infra & DevOps »

#### Scenario: A move that would close a loop is refused
- **GIVEN** « Tech » holding « Dev », which holds a proposed « Rust »
- **WHEN** the user moves « Tech » under itself, under « Dev » and under « Rust »
- **THEN** each answer is `400 category-loop` and nothing moved

#### Scenario: A proposal created meanwhile follows the move
- **GIVEN** « Cuisine », listed without subcategory, then a valid response proposing « Desserts » under it, applied
- **WHEN** the user moves « Cuisine » under « Maison & quotidien »
- **THEN** the answer is `200`, and « Desserts » is under « Cuisine », still `proposed`

#### Scenario: A category moved while a batch was out receives its answers
- **GIVEN** a `submitted` item, « Dev » moved under « Tech » after the batch left, and a valid response choosing « Java & Spring »
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` in « Java & Spring » with `attempts` 0, and « Java & Spring » is still under « Dev », under « Tech »

### Requirement: A merge is refused when its target cannot be one
Merging a category into itself or a category below it, at any level, MUST answer `400 invalid-merge-target`; into an unknown, deleted, merged or another user's target `400 unknown-category`; nothing is written then (RG-51, RG-74, RG-90).

#### Scenario: A category is not merged into itself
- **WHEN** the user merges « Cuisine » into « Cuisine »
- **THEN** the answer is `400 invalid-merge-target`

#### Scenario: A root is not merged into its own subcategory
- **WHEN** the user merges « Dev » into « Java & Spring »
- **THEN** the answer is `400 invalid-merge-target` and the list is unchanged

#### Scenario: An unknown target is refused
- **WHEN** the user merges « Cuisine » into an id that does not exist, a category deleted by hand, a merged category, and another user's category
- **THEN** each answer is `400 unknown-category` and « Cuisine » is still listed

#### Scenario: A category is not merged into a category further below
- **GIVEN** « Tech » holding « Dev », which holds « Java & Spring »
- **WHEN** the user merges « Tech » into « Java & Spring »
- **THEN** the answer is `400 invalid-merge-target` and the list is unchanged

### Requirement: A loop in the stored tree stops no answer
No operation of the API can write a loop of categories; one written in the database by other means MUST NOT keep an answer from coming: the list, the filter of the items, the sync, the référentiel, the export and the writes SHALL end, and moving a category of the loop to the root SHALL repair it (RG-51).

#### Scenario: A loop written in the database stops no answer
- **GIVEN** two categories written by a test fixture each under the other, with one analysed public item in each, and an `extracted` one elsewhere
- **WHEN** the user lists the categories, lists the items of one of them, sends a full sync, exports, and creates a category under one of them, and the pass sends the batch of the night
- **THEN** every answer comes, the list gives both with `item_count` 2, and the items listed are the two

#### Scenario: Moving a category of a loop to the root repairs it
- **GIVEN** the same two categories
- **WHEN** the user edits one of them with the parent null
- **THEN** the answer is `200`, it is a root, and the other is under it

### Requirement: A category has an icon of its own or the nearest one above
Every answer that holds a category SHALL give its `icon`, a key of the closed list of the contract or null, and its `display_icon`: its own icon, else that of the nearest category above it that has one, else `folder`. Creating and editing SHALL accept a key of the list; null, or no icon at a creation, takes the icon of those above again. Any other value MUST answer `400 about:blank` and write nothing. Choosing an icon MUST NOT accept a proposal, and a category the AI proposes SHALL be created without an icon of its own (RG-72, RG-90, RG-130).

#### Scenario: An icon is chosen
- **WHEN** the user edits « Cuisine » with the icon `carrot`
- **THEN** the answer is `200` with `icon` and `display_icon` `carrot`, and its name, colour and description unchanged

#### Scenario: A category is created with an icon
- **WHEN** the user creates « Photo » with the icon `camera`, then « Argentique » under it without an icon
- **THEN** the answers are `201`, the first with `icon` and `display_icon` `camera`, the second with `icon` null and `display_icon` `camera`

#### Scenario: The list gives the icon of the nearest category above that has one
- **GIVEN** a root with the icon `book`, a category without icon under it, one with the icon `film` under that one, and one without icon under the third
- **WHEN** the user lists the categories
- **THEN** their `display_icon` are, from the root down, `book`, `book`, `film` and `film`, and their `icon` `book`, null, `film` and null

#### Scenario: A category without any icon shows the folder
- **GIVEN** a root without icon and its subcategory without icon
- **WHEN** the user lists the categories
- **THEN** both have `icon` null and `display_icon` `folder`

#### Scenario: A null icon inherits again
- **GIVEN** a root with the icon `book` and its subcategory with the icon `film`
- **WHEN** the user edits the subcategory with the icon null
- **THEN** it is answered with `icon` null and `display_icon` `book`

#### Scenario: The folder can be chosen against the icon above
- **GIVEN** a root with the icon `book` and its subcategory without icon
- **WHEN** the user edits the subcategory with the icon `folder`
- **THEN** it is answered with `icon` and `display_icon` `folder`

#### Scenario: An icon outside the list is refused
- **WHEN** the user edits « Cuisine » with the icons `fork.knife`, `Carrot`, an empty text and a number, then creates a category with the icon `fork.knife`
- **THEN** each answer is `400 about:blank`, the icon of « Cuisine » is unchanged and no category is created

#### Scenario: Sending the current icon writes nothing
- **GIVEN** « Cuisine » with the icon `carrot`
- **WHEN** the user edits it with the icon `carrot`
- **THEN** the answer is `200` with `updated_at` unchanged, and it writes nothing

#### Scenario: Choosing an icon does not accept a proposal
- **GIVEN** a proposed root « Photo »
- **WHEN** the user edits it with the icon `camera`
- **THEN** it has the icon and is still `proposed`

#### Scenario: A proposed category takes the icon above it
- **GIVEN** « Infra & DevOps » with the icon `server`, and a valid response proposing « Kubernetes » under it, applied
- **WHEN** the user lists the categories and reads the review
- **THEN** both answer « Kubernetes » with `icon` null and `display_icon` `server`

#### Scenario: A merge keeps the icon of the target
- **GIVEN** « Photo » with the icon `camera`, holding « Argentique » without icon, and « Cuisine » with the icon `cutlery`
- **WHEN** the user merges « Photo » into « Cuisine »
- **THEN** « Cuisine » has the icon `cutlery`, and « Argentique » is under it with `icon` null and `display_icon` `cutlery`

#### Scenario: A deleted or merged category keeps no icon
- **GIVEN** a category with an icon deleted by hand, and another one merged
- **WHEN** their rows are read in the database
- **THEN** neither has an icon

#### Scenario: Another user's icons are never answered nor inherited
- **GIVEN** another user's root with the icon `book`
- **WHEN** the user edits it with the icon `film`, then lists their own categories
- **THEN** the first answer is `404` and the root still has `book`, and no category of the list has the `display_icon` of the other user's root

### Requirement: The starting categories carry their icon
Each category of the starting tree of `metier.md` §6 SHALL carry the icon of that table, a key of the contract's list. A database migrated from version 15 SHALL give its icon to each live, active category of each user that was seeded with the starting tree and still bears exactly its starting name, « Actu tech » the icon `newspaper`, at whatever place the user moved it. A category the user or the AI created, even under a starting name, one renamed (case included), deleted or merged MUST get none; and the migration MUST NOT change any member of a category but its icon, its `updated_at` and its modification sequence: no name, parent, colour, description nor status. It runs once: an icon the user changes or clears afterwards MUST NOT be given back (RG-56, RG-90, RG-130, ADR-0032).

#### Scenario: A new user's starting categories carry their icon
- **GIVEN** a user just created
- **WHEN** the user lists the categories
- **THEN** each of the 25 has `icon` and `display_icon` the icon of the table of `metier.md` §6, each one in the contract's list

#### Scenario: An existing starting tree gets its icons
- **GIVEN** a database at version 15 whose user has the 24 starting categories of before, untouched
- **WHEN** the backend migrates it and the user lists the categories
- **THEN** each of the 24 has the icon a new user's category of the same name has, « Actu tech » `newspaper`, and the same name, parent and colour as before; its description is the one of before until the migration of the starting descriptions

#### Scenario: A starting category keeps its icon where the user moved it
- **GIVEN** a database at version 15 where the user created a root « Tech », moved « Dev », « IA », « Infra & DevOps » and « Actu tech » under it, and « Cloud » to the root
- **WHEN** the backend migrates it and the user lists the categories
- **THEN** the five moved categories have their icon and the parent the user chose, and « Tech » has `icon` null and `display_icon` `folder`

#### Scenario: A category created, renamed or proposed gets no icon of its own
- **GIVEN** a database at version 15 where the user renamed « Plantes » to « plantes » and created « Cloud » under « Dev » and « Desserts » under « Cuisine », and the AI proposed a root « Photo »
- **WHEN** the backend migrates it and the user lists the categories
- **THEN** the four have `icon` null, « plantes » and « Photo » with the `display_icon` `folder`, the new « Cloud » `code` and « Desserts » `cutlery`, while the starting « Cloud » has the icon `cloud`

#### Scenario: A deleted or merged starting category gets no icon
- **GIVEN** a database at version 15 where « Jeux vidéo » was merged into « IA » and « Lille » deleted by hand
- **WHEN** the backend migrates it
- **THEN** neither tombstone has an icon, and neither is listed

#### Scenario: Every user's starting categories get their icon
- **GIVEN** a database at version 15 with two users, the second with its starting « Cuisine » and a root « Dev » created on the date of the first user's seeding
- **WHEN** the backend migrates it and each user lists the categories
- **THEN** the second user's « Cuisine » has `cutlery` and its « Dev » `icon` null, and each list holds only its user's categories

#### Scenario: The icons are given once
- **GIVEN** a database migrated from version 15, where the user then edits « Cuisine » with the icon null and « Plantes » with `tree`
- **WHEN** the backend starts again and the user lists the categories
- **THEN** « Cuisine » has `icon` null and `display_icon` `folder`, and « Plantes » `tree`

### Requirement: A category has a position among its siblings
Every answer that holds a category SHALL give its `position` among its siblings, the roots or the categories directly under one same category: a number from 1, or null when it has none. The order of the siblings is: those with a position first, by position, then the others by name; the server gives the positions, the client sorts. A category created, proposed by the AI, moved under another parent by an edit or given another parent by a merge MUST have none, and no sibling is written for it; an edit that keeps the parent, and a merge for its target and for a category others are reunited with, MUST keep it. A database migrated from version 16 SHALL give a null position to every category, writing no row for it (RG-72, RG-74, RG-90, RG-132, ADR-0032).

#### Scenario: A category that arrives has no position
- **GIVEN** « Ménage » and « Bricolage » arranged in that order under « Maison & quotidien », and « Plantes », arranged among the roots
- **WHEN** the user creates « Jardin » under « Maison & quotidien », then moves « Plantes » under it
- **THEN** both are answered with `position` null, « Ménage » and « Bricolage » keep 1 and 2, and their `updated_at` is unchanged

#### Scenario: An edit that keeps the parent keeps the position
- **GIVEN** « Cuisine » at the position 2 among the roots
- **WHEN** the user renames it, then edits it with the parent null, which it has
- **THEN** both answers have `position` 2

#### Scenario: A merge keeps the positions of the target only
- **GIVEN** « Photo » holding « Outils », « Argentique » and « Retouche », arranged in that order, and « Dev » at the position 1 holding « Rust » and « Outils », arranged in that order
- **WHEN** the user merges « Photo » into « Dev »
- **THEN** « Dev » has the position 1, « Rust » 1, its « Outils » 2, and « Argentique » and « Retouche », now under it, none

#### Scenario: A deleted category leaves the others as they are
- **GIVEN** three roots arranged, the second one empty
- **WHEN** the user deletes the second
- **THEN** the others keep the positions 1 and 3, and their `updated_at` is unchanged

#### Scenario: An existing database gives no position
- **GIVEN** a database at version 16 with two users, their categories and a sync token of each
- **WHEN** the backend applies every migration before that of the starting descriptions, then that one too
- **THEN** every category of each user is listed with `position` null; before the last migration, each is otherwise as before and the modification sequence is unchanged; and a sync with each token answers only the starting types and sub-categories it describes

### Requirement: An arrangement moves and orders categories in one write
`PATCH /api/categories` SHALL apply together `moves`, each giving a category its new parent or none, and `orders`, each listing siblings in their order, then answer `204`. Moves are applied first; a move to the current parent changes nothing. Under the parent of an order, the listed categories that are there SHALL take the positions 1, 2, 3 and so on, and every other sibling lose its own; a listed category that is elsewhere MUST stay there unchanged. What is below a moved category follows it. Items, names, colours, icons and statuses MUST NOT change; only a category whose parent, position or displayed colour or icon changes is written, once (RG-51, RG-59, RG-72, RG-130, RG-132).

#### Scenario: Siblings take the order given
- **GIVEN** the starting roots, never arranged
- **WHEN** the user orders the roots « Cuisine », « Tech », « Plantes », « Maison & quotidien », « Voyages & sorties », « Jeux vidéo »
- **THEN** the answer is `204`, they have the positions 1 to 6 in that order, and no other category has a position

#### Scenario: A category is moved between two others
- **GIVEN** the starting tree, where « Dev », « IA », « Infra & DevOps » and « Actus » are under « Tech », and an item in the root « Plantes »
- **WHEN** the user moves « Plantes » under « Tech » and orders « Dev », « Plantes », « IA », « Infra & DevOps » and « Actus » there, in one arrangement
- **THEN** « Plantes » is under « Tech » at the position 2, with its item, whose `updated_at` is unchanged

#### Scenario: A category moved without an order has no position
- **GIVEN** « Plantes » at the position 3 among the roots, and the categories under « Tech » never arranged
- **WHEN** the user moves « Plantes » under « Tech », without an order
- **THEN** it is there with `position` null, and no other category is written

#### Scenario: Names swapped between two parents are accepted
- **GIVEN** « Outils » under « Dev » and « outils » under « Maison & quotidien »
- **WHEN** the user moves each under the parent of the other, in one arrangement
- **THEN** the answer is `204`, each is under its new parent with its own name and items, and a restart of the service changes nothing

#### Scenario: A category and its parent swap their places
- **GIVEN** « Tech » holding « Dev », which holds « Java & Spring »
- **WHEN** the user moves « Dev » to the root and « Tech » under « Dev », in one arrangement
- **THEN** the answer is `204`, « Dev » is a root holding « Java & Spring » and « Tech »

#### Scenario: A category the arrangement does not know comes last and stays where it is
- **GIVEN** the categories under « Tech » listed by the user, then a proposal « Kubernetes » filed there
- **WHEN** the user orders the ones listed
- **THEN** « Kubernetes » is still under « Tech », with `position` null

#### Scenario: A sibling moved elsewhere meanwhile stays there
- **GIVEN** « Cloud » listed under « Infra & DevOps », then moved to the root
- **WHEN** the user orders the categories of « Infra & DevOps » as listed
- **THEN** the answer is `204`, « Cloud » is still a root with `position` null, and the others are in the order given

#### Scenario: The last arrangement wins
- **GIVEN** the roots arranged, « Plantes » at the position 1
- **WHEN** the user orders the other roots without « Plantes »
- **THEN** they have the positions from 1, and « Plantes » none

#### Scenario: An arrangement does not accept a proposal
- **GIVEN** a proposed « Kubernetes » under « Infra & DevOps »
- **WHEN** the user moves it to the root and orders the roots with it
- **THEN** it has its parent null, its position, its reason, and is still `proposed`

#### Scenario: An arrangement sent again writes nothing
- **GIVEN** an arrangement with a move and two orders, applied
- **WHEN** the user sends it again
- **THEN** the answer is `204`, and no category has a new `updated_at`

### Requirement: An arrangement is refused as a whole
An arrangement SHALL be checked on the tree it would give, and write nothing when refused, in this order: `400 about:blank` outside the contract; `400 unknown-category` for a category or a parent that is unknown, deleted, merged or another user's; `400 category-loop` when a moved category would be below itself; `409 name-taken` when a moved category joins a sibling of the same normalised name. A write that fails MUST leave every category as it was (RG-51, RG-54, RG-74, RG-90, RG-132, ADR-0017).

#### Scenario: An arrangement outside the contract is refused
- **WHEN** the user sends `{}`, an undeclared member, a move without `parent_id`, a null `category_id`, an id of 0, an order without any category, the same category moved twice, the same siblings ordered twice, and the same category twice in an order
- **THEN** each answer is `400 about:blank` and the list is unchanged

#### Scenario: A category gone meanwhile refuses the arrangement
- **GIVEN** a category deleted by hand and a merged one
- **WHEN** the user moves another category and names each of them in turn as the category to move, as the parent of a move or of an order, and as a sibling
- **THEN** each answer is `400 unknown-category` and nothing moved

#### Scenario: A loop made of several moves is refused
- **GIVEN** the roots « Cuisine » and « Plantes »
- **WHEN** the user moves each under the other, in one arrangement
- **THEN** the answer is `400 category-loop` and both are still roots

#### Scenario: A name taken at the end is refused
- **GIVEN** « Outils » under « Dev » and « outils » under « Maison & quotidien »
- **WHEN** the user moves the first under « Maison & quotidien » and orders the roots, in one arrangement
- **THEN** the answer is `409 name-taken`, and neither the move nor the order is applied

#### Scenario: An arrangement that fails writes nothing
- **GIVEN** a database that refuses the write of the second category of an arrangement
- **WHEN** the user sends the arrangement
- **THEN** the answer is `500` and the list is unchanged
