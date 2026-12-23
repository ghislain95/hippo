## MODIFIED Requirements

### Requirement: A change of the types and tags comes with the rows it changes
An incremental sync SHALL answer every type created, accepted, renamed or described, to every user, every tag of the user renamed or merged, every item of the user a merge moved, and the tombstone of every merged or deleted type and merged tag since its token. It MUST NOT answer an item for a tag rename, a row for a change of its `item_count` only, nor anything for an edit that changed nothing (RG-72, RG-74, RG-97, ADR-0018, ADR-0035).

#### Scenario: An accepted and a renamed type come to every user
- **GIVEN** a full sync done by the user, then another user accepting the proposed `podcast` and renaming `tip`
- **WHEN** the user sends a sync with the token
- **THEN** the answer holds `podcast` `active` and `tip` with its new name, and no other row

#### Scenario: A type merge comes with the user's moved items and its tombstone
- **GIVEN** a full sync done, then `podcast`, with a public and a private item of the user and an item of another user, merged into `resource`
- **WHEN** the user sends a sync with the token
- **THEN** the answer holds the user's two items with the type `resource`, the tombstone of `podcast` by its key, and no other row

#### Scenario: A tag rename comes alone
- **GIVEN** a full sync done, then the tag `golang`, carried by two items, renamed `go`
- **WHEN** the user sends a sync with the token
- **THEN** the answer holds the tag `go` with its id and `item_count` 2, and no item

#### Scenario: A tag merge comes with its items and its tombstone
- **GIVEN** a full sync done, then `golang`, carried by a public and a private item, merged into `go`
- **WHEN** the user sends a sync with the token
- **THEN** the answer holds both items with the id of `go` among their `tag_ids`, the tombstone of `golang`, and neither the tag `go` nor any other row

#### Scenario: Another user's tag changes never come
- **GIVEN** a full sync done, then another user renaming a tag and merging another
- **WHEN** the user sends a sync with the token
- **THEN** the answer is an empty last page

#### Scenario: An edit that changes nothing does not come
- **GIVEN** a full sync done, then `tip` edited with its current name and the tag `go` renamed « Go »
- **WHEN** the user sends a sync with the token
- **THEN** the answer is an empty last page

#### Scenario: A created type comes to every user with its description
- **GIVEN** a full sync done by the user, then another user creating « Podcast » with a description
- **WHEN** the user sends a sync with the token
- **THEN** the answer holds `podcast` `active` with its description and `item_count` 0, and no other row

#### Scenario: A type deleted then created again comes alive only
- **GIVEN** a full sync done holding `podcast`, then `podcast` deleted, a second sync, then « Podcast » created again
- **WHEN** the user sends a sync with the first token, then with the second
- **THEN** the second sync held the tombstone of `podcast` only, and each of these two answers holds `podcast` live and no tombstone
