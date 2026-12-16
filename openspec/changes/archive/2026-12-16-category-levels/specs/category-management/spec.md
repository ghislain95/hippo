# category-management Specification (delta)

## MODIFIED Requirements

### Requirement: The categories are listed flat
`GET /api/categories` SHALL answer every live category of the user, active and proposed, in creation order, flat with `parent_id`, each as the sync answers it: its own and displayed colours, and the count of the user's live items in it and in every category below it, private ones included. A category without a colour of its own SHALL be displayed in the colour of the nearest category above it that has one and, when none has, in the default category colour `#3F71D3`, the Dev blue of the category palette. Another user's categories MUST NOT be answered (RG-51, RG-59, RG-90).

#### Scenario: The starting tree is listed
- **GIVEN** a user just created
- **WHEN** the user lists the categories
- **THEN** the answer is `200` with the 24 starting categories in creation order, each subcategory with the `parent_id` of its root, `color` null and the `display_color` of its root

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

### Requirement: A merge moves what the category holds, then deletes it
Merging SHALL move every live item, private ones included, and every live category directly under the category, each with all that is below it, into the target, delete the category, and answer `200` with the target, whose name, colour and description MUST NOT change; a category may be merged into any category that is not below it, its own parent and those above included. It is all or nothing (RG-72, RG-74).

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

## REMOVED Requirements

### Requirement: A category is created active
**Reason**: the tree has no maximum depth any more (RG-51, ADR-0042).
**Migration**: replaced by « A category is created active, at any level », which keeps its other scenarios.

### Requirement: A category moves within two levels
**Reason**: the tree has no maximum depth any more, and a category moves with what is below it (RG-51, ADR-0042).
**Migration**: replaced by « A category moves under any other, with all it holds », which keeps its other scenarios; `category-too-deep` becomes `category-loop`.

### Requirement: A merge is refused when it makes no sense
**Reason**: a merge can no longer be too deep (RG-51, ADR-0042).
**Migration**: replaced by « A merge is refused when its target cannot be one », which keeps its other scenarios.

## ADDED Requirements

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
