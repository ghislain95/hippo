## MODIFIED Requirements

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
