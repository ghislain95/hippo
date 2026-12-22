## ADDED Requirements

### Requirement: An item can be in other categories than its main one
`secondary_category_ids` SHALL replace the other categories of the item by these live categories of the user, active or proposed, at any place of the tree, without any limit of the product; the contract takes 50 at most in one body, a technical bound. They are a set, from which the main one is left out. An unknown, deleted, merged or another user's category SHALL answer `400` with type `urn:hippo:problem:unknown-category`, and other categories for an item left without a main one `400` with type `urn:hippo:problem:no-main-category` (RG-50, RG-60, RG-73, RG-90, ADR-0052).

#### Scenario: Other categories are given
- **GIVEN** an item of the user in « IA »
- **WHEN** the user sends `{"secondary_category_ids": [<« Infra »>, <« Dev »>, <« Infra »>]}` for this item
- **THEN** the answer is `200` with `category_id` « IA » and `secondary_category_ids` holding « Dev » and « Infra » once each, ascending, and `GET /api/items/{item_id}`, the list and a sync with the former token answer the same

#### Scenario: The main category and the others are sent together
- **GIVEN** an item of the user in « IA », and in « Infra » as another category
- **WHEN** the user sends `{"category_id": <« Infra »>, "secondary_category_ids": [<« IA »>, <« Infra »>]}` for this item
- **THEN** the answer has `category_id` « Infra » and « IA » as its only other category

#### Scenario: The other categories are removed
- **GIVEN** an item of the user in « IA », and in « Infra » as another category
- **WHEN** the user sends `{"secondary_category_ids": []}` for this item
- **THEN** the answer has `category_id` « IA » and `secondary_category_ids` `[]`

#### Scenario: A category under or above the main one can be another category
- **GIVEN** « Tech » holding « Dev », and an item of the user in « Dev »
- **WHEN** the user sends `{"secondary_category_ids": [<« Tech »>]}` for this item
- **THEN** the answer is `200` with « Tech » as another category, and « Tech » counts the item once

#### Scenario: A category that is not live is refused among the others
- **GIVEN** a deleted category, a merged one, and an item of the user in « IA »
- **WHEN** the user sends for this item `secondary_category_ids` holding « Infra » and, in turn, the deleted one, the merged one and an unknown id
- **THEN** each answer is `400` with type `urn:hippo:problem:unknown-category`, and the item is unchanged

#### Scenario: Another user's category is refused among the others
- **GIVEN** a category of another user, and an item of the user in « IA »
- **WHEN** the user sends `{"secondary_category_ids": [<its id>]}` for this item
- **THEN** the answer is `400` with type `urn:hippo:problem:unknown-category`, the item is unchanged, and the other user's category counts no more items than before

#### Scenario: Other categories without a main one are refused
- **GIVEN** an item of the user in À trier, and another one in « IA »
- **WHEN** the user sends `{"secondary_category_ids": [<« Infra »>]}` for the first, and `{"category_id": null, "secondary_category_ids": [<« Infra »>]}` for the second
- **THEN** both answers are `400` with type `urn:hippo:problem:no-main-category`, and both items are unchanged

#### Scenario: Other categories outside the contract are refused
- **WHEN** the user sends, in turn, `secondary_category_ids` null alone, null beside `is_pinned`, holding a text, a null, an id below 1, then 51 ids
- **THEN** each answer is `400` with type `about:blank`, and the item is unchanged

#### Scenario: A private item is given other categories
- **GIVEN** a private item of the user in « Maison »
- **WHEN** the user sends `{"secondary_category_ids": [<« Jardin »>]}` for this item
- **THEN** the answer is `200` with « Jardin » as another category, the item still private, its `status` unchanged

## MODIFIED Requirements

### Requirement: An answered item carries its classification and its fiche
Every `Item` the API answers SHALL carry the item's content type key, category id, the ids of its other categories and of its tags in ascending order, and fiche once analysed, and `null`, `[]` and no fiche before; `last_error` SHALL be `null` or one of the codes `invalid_response`, `request_errored`, `too_long`, `storage_failed` (RG-34, RG-35, RG-36, ADR-0017, ADR-0035).

#### Scenario: An analysed item is answered with its classification
- **GIVEN** an `analyzed` item of the user with the type `tip`, a category, the tags `go` and `testing`, and a `tip` fiche
- **WHEN** the user sends `{"is_private": true}` for this item
- **THEN** the answer is `200` with `content_type` `tip`, its `category_id`, the two tag ids in ascending order, and the fiche with `template` `tip`

#### Scenario: An item not analysed yet has no classification
- **GIVEN** an `extracted` item of the user
- **WHEN** the user sends `{"is_private": true}` for this item
- **THEN** the answer is `200` with `content_type` null, `category_id` null, `secondary_category_ids` `[]`, `tag_ids` `[]` and no `fiche` member

#### Scenario: A deleted tag is not answered
- **GIVEN** an `analyzed` item of the user carrying the tags `go` and `golang`, the tag `golang` being deleted
- **WHEN** the user sends `{"is_private": true}` for this item
- **THEN** the answer's `tag_ids` holds only the id of `go`

#### Scenario: A failed item answers its error code
- **GIVEN** an item of the user `failed` after a second cut response
- **WHEN** the user sends `{"is_private": true}` for this item
- **THEN** the answer is `200` with `status` `failed` and `last_error` `too_long`

### Requirement: The category can be corrected or cleared
`category_id` SHALL make this live category of the user, active or proposed, the main one of the item, without accepting a proposed one, and leave its other categories as they are, but the one that becomes the main one; `null` SHALL move it to À trier, out of every category. An unknown, deleted or another user's category SHALL answer `400` with type `urn:hippo:problem:unknown-category` (RG-13, RG-50, RG-60, RG-73, RG-90).

#### Scenario: An item is filed in another category
- **GIVEN** an `analyzed` item of the user in the category « Dev »
- **WHEN** the user sends `{"category_id": <id of « Cuisine »>}` for this item
- **THEN** the answer is `200` with that `category_id`, and `user_edited` holding `category`

#### Scenario: An item is moved to À trier
- **GIVEN** an `analyzed` item of the user in the category « Dev »
- **WHEN** the user sends `{"category_id": null}` for this item
- **THEN** the answer is `200` with `category_id` null, and `user_edited` holding `category`

#### Scenario: A private item is given a category
- **GIVEN** a private `extracted` item of the user, in À trier
- **WHEN** the user sends `{"category_id": <id of « Maison »>}` for this item
- **THEN** the answer is `200` with that `category_id`, the item still private and `extracted`

#### Scenario: A proposed category can be chosen
- **GIVEN** a category « Œnologie » of the user with status `proposed`
- **WHEN** the user sends its id as `category_id` for one of their items
- **THEN** the answer is `200` with that `category_id`, and the category is still `proposed`

#### Scenario: Another user's category is refused
- **GIVEN** a category of another user
- **WHEN** the user sends its id as `category_id` for one of their items
- **THEN** the answer is `400` with type `urn:hippo:problem:unknown-category`, and the item is unchanged

#### Scenario: A deleted category is refused
- **GIVEN** a deleted category of the user
- **WHEN** the user sends its id as `category_id` for one of their items
- **THEN** the answer is `400` with type `urn:hippo:problem:unknown-category`

#### Scenario: A new main category leaves the others
- **GIVEN** an item of the user in « IA », and in « Infra » and « Cuisine » as other categories
- **WHEN** the user sends `{"category_id": <id of « Dev »>}`, then `{"category_id": <id of « Infra »>}`, for this item
- **THEN** the first answer has `category_id` « Dev » and both others, the second `category_id` « Infra » and « Cuisine » as its only other category

#### Scenario: À trier leaves every category
- **GIVEN** an item of the user in « IA », and in « Infra » as another category
- **WHEN** the user sends `{"category_id": null}` for this item
- **THEN** the answer is `200` with `category_id` null and `secondary_category_ids` `[]`, and neither « IA » nor « Infra » lists the item

### Requirement: Only a real change is a manual correction
A content type, category or tags set to a value different from the current one SHALL add that field (`content_type`, `category`, `tags`, the values of `CorrectedField`) to `user_edited` once. A value equal to the current one SHALL add nothing; the main category and the others count as one value, the field `category`, and the other categories, as the tags, are compared as a set. No other member SHALL ever be added to `user_edited` (RG-60, RG-71).

#### Scenario: The current category sent again is not a correction
- **GIVEN** an `analyzed` item of the user in the category « Dev », with `user_edited` empty
- **WHEN** the user sends `{"category_id": <id of « Dev »>}` for this item
- **THEN** the answer is `200` with `user_edited` empty, and the item's `change_seq` is unchanged

#### Scenario: The same tags in another order are not a correction
- **GIVEN** an item of the user carrying the tags `go` and `testing`, with `user_edited` empty
- **WHEN** the user sends `{"tags": ["testing", "Go"]}` for this item
- **THEN** the answer is `200` with `user_edited` empty

#### Scenario: A correction is recorded once
- **GIVEN** an item of the user whose `user_edited` holds `category`
- **WHEN** the user moves it to another category, then to a third one
- **THEN** `user_edited` holds `category` once

#### Scenario: Pin, annotations and note are not corrections
- **WHEN** the user sends `{"is_pinned": true, "annotations": "x", "user_note": "y"}` for one of their links
- **THEN** the answer is `200` with `user_edited` empty

#### Scenario: A corrected category survives a nightly reanalysis
- **GIVEN** an `analyzed` item of the user moved by `PATCH` to the category « Cuisine », then queued again with « Relancer »
- **WHEN** the nightly batch answers a valid response filing it in « Dev »
- **THEN** the item is `analyzed` with its new fiche and still in « Cuisine »

#### Scenario: Another category alone is a correction
- **GIVEN** an `analyzed` item of the user in « IA », with `user_edited` empty
- **WHEN** the user sends `{"secondary_category_ids": [<id of « Infra »>]}` for this item
- **THEN** the answer has `user_edited` holding `category`, and `category_id` still « IA »

#### Scenario: The same other categories in another order are not a correction
- **GIVEN** an item of the user in « IA », and in « Dev » and « Infra » as other categories, all given by fixture, with `user_edited` empty
- **WHEN** the user sends its `category_id` with `secondary_category_ids` holding « Infra », « Dev », « Infra » and « IA »
- **THEN** the answer has `user_edited` empty, and the item's `change_seq` is unchanged
