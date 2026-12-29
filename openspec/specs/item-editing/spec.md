# item-editing Specification

## Purpose
Describes how the user changes an existing item through `PATCH /api/items/{item_id}`, all or nothing: content type, categories (the main one and the others, RG-50) and tags (manual corrections that no reanalysis overwrites, RG-60, RG-61), pin, annotations, capture note or note text, and the privacy flag, which never changes the processing status except to cancel a queued reanalysis (RG-14).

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
The body of `PATCH /api/items/{item_id}` SHALL be a JSON object with at least one member of `ItemPatch`. An undeclared member, data after the value, a member of the wrong type, an empty object, or `null` for `is_private`, `is_pinned`, `content_type` or `tags` SHALL answer `400` and change nothing (ADR-0019).

#### Scenario: Undeclared member
- **WHEN** the user sends `{"is_private": true, "favorite": true}` for one of their public items
- **THEN** the answer is `400` and the item is still public

#### Scenario: Empty object
- **WHEN** the user sends `{}` for one of their items
- **THEN** the answer is `400`

#### Scenario: Wrong type or null
- **WHEN** the user sends `{"is_private": "yes"}`, then `{"is_private": null}`, for one of their public items
- **THEN** both answers are `400` and the item is still public

#### Scenario: Null for a member that cannot be cleared
- **WHEN** the user sends `{"is_pinned": null}`, then `{"content_type": null}`, then `{"tags": null}`, for one of their items
- **THEN** the three answers are `400` with type `about:blank`, and the item is unchanged

#### Scenario: A malformed content type key
- **WHEN** the user sends `{"content_type": "Not A Key"}` for one of their items
- **THEN** the answer is `400` with type `about:blank`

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

### Requirement: A PATCH applies every member it carries, all or nothing
`PATCH /api/items/{item_id}` SHALL apply every `ItemPatch` member of its body in one write and answer `200` with the complete item. When one member is refused, no member SHALL be applied. A write SHALL advance the item's `updated_at` and `change_seq` once; a body that changes nothing SHALL write nothing (RG-60, RG-77, RG-78, ADR-0035).

#### Scenario: Several members are applied together
- **GIVEN** a public `analyzed` item of the user, not pinned, without annotations
- **WHEN** the user sends `{"is_pinned": true, "annotations": "voir la section 3", "is_private": true}` for this item
- **THEN** the answer is `200` with `is_pinned` true, `annotations` `voir la section 3`, `is_private` true, and the stored item has a greater `change_seq`

#### Scenario: A refused member applies nothing
- **GIVEN** a public item of the user, not pinned
- **WHEN** the user sends `{"is_pinned": true, "category_id": 999999}` for this item
- **THEN** the answer is `400` with type `urn:hippo:problem:unknown-category`, and the item is still not pinned, with the same `updated_at` and `change_seq`

#### Scenario: A body that changes nothing writes nothing
- **GIVEN** a pinned item of the user with the annotations `déjà lu`
- **WHEN** the user sends `{"is_pinned": true, "annotations": "déjà lu"}` for this item
- **THEN** the answer is `200` and the item's `updated_at` and `change_seq` are unchanged

### Requirement: The content type can be corrected
`content_type` SHALL set the item's content type to the live type with this key, active or proposed, without accepting a proposed one. An unknown or deleted key SHALL answer `400` with type `urn:hippo:problem:unknown-content-type`. The fiche SHALL be kept as it is, with its own template, and no reanalysis SHALL be queued (RG-57, RG-60, RG-63, RG-73).

#### Scenario: The type of an analysed item is corrected
- **GIVEN** an `analyzed` item of the user of type `tip` with a `tip` fiche
- **WHEN** the user sends `{"content_type": "tutorial"}` for this item
- **THEN** the answer is `200` with `content_type` `tutorial`, the fiche's `template` still `tip`, `status` still `analyzed`, and `user_edited` holding `content_type`

#### Scenario: A proposed type can be chosen
- **GIVEN** a content type `wine` with status `proposed`
- **WHEN** the user sends `{"content_type": "wine"}` for one of their items
- **THEN** the answer is `200` with `content_type` `wine`, and the type `wine` is still `proposed`

#### Scenario: An unknown type is refused
- **WHEN** the user sends `{"content_type": "podcast"}` for one of their items, no type having this key
- **THEN** the answer is `400` with type `urn:hippo:problem:unknown-content-type`

#### Scenario: A merged type is refused
- **GIVEN** a content type `wine` deleted by a merge
- **WHEN** the user sends `{"content_type": "wine"}` for one of their items
- **THEN** the answer is `400` with type `urn:hippo:problem:unknown-content-type`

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

### Requirement: The tags are replaced by name
`tags` SHALL replace the item's tags by the named ones: each name normalised as the AI's tags are (lower case, no accent, spaces and `_` as dashes, 40 characters at most), duplicates merged, a name with no live tag of the user creating one. `[]` SHALL remove every tag. A name still holding another character than unaccented lower-case letters, digits and dashes SHALL answer `400` with type `urn:hippo:problem:invalid-tag`; more than 5 distinct names once normalised SHALL answer `400` with type `urn:hippo:problem:too-many-tags` (RG-58, RG-60, RG-90).

#### Scenario: Tags are normalised, merged and created
- **GIVEN** an item of the user carrying the tag `go`, and a live tag `go` of the user
- **WHEN** the user sends `{"tags": ["Go", "Spring Boot", "spring_boot"]}` for this item
- **THEN** the answer is `200` with two tag ids in ascending order, the id of `go` and the id of a new tag `spring-boot`, and `user_edited` holding `tags`

#### Scenario: Every tag is removed
- **GIVEN** an item of the user carrying two tags
- **WHEN** the user sends `{"tags": []}` for this item
- **THEN** the answer is `200` with `tag_ids` `[]`, and `user_edited` holding `tags`

#### Scenario: A tag that stays invalid is refused
- **WHEN** the user sends `{"tags": ["c++"]}` for one of their items
- **THEN** the answer is `400` with type `urn:hippo:problem:invalid-tag`, and no tag is created

#### Scenario: A blank tag is refused
- **WHEN** the user sends `{"tags": ["  "]}` for one of their items
- **THEN** the answer is `400` with type `urn:hippo:problem:invalid-tag`

#### Scenario: Six tags are refused
- **WHEN** the user sends six distinct tag names for one of their items
- **THEN** the answer is `400` with type `urn:hippo:problem:too-many-tags`, and no tag is created

#### Scenario: Five tags written twice are accepted
- **WHEN** the user sends `["a", "b", "c", "d", "e", "A", "B"]` for one of their items
- **THEN** the answer is `200` with five tag ids

#### Scenario: A new tag is synced
- **GIVEN** a full sync done
- **WHEN** the user sends `{"tags": ["rust"]}` for one of their items, no tag `rust` existing
- **THEN** a sync with the token of the full sync answers the item and the new tag `rust`

### Requirement: Only a real change is a manual correction
A content type, category, tags or title set to a value different from the current one SHALL add that field (`content_type`, `category`, `tags`, `title`, the values of `CorrectedField`) to `user_edited` once. A value equal to the current one SHALL add nothing; the main category and the others count as one value, the field `category`, and the other categories, as the tags, are compared as a set. No other member SHALL ever be added to `user_edited`. The title alone leaves it, when Hippo's is put back (RG-60, RG-71, RG-163).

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

### Requirement: The pin can be set and removed
`is_pinned` SHALL pin or unpin the item (RG-77).

#### Scenario: An item is pinned
- **WHEN** the user sends `{"is_pinned": true}` for one of their items
- **THEN** the answer is `200` with `is_pinned` true, and `GET /api/items?pinned=true` lists it

#### Scenario: An item is unpinned
- **GIVEN** a pinned item of the user
- **WHEN** the user sends `{"is_pinned": false}` for this item
- **THEN** the answer is `200` with `is_pinned` false

### Requirement: Annotations are trimmed and searchable
`annotations` SHALL be stored without surrounding whitespace, inner whitespace kept; blank or `null` SHALL clear them. Stored annotations SHALL be found by the search (RG-09, RG-78, RG-95).

#### Scenario: Annotations are trimmed and found
- **WHEN** the user sends `{"annotations": "  à relire avant zanzibar  "}` for one of their items
- **THEN** the answer is `200` with `annotations` `à relire avant zanzibar`, and `GET /api/items?q=zanzibar` lists the item

#### Scenario: Blank annotations are cleared
- **GIVEN** an item of the user with annotations
- **WHEN** the user sends `{"annotations": " \n "}`, then on another item `{"annotations": null}`
- **THEN** both answers are `200` with `annotations` null

### Requirement: The capture note and the text of a note can be changed
`user_note` SHALL be stored without surrounding whitespace. For a link or an image, a blank or `null` value SHALL clear the capture note. For a note item, `user_note` is its text: blank or `null` SHALL answer `400` with type `urn:hippo:problem:empty-note`. `user_note_bases` are the notes the change may have started from, 1 to 20, null for none: the client cannot know which of its former changes arrived. The base kept SHALL be the longest one that the stored note is, or continues with dated entries; else none, when the list holds null. What sharing the link again added since this base (RG-04) SHALL be kept after the new note, dated the day of the change when it was the first note, and the same change sent twice SHALL apply once. A note that comes from none of the bases was changed elsewhere: a new note SHALL replace it, and a clearing SHALL leave it, since the user did not see it. `user_note_bases` without `user_note`, null, empty or longer SHALL answer `400` (RG-02, RG-03, RG-04, RG-09, RG-102).

#### Scenario: The capture note of a link is changed
- **WHEN** the user sends `{"user_note": "  pour le projet X \n"}` for one of their links
- **THEN** the answer is `200` with `user_note` `pour le projet X`

#### Scenario: The capture note of an image is cleared
- **GIVEN** an image item of the user with a capture note
- **WHEN** the user sends `{"user_note": "   "}` for this item
- **THEN** the answer is `200` with `user_note` null

#### Scenario: The text of a note cannot be emptied
- **GIVEN** a note item of the user
- **WHEN** the user sends `{"user_note": " "}`, then `{"user_note": null}`, for this item
- **THEN** both answers are `400` with type `urn:hippo:problem:empty-note`, and the note keeps its text

#### Scenario: A note shared meanwhile is kept after the new one
- **GIVEN** a link with the note « pour le projet X », then shared again with « cherche le prix »
- **WHEN** the user sends `{"user_note": "pour le projet Y", "user_note_bases": ["pour le projet X"]}`, twice
- **THEN** both answers are `200`, with a note that is « pour le projet Y », a blank line, then the dated entry « cherche le prix », once

#### Scenario: A first note shared meanwhile is kept too
- **GIVEN** a link without note, then shared again with « cherche le prix »
- **WHEN** the user sends `{"user_note": "pour le projet X", "user_note_bases": [null]}`, twice
- **THEN** the note is « pour le projet X », a blank line, then « cherche le prix » dated of that day, once

#### Scenario: A note that grew by the hand of the user is sent twice
- **GIVEN** a link with the note « A »
- **WHEN** the user sends twice « A », a blank line and « B », with « A » alone in `user_note_bases`
- **THEN** the note holds « B » once

#### Scenario: Clearing a note keeps what was shared meanwhile
- **GIVEN** a link with the note « pour le projet X », then shared again with « cherche le prix »
- **WHEN** the user sends `{"user_note": null, "user_note_bases": ["pour le projet X"]}`
- **THEN** the note is the dated entry « cherche le prix »

#### Scenario: Clearing a note erases nothing the user did not see
- **GIVEN** a link whose note « pour le projet X » was cleared, the answer lost, then shared again with « cherche le prix »
- **WHEN** the app sends the clearing again, `{"user_note": null, "user_note_bases": ["pour le projet X"]}`
- **THEN** the note is « cherche le prix »

#### Scenario: A note changed elsewhere is replaced
- **GIVEN** a link whose note was changed from « A » to « C » on another iPhone
- **WHEN** the user sends `{"user_note": "B", "user_note_bases": ["A"]}`
- **THEN** the note is « B »

#### Scenario: A note changed again after an answer that was lost
- **GIVEN** a link without note, and the change to « B » from none, in turn arrived and not
- **WHEN** the user sends `{"user_note": "C", "user_note_bases": [null, "B"]}`, twice
- **THEN** the note is « C »

#### Scenario: A note cleared after an answer that was lost stays cleared
- **GIVEN** a link without note, and the change to « B » from none, arrived
- **WHEN** the user sends `{"user_note": null, "user_note_bases": [null, "B"]}`, twice
- **THEN** the link has no note

#### Scenario: A note shared meanwhile is kept whichever change arrived
- **GIVEN** a link with the note « A », the change to « B », in turn arrived and not, then the link shared again with « cherche le prix »
- **WHEN** the user sends `{"user_note": "C", "user_note_bases": ["A", "B"]}`, twice
- **THEN** the note is « C », a blank line, then the dated entry « cherche le prix », once

#### Scenario: Bases out of their form are refused
- **WHEN** the user sends, for one of their links, `{"user_note_bases": ["A"]}`, then a `user_note` with `user_note_bases` null, empty, or of 21 entries
- **THEN** each answer is `400` and nothing changes

### Requirement: A provisional title follows the new note
Until the item is first analysed, changing `user_note` SHALL recompute its provisional title as a capture does: the first line of a note's text, the first line of an image's capture note or else `Image du <day>` of its capture day in Paris time; a link's title never changes. Once analysed, the title SHALL stay. No reanalysis SHALL be queued (RG-26, RG-63).

#### Scenario: The title of a note not analysed yet follows its text
- **GIVEN** an `extracted` note item of the user titled `Courses`
- **WHEN** the user sends `{"user_note": "Idées cadeaux\n- livre"}` for this item
- **THEN** the answer is `200` with `title` `Idées cadeaux`

#### Scenario: An image without note keeps the day of its capture
- **GIVEN** an image item of the user captured on 28 October 2026 in Paris, not analysed, with the capture note `Tarte`
- **WHEN** the user sends `{"user_note": null}` for this item on 2 December 2026
- **THEN** the answer is `200` with `title` `Image du 28 octobre 2026`

#### Scenario: The title of an analysed note stays
- **GIVEN** an `analyzed` note item of the user titled by the AI `Liste de courses de la semaine`
- **WHEN** the user sends `{"user_note": "Autre texte"}` for this item
- **THEN** the answer is `200` with the same `title`, `status` still `analyzed`

#### Scenario: The title of a link never follows its note
- **GIVEN** a link of the user titled `example.com`
- **WHEN** the user sends `{"user_note": "Lire ce soir"}` for this item
- **THEN** the answer is `200` with `title` `example.com`

### Requirement: Edits keep item content out of the logs
The log lines of `PATCH /api/items/{item_id}` SHALL not contain the annotations, the note, the tag names nor any other content of the item (RG-90, ADR-0027).

#### Scenario: Annotations, note and tags are not logged
- **WHEN** the user sends `{"annotations": "zanzibar-annot", "user_note": "zanzibar-note", "tags": ["zanzibar-tag"]}` for one of their links
- **THEN** no log line of this request contains `zanzibar`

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

### Requirement: The title can be corrected and put back
`PATCH /api/items/{item_id}` SHALL accept `title` for any live item of the user, whatever its kind, its status and its privacy. Each run of whitespace SHALL become one space and the edges SHALL be trimmed; a title then empty or longer than 1,000 characters SHALL answer `400` with type `about:blank`. A title different from the current one SHALL become the `title` of the item, `given_title` SHALL keep the one Hippo gave, and `user_edited` SHALL hold `title`. `null`, or a title equal to `given_title`, SHALL put Hippo's back: `given_title` null, `title` out of `user_edited` (RG-60, RG-163, ADR-0060).

#### Scenario: A title of one's own
- **GIVEN** an `analyzed` item of the user titled by the AI `Pain sans pétrissage`
- **WHEN** the user sends `{"title": "  Le pain\ndu dimanche "}` for this item
- **THEN** the answer is `200` with `title` `Le pain du dimanche`, `given_title` `Pain sans pétrissage` and `user_edited` holding `title`

#### Scenario: A second title keeps the one of Hippo
- **GIVEN** an item whose title the user changed once
- **WHEN** the user changes it again
- **THEN** `title` is the second one, and `given_title` is still the one Hippo gave

#### Scenario: The title of Hippo is put back
- **GIVEN** an item whose title the user changed
- **WHEN** the user sends `{"title": null}`
- **THEN** `title` is the one Hippo gave, `given_title` is null and `user_edited` does not hold `title`

#### Scenario: Writing the title of Hippo again puts it back
- **GIVEN** an item whose title the user changed
- **WHEN** the user sends the title Hippo gave
- **THEN** `given_title` is null and `user_edited` does not hold `title`

#### Scenario: The current title sent again changes nothing
- **GIVEN** an item of the user, with `user_edited` empty
- **WHEN** the user sends its title, then `{"title": null}`
- **THEN** both answers are `200` with `user_edited` empty, and its `change_seq` is unchanged

#### Scenario: An empty or too long title is refused
- **WHEN** the user sends `{"title": " \n "}`, then a title of 1,001 characters
- **THEN** both answers are `400` with type `about:blank`, and the item is unchanged

#### Scenario: A private item takes a title
- **GIVEN** a private item never analysed
- **WHEN** the user sends a title for it
- **THEN** the answer is `200` with this title, and the item is still private

### Requirement: Nothing of Hippo replaces a title of the user
While an item has a title of its user, the extraction, an analysis, immediate or of the night, and a changed note SHALL write their title to `given_title` only (RG-26, RG-61, RG-163).

#### Scenario: The extraction leaves the title of the user
- **GIVEN** a link just captured, titled `example.com`, whose title the user changed to `À lire ce soir`
- **WHEN** its page, titled `Tuning SQLite`, is read
- **THEN** `title` is `À lire ce soir` and `given_title` is `Tuning SQLite`

#### Scenario: An analysis leaves the title of the user
- **GIVEN** an `analyzed` item whose title the user changed
- **WHEN** it is analysed again, at once then by the night batch, each answer with another title
- **THEN** `title` is the one of the user each time, and `given_title` the one of the last answer

#### Scenario: A changed note leaves the title of the user
- **GIVEN** a note never analysed, titled `Courses` by its first line, whose title the user changed to `Samedi`
- **WHEN** the user changes its text to `Idées cadeaux`
- **THEN** `title` is `Samedi` and `given_title` is `Idées cadeaux`

### Requirement: The title of the user is the one that is found and exported
The search, the lists, the links between fiches and the export SHALL show and use the title of the user (RG-91, RG-95, RG-163).

#### Scenario: The export carries the title of the user
- **GIVEN** an item whose title the user changed
- **WHEN** the library is exported
- **THEN** the front matter of its file has the title of the user

### Requirement: A passage of a fiche can be changed, annotated, removed or added
`PATCH /api/items/{item_id}` SHALL accept `passage`, one record written whole, for any live item of the user, whatever its status and its privacy, and SHALL keep the fiche of Hippo as it is. A record says what was done (`changed`, `annotated`, `added` or `removed`), on which passage of which analysis, what Hippo had written there, and the words of the user. A record of the same `id` SHALL be replaced; the same one sent again SHALL change nothing. The answer SHALL hold the records in `passages`, in the order of their last write (RG-44, RG-90, RG-164, ADR-0062).

#### Scenario: A changed passage is kept beside the fiche
- **GIVEN** an `analyzed` item of the user with the `tip` example fiche
- **WHEN** the user sends a `passage` that changes its first step
- **THEN** the answer is `200` with this record in `passages`, `fiche` as it was, and `change_seq` advanced once

#### Scenario: Three things done to one passage are kept side by side
- **GIVEN** the same item
- **WHEN** its first step is changed, annotated, then removed
- **THEN** `passages` holds the three records, in this order

#### Scenario: The same write sent twice is one write
- **GIVEN** a passage changed by a record, then another record added
- **WHEN** the first one is sent again
- **THEN** the answer is `200`, `passages` keeps its two records in their order, and `change_seq` is unchanged

#### Scenario: A second text replaces the first
- **GIVEN** a passage the user changed
- **WHEN** a record of the same `id` is sent with another text
- **THEN** `passages` holds one record, with the second text

#### Scenario: Another user's item is not found
- **GIVEN** an item of another user
- **WHEN** the user sends a `passage` for it
- **THEN** the answer is `404`, and that item is unchanged

#### Scenario: A private item takes a passage
- **GIVEN** an item made private after its analysis
- **WHEN** the user annotates a passage of its fiche
- **THEN** the answer is `200` with the annotation, and the item is still private

### Requirement: The text of Hippo is put back by removing the record
`PATCH /api/items/{item_id}` SHALL accept `removed_passage`, the `id` of a record, which SHALL leave `passages`; an unknown one SHALL change nothing. A record that changes a passage into exactly what Hippo wrote there SHALL be removed as well (RG-164).

#### Scenario: The text of Hippo is put back
- **GIVEN** a passage the user changed
- **WHEN** the user sends its `id` in `removed_passage`
- **THEN** the answer is `200` with `passages` empty, and `fiche` as it was

#### Scenario: Writing the text of Hippo again puts it back
- **GIVEN** a passage the user changed
- **WHEN** the same record is sent with the text of Hippo
- **THEN** `passages` is empty

#### Scenario: A record already removed changes nothing
- **GIVEN** a record removed once
- **WHEN** its `id` is sent again in `removed_passage`
- **THEN** the answer is `200`, and `change_seq` is unchanged

### Requirement: The words of a passage are bounded and cleaned
The text of a passage SHALL be trimmed at its edges, its line breaks kept. A text then empty or longer than 10,000 characters, a quantity longer than 200 characters or given to what is not an ingredient, a text given to a removal, and an item that would hold more than 500 records SHALL answer `400` with type `about:blank`, the item unchanged (RG-09, RG-164).

#### Scenario: The edges are trimmed
- **WHEN** the user changes a passage into `  Une ligne.\n\nUne autre.  `
- **THEN** its text is `Une ligne.\n\nUne autre.`

#### Scenario: An empty or too long text is refused
- **WHEN** the user sends a passage of ` \n `, then one of 10,001 characters
- **THEN** both answers are `400` with type `about:blank`, and the item is unchanged

#### Scenario: A quantity goes with an ingredient only
- **WHEN** the user changes an ingredient with a quantity, then a step with a quantity
- **THEN** the first answer is `200`, the second `400`

#### Scenario: A record too many is refused
- **GIVEN** an item with 500 records
- **WHEN** one more is sent, then one of them with another text
- **THEN** the first answer is `400`, the second `200`

### Requirement: Words written on a fiche replaced meanwhile are kept
A record SHALL never be refused for the passage it names. When its analysis is not the one of the item any more, when its passage does not exist, or when the item has no fiche, it SHALL be kept with its words; only a removal of a former analysis SHALL be dropped (RG-62, RG-102, RG-165).

#### Scenario: Words that arrive after a reanalysis are kept
- **GIVEN** an item analysed again since the iPhone read it
- **WHEN** a changed passage and a removed one, written on the former fiche, are sent
- **THEN** both answers are `200`, and `passages` holds the changed one only

#### Scenario: An unknown passage is kept
- **WHEN** the user sends an annotation on `unknown_field/3`
- **THEN** the answer is `200`, and `passages` holds it

### Requirement: Writing a passage changes nothing else of the item
Writing or removing a passage SHALL leave the reading position, the read status, `user_edited`, the review and the processing status as they were, and SHALL queue no analysis (RG-61, RG-62, RG-164).

#### Scenario: The reading goes on
- **GIVEN** an `analyzed` item read to 40 %, reviewed
- **WHEN** the user changes one of its passages
- **THEN** its position, its read status, its status, `user_edited` and its analysis date are unchanged

#### Scenario: The words of a passage are not logged
- **WHEN** the user writes a passage, then one that is refused
- **THEN** no log line holds a word of either
