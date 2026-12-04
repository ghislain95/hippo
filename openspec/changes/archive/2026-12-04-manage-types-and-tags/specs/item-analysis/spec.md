# Delta: item-analysis

## MODIFIED Requirements

### Requirement: A response is validated in a fixed order and rejected whole
A `succeeded` request SHALL be validated in this order, the first failure rejecting the whole response: stop reason `tool_use`; exactly one call to `classify_item`; tags normalised, at least 2 distinct; the envelope schema; the fiche template consistent with the type, `generic` for a proposed or merged one; the type exists, or was merged into a live one (RG-57, RG-72), and the category is a live one of the user or was merged into one (RG-74). A rejected response SHALL write nothing and count one attempt (RG-35, RG-58, ADR-0006).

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

#### Scenario: A merged type with its own template is rejected
- **GIVEN** `podcast` merged into `tip`, and a response choosing the type `podcast` with a `tip` fiche
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

## ADDED Requirements

### Requirement: An answer naming a merged type is filed under its target
A valid answer, of a batch or immediate, that chooses or proposes the key of a merged type whose tombstone is not purged SHALL file the item under the live type its merges end at, with its `generic` fiche, without an attempt counted and without queueing it. A type corrected by hand is kept (RG-35, RG-57, RG-61, RG-63, RG-72).

#### Scenario: A line of a batch choosing a merged type is filed under the target
- **GIVEN** a `submitted` item of the proposed type `podcast`, `podcast` merged into `resource` after the batch left, and a valid response choosing `podcast` with a `generic` fiche
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with the type `resource`, the new `generic` fiche, `attempts` 0 and an empty `user_edited`, and it is not queued

#### Scenario: An immediate answer choosing a merged type is filed under the target
- **GIVEN** an `extracted` public item, `podcast` merged into `resource` after its call was sent, and a valid response choosing `podcast` with a `generic` fiche
- **WHEN** the AI service answers
- **THEN** the answer is `200` with the item `analyzed`, of the type `resource`, with its `generic` fiche

#### Scenario: Successive type merges are followed
- **GIVEN** `podcast` merged into the proposed `audio`, then `audio` into `resource`, and a valid response choosing `podcast`
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with the type `resource`

#### Scenario: A purged merged type is rejected when chosen
- **GIVEN** `podcast` merged into `resource` 31 days ago and purged, and a valid response choosing `podcast`
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: A merged type is followed past 30 days until its tombstone is purged
- **GIVEN** `podcast` merged into `resource` 31 days ago, the purge not run since, and a valid response choosing `podcast`
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with the type `resource` and `attempts` 0

#### Scenario: A corrected type is kept when the answer names a merged type
- **GIVEN** a `submitted` item whose type was corrected to `tip`, `podcast` merged into `resource`, and a valid response choosing `podcast` with a `generic` fiche
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with the new fiche and the type `tip`

#### Scenario: A private item keeps the result naming a merged type
- **GIVEN** a `submitted` item checked Privé after its batch left, `podcast` merged into `resource`, and a valid response choosing `podcast`
- **WHEN** the batch is applied
- **THEN** the item is `analyzed`, private, with the type `resource` and the new fiche, and it is not queued
