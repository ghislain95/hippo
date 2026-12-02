# item-editing Specification

## Purpose
Describes how the user changes an existing item through `PATCH /api/items/{item_id}`: today the privacy flag, which never changes the processing status (RG-14), except that it cancels a reanalysis queued for an item that has a fiche; the other members answer 501 until the corrections are implemented (E4-03).

## Requirements

### Requirement: The privacy flag of an item can be changed
`PATCH /api/items/{item_id}` with `{"is_private": true}` or `{"is_private": false}` SHALL set the privacy flag of the authenticated user's item and answer `200` with the complete item, as the capture answers it. A change of the flag SHALL advance the item's `updated_at` and `change_seq`; a value equal to the current one SHALL write nothing (RG-10, RG-14, ADR-0035).

#### Scenario: An item is made private
- **GIVEN** a public item of the user
- **WHEN** the user sends `{"is_private": true}` for this item
- **THEN** the answer is `200` with the item, `is_private` true, and the stored item has a later `updated_at` and a greater `change_seq`

#### Scenario: A private item is made public
- **GIVEN** a private item of the user
- **WHEN** the user sends `{"is_private": false}` for this item
- **THEN** the answer is `200` with the item and `is_private` false

#### Scenario: The same value writes nothing
- **GIVEN** a private item of the user
- **WHEN** the user sends `{"is_private": true}` for this item
- **THEN** the answer is `200` with `is_private` true, and the item's `updated_at` and `change_seq` are unchanged

### Requirement: Changing the privacy flag keeps the processing status, except a queued reanalysis
Checking or unchecking Privé SHALL leave the item's `status` and fiche as they are, with one exception: checked Privé, an `extracted` item that has a fiche (a queued reanalysis) SHALL go back to `analyzed` with its fiche, `attempts` 0, no `last_error` and no cut-retry mark, so that it is never reanalysed. Made public, an `extracted` item is back in the analysis queue, since the nightly batch takes the `extracted` items that are not private; an `analyzed` item keeps its fiche and is not reanalysed; a `failed` item stays `failed` until « Relancer ». Checked Privé, a `submitted` item stays `submitted` and keeps its batch: if that batch has not left yet, the nightly pass takes the item out before the send, back to `extracted` without fiche, or to `analyzed` when it has one (item-analysis); otherwise its content has already left, and it keeps that batch's result (RG-12, RG-14, RG-35).

#### Scenario: A private extracted item made public is back in the analysis queue
- **GIVEN** a private item of the user with `status` `extracted`
- **WHEN** the user sends `{"is_private": false}` for this item
- **THEN** the item is `extracted` and not private

#### Scenario: An analysed item made private keeps its status
- **GIVEN** a public item of the user with `status` `analyzed` and an `analyzed_at`
- **WHEN** the user sends `{"is_private": true}` for this item
- **THEN** the item is private, still `analyzed`, with the same `analyzed_at`

#### Scenario: An analysed item made public is not reanalysed
- **GIVEN** a private item of the user with `status` `analyzed` and an `analyzed_at`
- **WHEN** the user sends `{"is_private": false}` for this item
- **THEN** the item is public, still `analyzed`, with the same `analyzed_at` and `attempts`

#### Scenario: A failed item made public stays failed
- **GIVEN** a private item of the user with `status` `failed`
- **WHEN** the user sends `{"is_private": false}` for this item
- **THEN** the item is public and still `failed`

#### Scenario: A submitted item made private stays submitted
- **GIVEN** a public item of the user that the nightly batch has moved to `submitted`
- **WHEN** the user sends `{"is_private": true}` for this item
- **THEN** the answer is `200` with the item private and still `submitted`, and the stored item keeps its batch

#### Scenario: An extracted item without fiche made private stays extracted
- **GIVEN** a public item of the user with `status` `extracted` and no fiche
- **WHEN** the user sends `{"is_private": true}` for this item
- **THEN** the answer is `200` with the item private and still `extracted`

#### Scenario: A queued reanalysis made private goes back to its fiche
- **GIVEN** an `analyzed` public item of the user whose fiche summary is « Ancien résumé », queued again with « Relancer », then given one attempt by an invalid immediate reanalysis
- **WHEN** the user sends `{"is_private": true}` for this item
- **THEN** the answer is `200` with the item private, `analyzed`, the fiche « Ancien résumé », the same `analyzed_at`, `attempts` 0 and `last_error` null, and a greater `change_seq`

#### Scenario: A cancelled reanalysis made public again queues nothing
- **GIVEN** an item of the user whose queued reanalysis was cancelled by checking Privé
- **WHEN** the user sends `{"is_private": false}` for this item, then the nightly pass runs
- **THEN** the item is public and still `analyzed`, and the nightly batch does not carry it

### Requirement: Only the owner can change an item
An unknown item, a deleted item or another user's item SHALL answer `404` and change nothing (RG-90).

#### Scenario: Another user's item
- **GIVEN** an item of another user
- **WHEN** the user sends `{"is_private": true}` for this item
- **THEN** the answer is `404` and the other user's item is still public

#### Scenario: Unknown item
- **WHEN** the user sends `{"is_private": true}` for an id that matches no item
- **THEN** the answer is `404`

### Requirement: The edit body follows the contract strictly
The body of `PATCH /api/items/{item_id}` SHALL be a JSON object with at least one member of `ItemPatch`. An undeclared member, data after the value, a member of the wrong type, an empty object or `is_private` null SHALL answer `400` and change nothing (ADR-0019).

#### Scenario: Undeclared member
- **WHEN** the user sends `{"is_private": true, "favorite": true}` for one of their public items
- **THEN** the answer is `400` and the item is still public

#### Scenario: Empty object
- **WHEN** the user sends `{}` for one of their items
- **THEN** the answer is `400`

#### Scenario: Wrong type or null
- **WHEN** the user sends `{"is_private": "yes"}`, then `{"is_private": null}`, for one of their public items
- **THEN** both answers are `400` and the item is still public

### Requirement: Members other than the privacy flag answer 501 until implemented
A request whose body carries `content_type`, `category_id`, `tags`, `is_pinned`, `annotations` or `user_note` SHALL answer `501` with the problem type `urn:hippo:problem:not-implemented` and apply none of its members, `is_private` included, until the story that owns them implements them (E4-03).

#### Scenario: Pin not implemented yet
- **WHEN** the user sends `{"is_pinned": true}` for one of their items
- **THEN** the answer is `501` with the problem type `urn:hippo:problem:not-implemented`

#### Scenario: A mixed request applies nothing
- **GIVEN** a public item of the user
- **WHEN** the user sends `{"is_private": true, "tags": ["travel"]}` for this item
- **THEN** the answer is `501` and the item is still public, with the same `updated_at`

### Requirement: An answered item carries its classification and its fiche
Every `Item` the API answers SHALL carry the item's content type key, category id, tag ids in ascending order and fiche once analysed, and `null`, `[]` and no fiche before; `last_error` SHALL be `null` or one of the codes `invalid_response`, `request_errored`, `too_long`, `storage_failed` (RG-34, RG-35, RG-36, ADR-0017, ADR-0035).

#### Scenario: An analysed item is answered with its classification
- **GIVEN** an `analyzed` item of the user with the type `tip`, a category, the tags `go` and `testing`, and a `tip` fiche
- **WHEN** the user sends `{"is_private": true}` for this item
- **THEN** the answer is `200` with `content_type` `tip`, its `category_id`, the two tag ids in ascending order, and the fiche with `template` `tip`

#### Scenario: An item not analysed yet has no classification
- **GIVEN** an `extracted` item of the user
- **WHEN** the user sends `{"is_private": true}` for this item
- **THEN** the answer is `200` with `content_type` null, `category_id` null, `tag_ids` `[]` and no `fiche` member

#### Scenario: A deleted tag is not answered
- **GIVEN** an `analyzed` item of the user carrying the tags `go` and `golang`, the tag `golang` being deleted
- **WHEN** the user sends `{"is_private": true}` for this item
- **THEN** the answer's `tag_ids` holds only the id of `go`

#### Scenario: A failed item answers its error code
- **GIVEN** an item of the user `failed` after a second cut response
- **WHEN** the user sends `{"is_private": true}` for this item
- **THEN** the answer is `200` with `status` `failed` and `last_error` `too_long`
