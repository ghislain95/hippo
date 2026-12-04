# Delta: offline-sync

## ADDED Requirements

### Requirement: A change of the types and tags comes with the rows it changes
An incremental sync SHALL answer every type accepted, renamed or merged, to every user, every tag of the user renamed or merged, every item of the user a merge moved, and the tombstone of every merged type or tag since its token. It MUST NOT answer an item for a tag rename, a row for a change of its `item_count` only, nor anything for an edit that changed nothing (RG-72, RG-74, RG-97, ADR-0018, ADR-0035).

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

### Requirement: A type or tag merge is answered after what left it
The items a type or tag merge moves SHALL come, in the order of a sync, before the tombstone it leaves, so that a copy that applied some pages only does not lack the type or tag of an item it holds, as long as nothing wrote these items again since the merge (RG-97, ADR-0035).

#### Scenario: The tombstone of a type merge comes last
- **GIVEN** a full sync done, then `podcast`, with two items of the user, merged into `resource`
- **WHEN** the user sends a sync with the token and `limit=1`, following `next_cursor` until it is null
- **THEN** the pages hold the two items, then the tombstone of `podcast`

#### Scenario: The tombstone of a tag merge comes last
- **GIVEN** a full sync done, then `golang`, carried by two items, merged into `go`
- **WHEN** the user sends a sync with the token and `limit=1`, following `next_cursor` until it is null
- **THEN** the pages hold the two items, then the tombstone of `golang`

#### Scenario: A type key used again after the purge comes as a new type
- **GIVEN** a token of a sync done before `podcast` was merged into `resource`, the tombstone of `podcast` purged 31 days later, then a new type `podcast` proposed by the analysis of an item of the user
- **WHEN** the user sends a sync with that token, then a full sync
- **THEN** the first answer is `410 sync-expired`, and the full sync holds the new `podcast`, `proposed`, with `item_count` 1
