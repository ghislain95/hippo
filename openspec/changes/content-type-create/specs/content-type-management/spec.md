## ADDED Requirements

### Requirement: A content type is created with a name and when to use it
`POST /api/content-types` SHALL create, for every user, an `active` type without its own template from `name` and an optional `description`, and answer `201` with it, its `proposal_reason` null and its `item_count` 0. An item the analysis files under it gets a `generic` fiche. The name follows the rules of a renamed type; a name another live type has once normalised MUST answer `409 name-taken`. Refusals come in this order: `400 about:blank`, `409`; nothing is written then (RG-09, RG-54, RG-57, RG-72, ADR-0022).

#### Scenario: A type is created with its description
- **WHEN** the user creates a type with the name «  Podcast  » and the description «  Un épisode à écouter.  »
- **THEN** the answer is `201` with `key` `podcast`, the name « Podcast », the description « Un épisode à écouter. », `active`, `has_template` false, `proposal_reason` null and `item_count` 0, and the type is listed last

#### Scenario: A type is created without a description
- **WHEN** the user creates « Podcast » without `description`, then « Jeu » with a null one, then « Film » with one made of spaces
- **THEN** the three answers are `201` with `description` null

#### Scenario: A name another type has is refused at a creation
- **GIVEN** a proposed type « Podcast »
- **WHEN** the user creates « podcast », then « Recette »
- **THEN** both answers are `409 name-taken`, and it writes nothing

#### Scenario: A creation outside the contract is refused
- **WHEN** the user creates a type with `{}`, a null name, a blank name, a name of 41 characters, a name holding a line feed, a description of 201 characters, a description holding U+2028, an undeclared member `key`, and data after the object
- **THEN** each answer is `400 about:blank` and it writes nothing

#### Scenario: A created type is given to an item by hand
- **GIVEN** the created type `podcast`, and a private item with a `recipe` fiche
- **WHEN** the user gives the item the type `podcast`
- **THEN** the answer is `200` with the type `podcast` and the `recipe` fiche unchanged, `podcast` has `item_count` 1, and no item is queued

#### Scenario: An answer choosing a created type takes a generic fiche
- **GIVEN** the created type `podcast`, and two `submitted` items whose valid responses choose `podcast`, one with a `generic` fiche, one with a `resource` fiche
- **WHEN** the batch is applied
- **THEN** the first is `analyzed` with the type `podcast` and its `generic` fiche, and the second is `extracted` with one more attempt and nothing written

### Requirement: The server makes the key of a created type
The key of a created type SHALL be made from its name: lower case without accents, every run of other characters than letters and digits as one `_`, none at an edge, `type_` before a key that would start with a digit or be shorter than two characters, 31 characters at most. A key held by a live or a merged type, and `generic`, MUST NOT be given: the first free suffix `_2`, `_3` and so on is added, within the 31 characters. The key never changes after (RG-57, ADR-0035).

#### Scenario: The key comes from the name
- **WHEN** the user creates « Idée de cadeau », « 3D », « 本 » and a name of 40 letters `a`
- **THEN** their keys are `idee_de_cadeau`, `type_3d`, `type` and 31 letters `a`

#### Scenario: A key taken gets a suffix
- **GIVEN** `podcast` merged into `resource`, its tombstone not purged
- **WHEN** the user creates « Podcast », « Recipe » and « Generic »
- **THEN** their keys are `podcast_2`, `recipe_2` and `generic_2`

#### Scenario: A renamed created type keeps its key
- **GIVEN** the created type `podcast`
- **WHEN** the user renames it « Émission »
- **THEN** its key is still `podcast`, and creating « Podcast » gives `podcast_2`

### Requirement: The description of a type is trimmed and holds 200 characters at most
`description` SHALL be stored trimmed, 200 characters at most, without control character but line breaks and tabs, nor U+2028 or U+2029, else `400 about:blank`; null or blank, it is cleared. Any live type can be described; describing a proposed type MUST NOT accept it. A type the AI proposed has no description until the user writes one: its reason is never copied there (RG-09, RG-12, RG-57, RG-72).

#### Scenario: A starting type is described
- **WHEN** the user edits `tip` with the description «  Un geste court à refaire.  »
- **THEN** the answer is `200` with the description « Un geste court à refaire. », and `tip` keeps its name, its status and `has_template` true

#### Scenario: Describing a proposed type does not accept it
- **GIVEN** a proposed type `podcast` with a reason
- **WHEN** the user describes it
- **THEN** it is still `proposed`, with the description and its reason

#### Scenario: A description is cleared
- **GIVEN** the created type `podcast` with a description
- **WHEN** the user edits it with a null description, then again with one made of spaces
- **THEN** the first answer has `description` null, and the second writes nothing

#### Scenario: A type the AI proposes has no description
- **WHEN** a valid response proposes the type `podcast` with a reason
- **THEN** `podcast` is listed `proposed` with its reason and `description` null

### Requirement: Only an empty type without its own template is deleted
`DELETE /api/content-types/{type_key}` SHALL delete for good, for every user, a type, active or proposed, without its own template and without any live item of any user, private ones included, and answer `204`. Refusals come in this order: `400 about:blank` for a malformed key; `404` for an unknown or purged one; `409 type-has-template`; `409 type-not-empty`. Nothing is written then: no item ever loses its type by a deletion (RG-57, RG-72, RG-79, ADR-0022).

#### Scenario: An empty created type is deleted
- **GIVEN** the created type `podcast`, whose only item was deleted
- **WHEN** the user deletes it
- **THEN** the answer is `204`, and `podcast` is neither listed, nor in the next référentiel, nor accepted for an item

#### Scenario: An empty proposed type is deleted
- **GIVEN** a proposed type `podcast` whose only item was corrected to `resource`
- **WHEN** the user deletes it
- **THEN** the answer is `204` and the review no longer lists it

#### Scenario: A type with a private item is not deleted
- **GIVEN** the created type `podcast` with one private item
- **WHEN** the user deletes it
- **THEN** the answer is `409 type-not-empty`, and the item and `podcast` are unchanged

#### Scenario: A type another user has items of is not deleted
- **GIVEN** the created type `podcast` with an item of another user only
- **WHEN** the user, who sees `item_count` 0, deletes it
- **THEN** the answer is `409 type-not-empty`, holds nothing of the other user, and their item is unchanged

#### Scenario: A type with its own template is not deleted
- **GIVEN** `tip` without any item
- **WHEN** the user deletes `tip`, then `book`, which no type holds
- **THEN** the answers are `409 type-has-template` and `404`

### Requirement: Deleting a type is repeatable
Deleting a type already deleted or merged, and not purged yet, SHALL answer `204` and write nothing (RG-72, RG-79).

#### Scenario: A type deleted twice
- **GIVEN** a deleted type `podcast`, and `audio` merged into `resource`
- **WHEN** the user deletes each of them
- **THEN** both answers are `204`, it writes nothing, and an answer of the AI naming `audio` is still filed under `resource`

### Requirement: The key of a type deleted by hand is free at once
A type deleted by hand leads nowhere: its key SHALL be free for a creation and for a proposal of the AI before its tombstone is purged, and the type comes back with the new name, description, reason and status only. A valid answer that chooses its key without proposing it MUST be rejected, as for a category deleted by hand (RG-35, RG-57, RG-72, RG-74).

#### Scenario: A deleted type is created again
- **GIVEN** the created type `podcast` « Podcast » with a description, deleted
- **WHEN** the user creates « Podcast » without description
- **THEN** the answer is `201` with `key` `podcast` and `description` null

#### Scenario: The AI proposes a deleted type again
- **GIVEN** a deleted type `podcast`, and a `submitted` item whose valid response proposes `podcast` « Podcast audio » with a reason and a `generic` fiche
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with `attempts` 0 and the type `podcast`, which is `proposed`, named « Podcast audio », with this reason

#### Scenario: An answer choosing a type deleted meanwhile is rejected
- **GIVEN** a `submitted` item, `podcast` deleted after the batch left, and a valid response choosing `podcast`
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written, and `podcast` stays deleted

### Requirement: A type merge is refused for fixed reasons, in a fixed order
Merging MUST answer, in this order: `400 about:blank` for a body outside the contract; `404` for an unknown or purged key; the replay of a merge done; `400 invalid-merge-target` into itself; `400 unknown-content-type` into an unknown or merged key; `409 type-has-template` for a type with its own template, a starting type among them. Nothing is written then (RG-72, ADR-0017).

#### Scenario: A type is not merged into itself
- **GIVEN** a proposed type `podcast`
- **WHEN** the user merges `podcast` into `podcast`
- **THEN** the answer is `400 invalid-merge-target`

#### Scenario: An unknown or merged target is refused
- **GIVEN** a proposed type `podcast`, and `audio` merged into `resource`
- **WHEN** the user merges `podcast` into `book`, which no type holds, then into `audio`
- **THEN** both answers are `400 unknown-content-type` and `podcast` is still listed

#### Scenario: A type with its own template is not merged
- **WHEN** the user merges `tip` into `resource`
- **THEN** the answer is `409 type-has-template`, and `tip` is listed with its items

#### Scenario: An unknown type is not found
- **WHEN** the user merges `book`, which no type holds, into `resource`
- **THEN** the answer is `404`

#### Scenario: The refusals come in a fixed order
- **WHEN** the user merges `book` with a body without target, then `book` into itself, then `tip` into itself, then `tip` into `book`
- **THEN** the answers are `400 about:blank`, `404`, `400 invalid-merge-target`, `400 unknown-content-type`

### Requirement: The tombstone of a merged or deleted type keeps no content
A merged or deleted type SHALL keep, until purged, its key and, once merged, the type it was merged into, and no name, description nor reason; it MUST NOT be edited, and MUST NOT be chosen for an item by hand (RG-57, RG-60, RG-79).

#### Scenario: A merged or deleted type leaves no content
- **GIVEN** two proposed types, `podcast` and the empty `audio`, each named, described and proposed for the reason `zanzibar`
- **WHEN** the user merges `podcast` into `resource` and deletes `audio`
- **THEN** no row of the database's content types holds `zanzibar`

#### Scenario: A merged type is not edited
- **GIVEN** `podcast` merged into `resource`, and `audio` deleted
- **WHEN** the user edits each with the status `active`
- **THEN** both answers are `404`

#### Scenario: A merged type cannot be chosen by hand
- **GIVEN** `podcast` merged into `resource`
- **WHEN** the user gives an item the type `podcast`
- **THEN** the answer is `400 unknown-content-type` and the item is unchanged

## MODIFIED Requirements

### Requirement: An edit of a type applies its members all or nothing
Editing SHALL apply `name`, `description` and `status` together and answer `200` with the type; an absent member changes nothing, a refused member applies none. A body that changes nothing MUST write nothing. The key of a type never changes (RG-72).

#### Scenario: An active type is renamed
- **WHEN** the user edits `tip` with the name « Astuce rapide »
- **THEN** the answer is `200` with `key` `tip`, the name « Astuce rapide », `active`, and the next référentiel holds the line `tip | Astuce rapide`

#### Scenario: An edit that changes nothing writes nothing
- **WHEN** the user edits `recipe` with its current name surrounded by spaces, a blank description and the status `active`
- **THEN** the answer is `200` with the type unchanged, and it writes nothing

#### Scenario: A refused member applies none
- **GIVEN** a proposed type `podcast`
- **WHEN** the user edits it with the status `active`, a description and a name of 41 characters
- **THEN** the answer is `400 about:blank` and `podcast` is still `proposed` with its name and without description

### Requirement: A merge moves the items of a type without its own template, then deletes it
Merging a type without its own template, active or proposed, into another live type, active or proposed, SHALL move every live item of the type, of every user, private ones included, to the target, delete the type, and answer `200` with the target, whose name and status MUST NOT change, with the user's `item_count`. It is all or nothing (RG-57, RG-72, RG-90, ADR-0022).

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

#### Scenario: A created type is merged into an active type
- **GIVEN** the created type `podcast` with a description and two analysed items of the user, one of them private
- **WHEN** the user merges `podcast` into `tutorial`
- **THEN** the answer is `tutorial` unchanged but its `item_count`, both items have the type `tutorial` and their `generic` fiche, no item is queued, and `podcast` is not listed

### Requirement: The type bodies follow the contract strictly
A body with an undeclared member, data after the value, a wrong type, a missing required member, null for a member but `description`, no member for an edit, or a malformed key in the path or the body MUST answer `400 about:blank` and write nothing (ADR-0017).

#### Scenario: An edit outside the contract is refused
- **WHEN** the user edits `tip` with `{}`, a null name, a null status, a numeric name, an undeclared member, and data after the object
- **THEN** each answer is `400 about:blank` and `tip` is unchanged

#### Scenario: A merge outside the contract is refused
- **GIVEN** a proposed type `podcast`
- **WHEN** the user merges it with `{}`, a null target, the target `Resource`, and an undeclared member
- **THEN** each answer is `400 about:blank` and `podcast` is still listed

#### Scenario: A malformed key in the path is refused
- **WHEN** the user edits `Tip`, merges `1podcast` into `resource` and deletes `Tip`
- **THEN** the three answers are `400 about:blank`

### Requirement: Managing types needs the token, holds for every user and logs no content
Every type operation SHALL require the token. Creating, accepting, renaming, describing, merging and deleting SHALL hold for every user, a V1 limit (ADR-0022). No type operation SHALL call the AI service or queue an item; their log lines and error answers MUST hold ids and counts only, never a key, name, description or reason (RG-12, RG-56, RG-72, RG-90, ADR-0027).

#### Scenario: The type operations need the token
- **WHEN** a client sends each of the five operations without a token, then with a wrong one
- **THEN** each answer is `401` and nothing is written

#### Scenario: A type accepted by one user is active for another
- **GIVEN** a proposed type `podcast`
- **WHEN** another user accepts it
- **THEN** the user's list and next référentiel hold `podcast` `active`

#### Scenario: Managing types sends nothing to the AI
- **GIVEN** public and private items of two users, analysed and waiting, some of a proposed type `podcast`
- **WHEN** the user lists, creates, describes, renames, accepts, merges and deletes types
- **THEN** the AI service receives no call, no item changes its status, and the next batch of each user holds the same items as before

#### Scenario: Managing types logs no content
- **GIVEN** a proposed type `zanzibar` named, described and proposed for the reason `zanzibar`, with an item titled `zanzibar`, and the log level `debug`
- **WHEN** the user creates « Zanzibar 2 », lists, renames, describes, merges and deletes these types, with refused requests of each kind, and one that fails on a database error
- **THEN** no log line nor problem body contains `zanzibar`

## REMOVED Requirements

### Requirement: A type merge is refused in a fixed order
**Reason**: an active type is merged too: its scenario « An active type is not merged » holds for a type with its own template only (RG-72).
**Migration**: replaced by « A type merge is refused for fixed reasons, in a fixed order », which keeps every other scenario word for word.

### Requirement: The tombstone of a type keeps its key and where it went only
**Reason**: a type is deleted by hand too, and has a description: its scenario « A merged type leaves no name nor reason » covers both.
**Migration**: replaced by « The tombstone of a merged or deleted type keeps no content », which keeps every other scenario word for word.

## RENAMED Requirements

- FROM: `### Requirement: A merge moves the items of a proposed type, then deletes it`
- TO: `### Requirement: A merge moves the items of a type without its own template, then deletes it`
