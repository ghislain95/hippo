# Delta: item-analysis

## MODIFIED Requirements

### Requirement: A response is validated in a fixed order and rejected whole
A `succeeded` request SHALL be validated in this order, the first failure rejecting the whole response: stop reason `tool_use`; exactly one call to `classify_item`; tags normalised, at least 2 distinct; the envelope schema; the fiche template consistent with the type; the type exists, and the category is a live one of the user or was merged into one (RG-74). A rejected response SHALL write nothing and count one attempt (RG-35, RG-58, ADR-0006).

#### Scenario: A response without tool call is rejected
- **GIVEN** a `submitted` item with `attempts` 0 whose response holds only text
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with `attempts` 1, `last_error` `invalid_response`, no fiche, and its batch cleared

#### Scenario: Two tool calls are rejected
- **GIVEN** a response holding two `classify_item` calls
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: A call to another tool is rejected
- **GIVEN** a response holding one call to a tool named `other_tool`
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: Another stop reason is rejected
- **GIVEN** two responses holding a valid `classify_item` call, with stop reasons `end_turn` and `refusal`
- **WHEN** the batch is applied
- **THEN** both items are `extracted` with one more attempt and `last_error` `invalid_response`

#### Scenario: An input that breaks the schema is rejected
- **GIVEN** a response whose `classify_item` input has no `title`
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: A template that does not match the type is rejected
- **GIVEN** a response choosing the type `tip` with a `recipe` fiche
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: A generic fiche for a type with its own template is rejected
- **GIVEN** a response choosing the existing type `tip` with a `generic` fiche
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: A proposed type with its own template is rejected
- **GIVEN** a response proposing the new type `event` with a `tip` fiche
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt, and no type `event` exists

#### Scenario: An unknown type is rejected
- **GIVEN** a response choosing the type key `book`, which does not exist
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: A category that is not the user's is rejected
- **GIVEN** three responses choosing a category id of another user, the id of a category the user deleted by hand, and an id that does not exist
- **WHEN** the batch is applied
- **THEN** the three items are `extracted` with one more attempt and nothing written

#### Scenario: A rejected response creates no proposal
- **GIVEN** a response proposing the category « Kubernetes », the type `event` and the new tags `alpha` and `beta`, whose fiche breaks the schema
- **WHEN** the batch is applied
- **THEN** no category, type or tag is created

#### Scenario: The third rejected response fails the item
- **GIVEN** a `submitted` item with `attempts` 2 and an invalid response
- **WHEN** the batch is applied
- **THEN** the item is `failed` with `attempts` 3 and `last_error` `invalid_response`, and its extracted content is kept

## ADDED Requirements

### Requirement: An answer naming a merged category is filed under its target
A valid answer, of a batch or immediate, that chooses by its id a merged category of the user SHALL file the item in the live category its merges end at, without an attempt counted, as long as the tombstone of the merged category lives. A final target deleted by hand rejects the answer as an unknown category does. A category corrected by hand is kept (RG-35, RG-61, RG-74, RG-90).

#### Scenario: A line of a batch naming a merged category is filed in the target
- **GIVEN** a `submitted` item, « Cuisine » merged into « Plantes » after the batch left, and a valid response choosing « Cuisine »
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` in « Plantes » with `attempts` 0 and an empty `user_edited`

#### Scenario: An immediate answer naming a merged category is filed in the target
- **GIVEN** an `extracted` public item, « Cuisine » merged into « Plantes » after its call was sent, and a valid response choosing « Cuisine »
- **WHEN** the AI service answers
- **THEN** the answer is `200` with the item `analyzed` in « Plantes »

#### Scenario: Successive merges are followed
- **GIVEN** « Cuisine » merged into « Plantes », then « Plantes » into « Jeux vidéo », and a valid response choosing « Cuisine »
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` in « Jeux vidéo »

#### Scenario: A subcategory reunited by a merge is followed
- **GIVEN** « Photo » with « Outils » merged into « Dev » with « Outils », and a valid response choosing the « Outils » of « Photo »
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` in the « Outils » of « Dev »

#### Scenario: A subcategory moved by a merge is chosen as it is
- **GIVEN** « Dev » merged into « IA », and a valid response choosing « Java & Spring »
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` in « Java & Spring », under « IA »

#### Scenario: A merged category whose target was deleted is rejected
- **GIVEN** « Cuisine » merged into « Plantes », then « Plantes » deleted by hand, and a valid response choosing « Cuisine »
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: A purged merged category is rejected
- **GIVEN** « Cuisine » merged into « Plantes » 31 days ago and purged, and a valid response choosing « Cuisine »
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt

#### Scenario: A correction is kept when the answer names a merged category
- **GIVEN** a `submitted` item whose category was corrected to « Dev », « Cuisine » merged into « Plantes », and a valid response choosing « Cuisine »
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with the new fiche, in « Dev »

#### Scenario: Another user's merged category is rejected
- **GIVEN** another user's category merged into another of theirs, and a valid response for the user's item choosing the merged one
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt, and the other user's categories are unchanged
