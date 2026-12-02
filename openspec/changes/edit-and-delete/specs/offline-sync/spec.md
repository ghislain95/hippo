# Spec Delta

## ADDED Requirements

### Requirement: A token older than a purged tombstone is refused with 410
A `sync_token` or sync `cursor` whose bound is below the modification sequence of a tombstone already purged MUST answer `410` with type `urn:hippo:problem:sync-expired`, even when it is younger than 30 days, so that the app never keeps a deleted row it could no longer learn about (RG-79, RG-97, ADR-0035).

#### Scenario: A token issued before a purged deletion answers 410
- **GIVEN** a token returned by a sync, then an item of the user deleted, then that tombstone purged
- **WHEN** the user sends a sync with the token
- **THEN** the answer is `410` with type `urn:hippo:problem:sync-expired`

#### Scenario: A token issued after the purged deletion is accepted
- **GIVEN** an item of the user deleted, then a sync that returned a token, then that tombstone purged
- **WHEN** the user sends a sync with the token
- **THEN** the answer is `200`

#### Scenario: A cursor issued before a purged deletion answers 410
- **GIVEN** the first page of a full sync with `limit=1` read, then an item of the user deleted and its tombstone purged
- **WHEN** the user follows the `next_cursor` of that first page
- **THEN** the answer is `410` with type `urn:hippo:problem:sync-expired`
