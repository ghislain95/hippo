# item-deletion Delta

## MODIFIED Requirements

### Requirement: Deleting an item removes it for good
`DELETE /api/items/{item_id}` SHALL answer `204` and, in one write, remove from the item every content (title, URL, notes, annotations, extracted content, transcript of a reel, fiche, classification), its other categories, its subjects, its question to search, what its capture note left out and added, the requests of this note with their answers, what it gave to the comparisons of other items, its tags and its images, leaving a tombstone that the sync answers until purged. The item SHALL then answer `404` everywhere it was read (RG-79, RG-106, RG-155, RG-158, ADR-0018, ADR-0035).

#### Scenario: A deleted item is gone from reading and search
- **GIVEN** an `analyzed` link of the user whose fiche and annotations hold the word `zanzibar`
- **WHEN** the user sends `DELETE` for this item
- **THEN** the answer is `204`, `GET /api/items/{item_id}` answers `404`, `GET /api/items` does not list it and `GET /api/items?q=zanzibar` lists nothing

#### Scenario: A deleted item comes as a tombstone in the next sync
- **GIVEN** a full sync done, then an item of the user deleted
- **WHEN** the user sends a sync with the token of the full sync
- **THEN** `deleted.items` holds the item's id and `deleted_at`, and no other part of the answer holds its id

#### Scenario: A tag no longer counts a deleted item
- **GIVEN** a tag of the user carried by two items, one of which is deleted
- **WHEN** the user sends a full sync
- **THEN** the tag is answered with `item_count` 1

#### Scenario: Patching or reading progress of a deleted item answers 404
- **GIVEN** an item of the user deleted
- **WHEN** the user sends `PATCH` with `{"is_pinned": true}`, then `PUT /progress` with `{"read_progress": 0.5}`, for this item
- **THEN** both answers are `404`

#### Scenario: The transcript goes with its reel
- **GIVEN** an `analyzed` reel of the user with its transcript, whose transcription cost 0.004
- **WHEN** the user deletes it
- **THEN** the database holds no part of the transcript, and the month's spend still counts the 0.004

#### Scenario: A deleted item leaves its other categories empty
- **GIVEN** an item of the user in « IA », and in « Plantes » as another category, the only one of « Plantes »
- **WHEN** the user deletes the item, then « Plantes »
- **THEN** both answers are `204`

#### Scenario: The subjects and the question go with the item
- **GIVEN** an `analyzed` link of the user with a subject and a question that hold the word `zanzibar`
- **WHEN** the user deletes it
- **THEN** the database holds `zanzibar` in no table

#### Scenario: What the note left out and added goes with the item
- **GIVEN** an `analyzed` link of the user whose `note_left_out` and `note_added` hold the word `zanzibar`
- **WHEN** the user deletes it
- **THEN** the database holds `zanzibar` in no table

#### Scenario: The requests and what they gave go with the item
- **GIVEN** an `analyzed` link with a waiting request, an answered one and a removed one, compared at the request of another item, whose passages, questions, answers and rows hold the word `zanzibar`
- **WHEN** the user deletes it
- **THEN** the database holds `zanzibar` in no table, and the month's spend still counts what its requests cost
