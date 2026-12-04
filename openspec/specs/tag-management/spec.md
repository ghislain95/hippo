# tag-management Specification

## Purpose
Describes how the user keeps their tags in order: listing them with their counts, renaming a tag and merging one into another, and how the former name of a renamed or merged tag is kept for 30 days for the answers of the AI only.

Terms used below: **the user** is the authenticated user, **another user** a second user of the same database; a **live** tag is not deleted; **renaming** and **merging** are `PATCH /api/tags/{tag_id}` and `POST /api/tags/{tag_id}/merge`; a **former name** is the name a tag had before a rename, or the name of a tag merged into it; **writes nothing** means that the next sync with the token of a sync done just before answers an empty page. Every scenario runs on a real SQLite database with every migration applied; tags, the other user and the dates come from test fixtures and a fake clock.

## Requirements

### Requirement: The tags are listed by name with their counts
`GET /api/tags` SHALL answer every live tag of the user, including a tag no item carries, by name, each with the count of the user's live items carrying it, private ones included. Another user's tags and merged tags MUST NOT be answered (RG-58, RG-74, RG-90).

#### Scenario: The tags are listed by name
- **GIVEN** the user's tags `kubernetes`, `go` and `docker`
- **WHEN** the user lists the tags
- **THEN** the answer is `200` with `docker`, `go`, `kubernetes`, in this order

#### Scenario: The list counts live items, private ones included
- **GIVEN** the tag `go` carried by a public item, a private item and a deleted item, and the tag `vieux` carried by no item
- **WHEN** the user lists the tags
- **THEN** `go` has `item_count` 2 and `vieux` is answered with `item_count` 0

#### Scenario: Merged tags and another user's tags are not listed
- **GIVEN** the user's tag `golang` merged into `go`, and another user's tag `jardin-secret`
- **WHEN** the user lists the tags
- **THEN** neither `golang` nor `jardin-secret` is answered

### Requirement: A tag is renamed to its normalised name
Renaming SHALL store the name normalised as a tag of the AI is and answer `200` with the tag; its id, its items and the manual corrections of its items MUST NOT change, and no item is queued. A name empty or malformed once normalised MUST answer `400 invalid-tag`; the same normalised name writes nothing (RG-58, RG-74).

#### Scenario: A tag is renamed
- **GIVEN** the tag `golang` carried by two items
- **WHEN** the user renames it « Go Lang »
- **THEN** the answer is `200` with the same id, the name `go-lang` and `item_count` 2, and both items carry it

#### Scenario: A renamed tag is found by its new name
- **GIVEN** an item carrying the tag `golang`
- **WHEN** the user renames the tag `go-lang`, then searches the items for `go-lang`, then for `golang`
- **THEN** the first search finds the item, the second does not

#### Scenario: A long name is cut to 40 characters
- **WHEN** the user renames `go` with a name of 45 letters
- **THEN** the tag is named by its first 40

#### Scenario: A name invalid once normalised is refused
- **WHEN** the user renames `go` « c++ », « cœur », a single space and « --- »
- **THEN** each answer is `400 invalid-tag` and `go` is unchanged

#### Scenario: The same normalised name writes nothing
- **WHEN** the user renames `go` « Go »
- **THEN** the answer is `200` with `go`, and it writes nothing

### Requirement: A tag name is unique for its user
Renaming a tag to the normalised name of another live tag of the user MUST answer `409 name-taken` and write nothing; merging is the gesture that reunites two tags. Another user's tags and merged tags do not take a name (RG-58, RG-74, RG-90).

#### Scenario: A name taken is refused
- **GIVEN** the tags `go` and `golang`
- **WHEN** the user renames `golang` « GO »
- **THEN** the answer is `409 name-taken` and both tags are unchanged

#### Scenario: The name of a merged tag is free
- **GIVEN** `golang` merged into `go`, and the tag `langage-go`
- **WHEN** the user renames `langage-go` « golang »
- **THEN** the answer is `200` with the name `golang`

#### Scenario: Another user's name is free
- **GIVEN** another user's tag `rust`
- **WHEN** the user renames their tag `rustlang` « rust »
- **THEN** the answer is `200`

### Requirement: A tag merge puts the target in place of the tag
Merging SHALL make every live item carrying the tag, private ones included, carry the target instead, once, delete the tag, and answer `200` with the target and its count; no item carries more tags than before. Manual corrections, pins, fiches, statuses and analysis dates MUST NOT change; no item is queued nor listed again in the review. It is all or nothing (RG-58, RG-61, RG-70, RG-74).

#### Scenario: A tag is merged into another
- **GIVEN** the tag `golang` on a public and a private item, and `go` on a third item
- **WHEN** the user merges `golang` into `go`
- **THEN** the answer is `go` with `item_count` 3, the three items carry `go` and not `golang`, and `golang` is not listed

#### Scenario: An item carrying both tags keeps one
- **GIVEN** an item carrying five tags, `golang` and `go` among them
- **WHEN** the user merges `golang` into `go`
- **THEN** the item carries four tags, `go` once

#### Scenario: Corrections and statuses are kept
- **GIVEN** an `analyzed` item whose tags were corrected by hand to `golang` and `api`, and a `submitted` item carrying `golang`
- **WHEN** the user merges `golang` into `go`
- **THEN** the first carries `go` and `api` with the same `user_edited`, the second is still `submitted`, and no item is queued

#### Scenario: A merged tag is found by the target's name
- **GIVEN** an item carrying the tag `golang`
- **WHEN** the user merges `golang` into `go`, then searches the items for `go`, then for `golang`
- **THEN** the first search finds the item, the second does not

#### Scenario: A tag merge that fails writes nothing
- **GIVEN** a database that refuses the write of the second item carrying `golang`
- **WHEN** the user merges `golang` into `go`
- **THEN** the answer is `500`, both items carry `golang`, and `golang` is listed

### Requirement: A tag merge is refused in a fixed order
Merging MUST answer, in this order: `400 about:blank` for a malformed id or a body outside the contract; `404` for a tag that is unknown, purged or another user's; the replay of a merge done; `400 invalid-merge-target` into itself; `400 unknown-tag` into a tag that is unknown, merged or another user's. Nothing is written then (RG-74, RG-90).

#### Scenario: A tag is not merged into itself
- **WHEN** the user merges `go` into `go`
- **THEN** the answer is `400 invalid-merge-target`

#### Scenario: An unknown target tag is refused
- **GIVEN** `rustlang` merged into `rust`, and another user's tag
- **WHEN** the user merges `go` into an id no tag has, into `rustlang`, and into the other user's tag
- **THEN** each answer is `400 unknown-tag` and `go` is still listed with its items

#### Scenario: The refusals of a tag merge come in a fixed order
- **WHEN** the user merges an unknown id with a body without target, then an unknown id into itself, then `go` into itself, then `go` into an unknown id
- **THEN** the answers are `400 about:blank`, `404`, `400 invalid-merge-target`, `400 unknown-tag`

### Requirement: A tag merge sent again answers its target
Merging a tag already merged, and not purged yet, into a tag whose merges end where its own end SHALL answer `200` with that final tag and write nothing; into any other tag, `404` (RG-74).

#### Scenario: A tag merge sent twice
- **GIVEN** `golang` merged into `go`
- **WHEN** the user merges `golang` into `go` again
- **THEN** the answer is `200` with `go`, and it writes nothing

#### Scenario: A tag merge sent again after the target was merged
- **GIVEN** `golang` merged into `go-lang`, then `go-lang` into `go`
- **WHEN** the user merges `golang` into `go-lang`, then into `go`, then into `rust`
- **THEN** the answers are `200` with `go`, `200` with `go`, then `404`

### Requirement: The tombstone of a tag holds no name
A merged tag SHALL keep in the tags, until purged, no name of its own but where it went; its name lives on as a former name only. A merged tag MUST NOT be renamed (RG-74, RG-79).

#### Scenario: A merged tag leaves no name in the tags
- **GIVEN** the tag `zanzibar`
- **WHEN** the user merges it into `go`
- **THEN** no row of the database's tags holds `zanzibar`

#### Scenario: A merged tag is not renamed
- **GIVEN** `golang` merged into `go`
- **WHEN** the user renames `golang` « golang-2 »
- **THEN** the answer is `404`

### Requirement: An answer of the AI follows the former name of a tag
A tag of a valid answer of the AI, batch or immediate, whose name no live tag of the user has but is the former name of one of the user's tags, renamed or merged into it and kept 30 days until the purge, SHALL be attached as that live tag, without an attempt counted. The last rename or merge of a name wins (RG-58, RG-74, RG-90).

#### Scenario: An answer carrying the former name of a renamed tag gets the tag
- **GIVEN** the tag `golang` on a public item, renamed `go` after a batch left, and a valid answer of that batch with the tags `golang` and `api`
- **WHEN** the batch is applied
- **THEN** the item carries `go` and `api`, `attempts` is 0, and no tag `golang` is created

#### Scenario: An answer carrying the name of a merged tag gets the target
- **GIVEN** `golang` merged into `go`, carried by a public item, and a valid immediate answer with the tags `golang` and `api`
- **WHEN** the AI service answers
- **THEN** the answer is `200` and the item carries `go` and `api`

#### Scenario: Successive renames and merges are followed
- **GIVEN** `golang` renamed `go-lang`, then `go-lang` merged into `go`, carried by a public item, and a valid answer with the tags `golang` and `api`
- **WHEN** the batch is applied
- **THEN** the item carries `go` and `api`

#### Scenario: The last rename of a name wins
- **GIVEN** the tag `k8s` renamed `kubernetes`, then the tag `k8` renamed `k8s` and again `k-8`, both on public items, and a valid answer with the tags `k8s` and `api`
- **WHEN** the batch is applied
- **THEN** the item carries `k-8` and `api`

#### Scenario: A tag renamed back and forth keeps its name
- **GIVEN** `go` renamed `golang`, then back `go`, on a public item, and a valid answer with the tags `go` and `golang`
- **WHEN** the batch is applied
- **THEN** the item carries `go` only, and no tag `golang` is created

#### Scenario: An answer whose former names lead to one tag is valid
- **GIVEN** `golang` merged into `go`, on a public item, and a `submitted` item whose valid answer carries the tags `go` and `golang`
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with the single tag `go` and `attempts` 0

#### Scenario: A correction of the tags is kept
- **GIVEN** `golang` renamed `go`, and a `submitted` item whose tags were corrected by hand to `rust`, with a valid answer carrying `golang` and `api`
- **WHEN** the batch is applied
- **THEN** the item carries `rust` only, and no tag is created

### Requirement: A former name never overrides a live tag nor reveals a private one
A tag of an answer of the AI whose name a live tag of the user has SHALL be that tag; a former name whose current tag no live non-private item carries MUST NOT be followed, the name being resolved as any new name; a former name older than 30 days and purged, another user's, or met by a tag typed by hand MUST NOT be followed either (RG-12, RG-52, RG-58, RG-60, RG-74, RG-90).

#### Scenario: A live tag of the name wins over a former name
- **GIVEN** `go` renamed `golang`, then the user typing the tag `go` on an item, both on public items, and a valid answer with the tags `go` and `api`
- **WHEN** the batch is applied
- **THEN** the item carries the new `go` and `api`, and not `golang`

#### Scenario: A former name of a tag carried only by private items is not followed
- **GIVEN** the tag `go` carried only by private items, renamed `projet-secret`, and a valid answer for a public item with the tags `go` and `api`
- **WHEN** the batch is applied
- **THEN** the item carries a new tag `go` and `api`, not `projet-secret`, and the next `<tags>` block holds `go` and not `projet-secret`

#### Scenario: A former name of a tag carried by no item is not followed
- **GIVEN** the tag `go` carried by no live item, renamed `golang`, and a valid answer with the tags `go` and `api`
- **WHEN** the batch is applied
- **THEN** the item carries a new tag `go` and `api`

#### Scenario: A purged former name is not followed
- **GIVEN** `golang` renamed `go` 31 days ago, the purge run since, and a valid answer with the tags `golang` and `api`
- **WHEN** the batch is applied
- **THEN** the item carries a new tag `golang` and `api`

#### Scenario: A tag typed by hand does not follow a former name
- **GIVEN** `golang` renamed `go`
- **WHEN** the user gives an item the tags `golang` and `api`
- **THEN** the answer is `200` and the item carries a new tag `golang` and `api`, not `go`

#### Scenario: A tag typed by hand under a former name takes the name over
- **GIVEN** `golang` renamed `go`, then the user typing `golang` on a public item, then merging that new `golang` into `rust`, and a valid answer with the tags `golang` and `api`
- **WHEN** the batch is applied
- **THEN** the item carries `rust` and `api`, not `go`

#### Scenario: Another user's former name is not followed
- **GIVEN** another user's tag `golang` renamed `go`, and a valid answer for the user's item with the tags `golang` and `api`
- **WHEN** the batch is applied
- **THEN** the user gets their own new tag `golang`, and the other user's tags carry no item of the user

### Requirement: The tag bodies follow the contract strictly
A body with an undeclared member, data after the value, a wrong type, a missing required member, null for a member, a target below 1, or a malformed id in the path MUST answer `400 about:blank` and write nothing (ADR-0017).

#### Scenario: A rename outside the contract is refused
- **WHEN** the user renames `go` with `{}`, an empty name, a null name, a numeric name, an undeclared member, and data after the object
- **THEN** each answer is `400 about:blank` and `go` is unchanged

#### Scenario: A tag merge outside the contract is refused
- **WHEN** the user merges `go` with `{}`, a null target, a target of `0`, and an undeclared member, then merges the id `abc`
- **THEN** each answer is `400 about:blank` and `go` is still listed

### Requirement: Only the owner manages a tag, and nothing reaches the AI nor the logs
Every tag operation SHALL require the token, and answer `404` for a tag that is unknown, merged (a merge sent again excepted) or another user's, writing nothing. No tag operation SHALL call the AI service or queue an item; log lines and error answers MUST hold ids and counts only, never a tag name (RG-12, RG-56, RG-90, ADR-0027).

#### Scenario: The tag operations need the token
- **WHEN** a client sends each of the three operations without a token, then with a wrong one
- **THEN** each answer is `401` and nothing is written

#### Scenario: Another user's tag is not found
- **GIVEN** another user's tag carried by one of their items
- **WHEN** the user renames and merges it
- **THEN** both answers are `404` and the other user's tags and items are unchanged

#### Scenario: Managing tags sends nothing to the AI
- **GIVEN** public and private items, analysed and waiting, carrying tags
- **WHEN** the user lists, renames and merges tags
- **THEN** the AI service receives no call and no item changes its status

#### Scenario: Managing tags logs no content
- **GIVEN** a tag `zanzibar` on an item titled `zanzibar`, and the log level `debug`
- **WHEN** the user lists, renames and merges it, with refused requests of each kind, and one that fails on a database error
- **THEN** no log line nor problem body contains `zanzibar`
