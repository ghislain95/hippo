# item-deletion Specification

## Purpose
Deletes an item for good through `DELETE /api/items/{item_id}`: its fiche, extracted content, tags, categories and image files go, a tombstone without content stays 30 days for the offline sync, then is purged; image files left behind by a crash are removed at start-up.

## Requirements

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

### Requirement: The images of a deleted item are removed from disk
Deleting an image item SHALL make its assets answer `404` and remove their files under the assets folder. A file that cannot be removed SHALL not fail the deletion: the answer is still `204`, and the file is removed at the next start-up (RG-79, ADR-0004).

#### Scenario: The image file of a deleted item is removed
- **GIVEN** an image item of the user with its asset
- **WHEN** the user sends `DELETE` for this item
- **THEN** the answer is `204`, `GET /api/assets/{asset_id}` answers `404`, and the asset's file is no longer in the assets folder

#### Scenario: A file that cannot be removed is removed at the next start
- **GIVEN** an image item of the user whose file cannot be removed when it is deleted
- **WHEN** the user sends `DELETE` for this item, then the service starts again
- **THEN** the answer is `204`, and after the start the file is no longer in the assets folder

### Requirement: Deleting is repeatable and limited to the owner
`DELETE` of an item already deleted and not purged yet SHALL answer `204` and change nothing, so that a delete replayed by the app's offline queue succeeds. An unknown or purged item, or another user's item, SHALL answer `404` with type `about:blank` and change nothing (RG-90, ADR-0018).

#### Scenario: A delete sent twice
- **GIVEN** an item of the user deleted
- **WHEN** the user sends `DELETE` for this item again
- **THEN** the answer is `204`, and the tombstone keeps its `deleted_at` and `change_seq`

#### Scenario: Another user's item
- **GIVEN** an item of another user
- **WHEN** the user sends `DELETE` for this item
- **THEN** the answer is `404`, and the other user's item is still readable by its owner

#### Scenario: Unknown item
- **WHEN** the user sends `DELETE` for an id that matches no item
- **THEN** the answer is `404` with type `about:blank`

### Requirement: An item can be deleted at any processing status
An item SHALL be deletable whatever its processing status and privacy, including while it waits in tonight's batch or during its immediate analysis; a result that comes back for it SHALL write nothing (RG-79).

#### Scenario: A submitted item is deleted
- **GIVEN** an item of the user `submitted` in a batch already sent
- **WHEN** the user sends `DELETE` for this item
- **THEN** the answer is `204`, and when the batch is applied the item gets no fiche

#### Scenario: A private item is deleted
- **GIVEN** a private item of the user
- **WHEN** the user sends `DELETE` for this item
- **THEN** the answer is `204` and the item answers `404`

### Requirement: Tombstones are purged after 30 days
At start-up and every night just before the nightly backup, every former tag name kept more than 30 days ago, then every tombstone of an item, category, content type or tag deleted more than 30 days ago SHALL be removed for good, unless another row still references it, as a merged category, type or tag does the one it was merged into. A younger one SHALL stay (RG-74, RG-79, ADR-0018, ADR-0035).

#### Scenario: A tombstone of 31 days is purged
- **GIVEN** an item of the user deleted 31 days ago and another deleted 29 days ago
- **WHEN** the purge runs
- **THEN** the first item no longer exists in the database, and the second is still a tombstone

#### Scenario: The purge runs before the nightly backup
- **GIVEN** an item of the user deleted 31 days ago
- **WHEN** the nightly backup runs
- **THEN** the copy of the database it writes no longer holds that item

#### Scenario: The purge runs at start-up
- **GIVEN** an item of the user deleted 31 days ago
- **WHEN** the service starts
- **THEN** the item no longer exists in the database

#### Scenario: A referenced category tombstone is kept
- **GIVEN** a category of the user deleted 31 days ago, still the parent of a live subcategory
- **WHEN** the purge runs
- **THEN** the category's tombstone is still there, and the subcategory is unchanged

#### Scenario: Merged categories are purged in their order
- **GIVEN** a category merged 33 days ago into a second one, itself merged 32 days ago into a third one, deleted by hand 31 days ago, and an item deleted 31 days ago
- **WHEN** the purge runs
- **THEN** none of the four is in the database any more

#### Scenario: The target of a merge stays as long as the category merged into it
- **GIVEN** a category merged 29 days ago into a second one whose tombstone, after the server's clock went back, is dated 31 days ago, and an item deleted 31 days ago
- **WHEN** the purge runs
- **THEN** the item is purged, and both categories' tombstones are still there

#### Scenario: A subcategory reunited by a merge is purged with its category
- **GIVEN** a root merged 31 days ago with a subcategory reunited with one of the target
- **WHEN** the purge runs
- **THEN** both tombstones are gone, and the target and its subcategory are unchanged

#### Scenario: A failed purge does not stop the backup
- **GIVEN** a purge that fails on a database error
- **WHEN** the nightly backup runs
- **THEN** the failure is logged and the backup is written

#### Scenario: Merged types are purged in their order
- **GIVEN** a type merged 32 days ago into a proposed one, itself merged 31 days ago into `resource`
- **WHEN** the purge runs
- **THEN** neither tombstone is in the database any more, and `resource` is unchanged

#### Scenario: The target of a type merge stays as long as the type merged into it
- **GIVEN** a type merged 29 days ago into a second one whose tombstone, after the server's clock went back, is dated 31 days ago
- **WHEN** the purge runs
- **THEN** both tombstones are still there, and an answer choosing the first is filed under the final target

#### Scenario: Merged tags are purged in their order
- **GIVEN** a tag merged 32 days ago into a second one, itself merged 31 days ago into a third
- **WHEN** the purge runs
- **THEN** neither tombstone is in the database any more, and the third tag is unchanged

#### Scenario: A former tag name is purged after 30 days
- **GIVEN** a tag renamed 31 days ago and another renamed 29 days ago
- **WHEN** the purge runs
- **THEN** the database no longer holds the first former name, and still holds the second

#### Scenario: A purged tag id given again is never reached by a former name
- **GIVEN** the last tag created, `golang`, merged 31 days ago into `go`, the purge run, then a new tag `rust` created with the same id, and a valid answer with the tags `golang` and `api`
- **WHEN** the batch is applied
- **THEN** the item carries a new tag `golang` and `api`, and not `rust`

### Requirement: Orphan image files are removed at start-up
Before the service accepts requests, every file of a user's assets folder named as an asset (`<ULID>.<jpg|png|heic|webp>`) that no asset nor cover of that user references SHALL be removed and their number logged. Any other file or folder SHALL be left as is. When the database holds no asset nor cover at all while files exist, nothing SHALL be removed and a warning SHALL be logged (RG-79, RG-147, ADR-0004).

#### Scenario: A file left by a crash during a capture is removed
- **GIVEN** an image file of the user in the assets folder, named as an asset, that no asset references, and a referenced image file
- **WHEN** the service starts
- **THEN** the first file is removed, the referenced file is kept, and a log line counts one removed file

#### Scenario: The file of a cover is not an orphan
- **GIVEN** a link with its cover, no captured image, and an image file that nothing references
- **WHEN** the service starts
- **THEN** the file of the cover is kept and the other one removed

#### Scenario: Unknown files are left alone
- **GIVEN** the files `.DS_Store`, `@eaDir/x.jpg` and `notes.txt` in the user's assets folder
- **WHEN** the service starts
- **THEN** the three files are still there

#### Scenario: An empty database never empties the assets folder
- **GIVEN** image files in the assets folder and a database with no asset
- **WHEN** the service starts
- **THEN** every file is still there, and a warning is logged

### Requirement: Deletion and purge keep content out of the logs
The log lines of a deletion, of the purge and of the start-up cleanup SHALL hold ids and counts only, never a title, URL, note, annotation or file content (RG-90, ADR-0027).

#### Scenario: A deletion logs no content
- **GIVEN** an item of the user titled `zanzibar` with the capture note `zanzibar`
- **WHEN** the user sends `DELETE` for this item
- **THEN** no log line contains `zanzibar`

### Requirement: The screen text goes with its reel
Deleting a reel SHALL remove its screen outcome and its written and shown texts with the rest of the item; the cost of its screen calls SHALL stay in the month's spend (RG-79, RG-81, RG-107).

#### Scenario: The screen text goes with its reel
- **GIVEN** an analysed reel with its transcript and its screen text, whose screen calls cost 0.003
- **WHEN** the user deletes it, then sends a sync and reads the statistics
- **THEN** the sync answers its tombstone without any screen text, the database holds no part of it, and `month_cost_usd` still holds the 0.003

### Requirement: Both titles go with their item
Deleting an item SHALL clear the title of its user and the one Hippo gave (RG-79, RG-163).

#### Scenario: Neither title is left
- **GIVEN** an item whose title the user changed
- **WHEN** the user deletes it
- **THEN** its tombstone holds neither of the two titles

### Requirement: The passages of the user go with their item
Deleting an item SHALL clear every passage of its user and the text that made them searchable (RG-79, RG-164).

#### Scenario: No word is left
- **GIVEN** an item with a passage changed and one annotated
- **WHEN** the user deletes it
- **THEN** its row and the search index hold none of their words, and its tombstone holds none
