# content-type-management Specification

## Purpose
Describes how the user keeps the content types in order: listing them, accepting or renaming a type, and merging a proposed type into another one. Types are shared by every user, so each of these actions holds for all of them.

Terms used below: **the user** is the authenticated user, **another user** a second user of the same database; a **live** type is not deleted; a type **merged** was deleted by a merge; **editing** and **merging** are `PATCH /api/content-types/{type_key}` and `POST /api/content-types/{type_key}/merge`; **writes nothing** means that the next sync with the token of a sync done just before answers an empty page. Every scenario runs on a real SQLite database with every migration applied; proposed types, the other user and their items are written by test fixtures.

## Requirements

### Requirement: The content types are listed with the user's counts
`GET /api/content-types` SHALL answer every live content type, active and proposed, in creation order, each as the sync answers it, with the count of the user's live items of that type, private ones included. A merged type MUST NOT be answered (RG-57, RG-72, RG-90, ADR-0022).

#### Scenario: The starting types are listed
- **GIVEN** a user just created
- **WHEN** the user lists the content types
- **THEN** the answer is `200` with the seven starting types in the order of `metier.md` §7, each `active` with `has_template` true

#### Scenario: A proposed type is listed with its reason
- **GIVEN** a type `podcast` « Podcast » proposed by the analysis of an item, with a reason
- **WHEN** the user lists the content types
- **THEN** it is answered last, `proposed`, with `has_template` false and its `proposal_reason`

#### Scenario: The list counts the user's live items only
- **GIVEN** the user with a public, a private and a deleted `recipe` item, and another user with two `recipe` items
- **WHEN** the user lists the content types
- **THEN** `recipe` has `item_count` 2

#### Scenario: A merged type is not listed
- **GIVEN** a proposed type `podcast` merged into `resource`
- **WHEN** the user lists the content types
- **THEN** `podcast` is not answered

### Requirement: An edit of a type applies its members all or nothing
Editing SHALL apply `name` and `status` together and answer `200` with the type; an absent member changes nothing, a refused member applies none. A body that changes nothing MUST write nothing. The key of a type never changes (RG-72).

#### Scenario: An active type is renamed
- **WHEN** the user edits `tip` with the name « Astuce rapide »
- **THEN** the answer is `200` with `key` `tip`, the name « Astuce rapide », `active`, and the next référentiel holds the line `tip | Astuce rapide`

#### Scenario: An edit that changes nothing writes nothing
- **WHEN** the user edits `recipe` with its current name surrounded by spaces and the status `active`
- **THEN** the answer is `200` with the type unchanged, and it writes nothing

#### Scenario: A refused member applies none
- **GIVEN** a proposed type `podcast`
- **WHEN** the user edits it with the status `active` and a name of 41 characters
- **THEN** the answer is `400 about:blank` and `podcast` is still `proposed` with its name

### Requirement: Accepting or renaming a proposed type makes it active
Sending `status` `active`, or a name that differs once trimmed from the stored name trimmed, SHALL make a proposed type `active`, its `proposal_reason` kept. An active type never becomes proposed (RG-72).

#### Scenario: A proposed type is accepted
- **GIVEN** a proposed type `podcast` « Podcast »
- **WHEN** the user edits it with the status `active`
- **THEN** it is `active`, named « Podcast », with its reason, and the review no longer lists it

#### Scenario: Renaming a proposed type accepts it
- **GIVEN** a proposed type `podcast` « Podcast »
- **WHEN** the user renames it « Podcasts »
- **THEN** it is « Podcasts », `active`

#### Scenario: Changing the case of a name is a rename
- **GIVEN** a proposed type `podcast` « podcast »
- **WHEN** the user renames it « Podcast »
- **THEN** it is « Podcast », `active`

#### Scenario: Edge spaces written by the AI are no rename
- **GIVEN** a proposed type stored with the name « Podcast » followed by a space
- **WHEN** the user edits it with the name « Podcast »
- **THEN** the answer is `200` with the type still `proposed`, and it writes nothing

#### Scenario: Another status is refused
- **WHEN** the user edits `recipe` with the status `proposed`
- **THEN** the answer is `400 about:blank` and `recipe` is still `active`

### Requirement: The name of a type is trimmed, fits on one line and is unique
A name SHALL be stored trimmed, 1 to 40 characters with at least one visible one and no line break nor control character, else `400 about:blank`. A name that another live type, active or proposed, has once normalised MUST answer `409 name-taken`, checked only on a real change; nothing is written then (RG-09, RG-54, RG-72).

#### Scenario: A name is trimmed
- **WHEN** the user renames `tip` «  Astuce  du jour  »
- **THEN** the type is named « Astuce  du jour »

#### Scenario: A name of 40 characters is accepted
- **WHEN** the user renames `tip` with 40 accented characters surrounded by spaces
- **THEN** the answer is `200` with the 40 characters

#### Scenario: A name of 41 characters is refused
- **WHEN** the user renames `tip` with 41 characters
- **THEN** the answer is `400 about:blank` and `tip` is unchanged

#### Scenario: A blank or multi-line name is refused
- **WHEN** the user renames `tip` with nothing, spaces, a zero-width space alone, and names holding a line feed, a tab, U+2028 or a NUL character
- **THEN** each answer is `400 about:blank`

#### Scenario: A name another type has is refused
- **GIVEN** a proposed type `podcast` « Podcast »
- **WHEN** the user renames `tip` « podcast », then `podcast` « Recette »
- **THEN** both answers are `409 name-taken`, and both types are unchanged

#### Scenario: The current name is no collision
- **GIVEN** a proposed type `recipes` named « Recette », as the active `recipe` is
- **WHEN** the user edits `recipes` with the name « Recette » and the status `active`
- **THEN** the answer is `200` with `recipes` `active` and still named « Recette »

#### Scenario: The name of a merged type is free
- **GIVEN** a proposed type `podcast` « Podcast » merged into `resource`
- **WHEN** the user renames `tip` « Podcast »
- **THEN** the answer is `200`

### Requirement: A merge moves the items of a proposed type, then deletes it
Merging a proposed type into another live type, active or proposed, SHALL move every live item of the type, of every user, private ones included, to the target, delete the type, and answer `200` with the target, whose name and status MUST NOT change, with the user's `item_count`. It is all or nothing (RG-57, RG-72, RG-90, ADR-0022).

#### Scenario: A proposed type is merged into an active type
- **GIVEN** a proposed type `podcast` with two items of the user, one private, and the active `resource` with one
- **WHEN** the user merges `podcast` into `resource`
- **THEN** the answer is `resource` unchanged but `item_count` 3, the three items have the type `resource`, and `podcast` is neither listed nor in the review

#### Scenario: A proposed type is merged into a proposed type
- **GIVEN** two proposed types `podcast` and `audio`
- **WHEN** the user merges `podcast` into `audio`
- **THEN** `audio` is still `proposed` and holds the items of `podcast`

#### Scenario: The items of another user move too
- **GIVEN** a proposed type `podcast` with an item of the user, and a public and a private item of another user
- **WHEN** the user merges `podcast` into `resource`
- **THEN** the other user's two items have the type `resource`, the answer counts the user's item only, and the other user's items are unchanged but for their type, modification date and sequence

#### Scenario: A merge that fails writes nothing
- **GIVEN** a database that refuses the write of the second item of `podcast`
- **WHEN** the user merges `podcast` into `resource`
- **THEN** the answer is `500`, both items have the type `podcast`, and `podcast` is listed

### Requirement: A type merge keeps fiches, statuses and corrections
A type merge SHALL leave the fiche, the processing status, the pin, the annotations, the reading status and position, the analysis date and the manual corrections of every item it moves unchanged, MUST NOT queue any item, and lists no item again in the review (RG-60, RG-61, RG-63, RG-70, RG-72).

#### Scenario: A merge queues nothing
- **GIVEN** a proposed type `podcast` with an `analyzed` public item and its `generic` fiche, an `extracted` item, a `failed` item and a `submitted` item, and `resource` with its own template
- **WHEN** the user merges `podcast` into `resource`
- **THEN** each item has the type `resource` and its previous status, the first keeps its `generic` fiche and its reading position, and no item is queued

#### Scenario: A corrected type stays locked on the target
- **GIVEN** an item whose type was corrected by hand to `podcast`, merged into `resource`
- **WHEN** a reanalysis answers the type `tip`
- **THEN** the item keeps the type `resource`, and `user_edited` still holds `content_type`

#### Scenario: A merge brings nothing back to the review
- **GIVEN** analysed items of `podcast` and a review completed
- **WHEN** the user merges `podcast` into `resource`
- **THEN** the review lists no item

### Requirement: A type merge is refused in a fixed order
Merging MUST answer, in this order: `400 about:blank` for a body outside the contract; `404` for an unknown or purged key; the replay of a merge done; `400 invalid-merge-target` into itself; `400 unknown-content-type` into an unknown or merged key; `409 type-not-proposed` for an active type. Nothing is written then (RG-72, ADR-0017).

#### Scenario: A type is not merged into itself
- **GIVEN** a proposed type `podcast`
- **WHEN** the user merges `podcast` into `podcast`
- **THEN** the answer is `400 invalid-merge-target`

#### Scenario: An unknown or merged target is refused
- **GIVEN** a proposed type `podcast`, and `audio` merged into `resource`
- **WHEN** the user merges `podcast` into `book`, which no type holds, then into `audio`
- **THEN** both answers are `400 unknown-content-type` and `podcast` is still listed

#### Scenario: An active type is not merged
- **WHEN** the user merges `tip` into `resource`
- **THEN** the answer is `409 type-not-proposed`, and `tip` is listed with its items

#### Scenario: An unknown type is not found
- **WHEN** the user merges `book`, which no type holds, into `resource`
- **THEN** the answer is `404`

#### Scenario: The refusals come in a fixed order
- **WHEN** the user merges `book` with a body without target, then `book` into itself, then `tip` into itself, then `tip` into `book`
- **THEN** the answers are `400 about:blank`, `404`, `400 invalid-merge-target`, `400 unknown-content-type`

### Requirement: A type merge sent again answers its target
Merging a type already merged, and not purged yet, into a type whose merges end where its own end SHALL answer `200` with that final type and write nothing; into any other type, `404` (RG-72).

#### Scenario: A type merge sent twice
- **GIVEN** `podcast` merged into `resource`
- **WHEN** the user merges `podcast` into `resource` again
- **THEN** the answer is `200` with `resource`, and it writes nothing

#### Scenario: A type merge sent again after the target was merged
- **GIVEN** `podcast` merged into the proposed `audio`, then `audio` into `resource`
- **WHEN** the user merges `podcast` into `audio`, then into `resource`, then into `tip`
- **THEN** the answers are `200` with `resource`, `200` with `resource`, then `404`

#### Scenario: A purged type merge is not found
- **GIVEN** `podcast` merged into `resource` 31 days ago and purged
- **WHEN** the user merges `podcast` into `resource`
- **THEN** the answer is `404`

### Requirement: The tombstone of a type keeps its key and where it went only
A merged type SHALL keep, until purged, its key and the type it was merged into, and no name nor reason; a merged type MUST NOT be edited, and MUST NOT be chosen for an item by hand (RG-57, RG-60, RG-79).

#### Scenario: A merged type leaves no name nor reason
- **GIVEN** a proposed type `podcast` named and proposed for the reason `zanzibar`
- **WHEN** the user merges it into `resource`
- **THEN** no row of the database's content types holds `zanzibar`

#### Scenario: A merged type is not edited
- **GIVEN** `podcast` merged into `resource`
- **WHEN** the user edits `podcast` with the status `active`
- **THEN** the answer is `404`

#### Scenario: A merged type cannot be chosen by hand
- **GIVEN** `podcast` merged into `resource`
- **WHEN** the user gives an item the type `podcast`
- **THEN** the answer is `400 unknown-content-type` and the item is unchanged

### Requirement: The type bodies follow the contract strictly
A body with an undeclared member, data after the value, a wrong type, a missing required member, null for a member, no member for an edit, or a malformed key in the path or the body MUST answer `400 about:blank` and write nothing (ADR-0017).

#### Scenario: An edit outside the contract is refused
- **WHEN** the user edits `tip` with `{}`, a null name, a null status, a numeric name, an undeclared member, and data after the object
- **THEN** each answer is `400 about:blank` and `tip` is unchanged

#### Scenario: A merge outside the contract is refused
- **GIVEN** a proposed type `podcast`
- **WHEN** the user merges it with `{}`, a null target, the target `Resource`, and an undeclared member
- **THEN** each answer is `400 about:blank` and `podcast` is still listed

#### Scenario: A malformed key in the path is refused
- **WHEN** the user edits `Tip` and merges `1podcast` into `resource`
- **THEN** both answers are `400 about:blank`

### Requirement: Managing types needs the token, holds for every user and logs no content
Every type operation SHALL require the token. Accepting, renaming and merging SHALL hold for every user, a V1 limit (ADR-0022). No type operation SHALL call the AI service or queue an item; their log lines and error answers MUST hold ids and counts only, never a key, name or reason (RG-12, RG-56, RG-72, RG-90, ADR-0027).

#### Scenario: The type operations need the token
- **WHEN** a client sends each of the three operations without a token, then with a wrong one
- **THEN** each answer is `401` and nothing is written

#### Scenario: A type accepted by one user is active for another
- **GIVEN** a proposed type `podcast`
- **WHEN** another user accepts it
- **THEN** the user's list and next référentiel hold `podcast` `active`

#### Scenario: Managing types sends nothing to the AI
- **GIVEN** public and private items of two users, analysed and waiting, some of a proposed type `podcast`
- **WHEN** the user lists, renames, accepts and merges types
- **THEN** the AI service receives no call, no item changes its status, and the next batch of each user holds the same items as before

#### Scenario: Managing types logs no content
- **GIVEN** a proposed type `zanzibar` named and proposed for the reason `zanzibar`, with an item titled `zanzibar`, and the log level `debug`
- **WHEN** the user lists, renames and merges it, with refused requests of each kind, and one that fails on a database error
- **THEN** no log line nor problem body contains `zanzibar`
