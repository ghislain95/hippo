# Spec Delta

## ADDED Requirements

### Requirement: A backup gives its copy of the database a new epoch
A backup MUST write a new random database epoch into its own copy of the database, before measuring and syncing it, and MUST NOT change the epoch of the live database. A copy without an epoch (a database behind the binary) MUST be left without one. A restored backup therefore refuses every sync token and cursor of the live database with `410` (RG-97, RG-98, ADR-0035, ADR-0039).

#### Scenario: A token of the live database is still accepted after a backup
- **GIVEN** a token returned by a sync of the live database
- **WHEN** a backup runs, then the user sends a sync with the token to the live service
- **THEN** the answer is `200`, and the live database and its write-ahead log are byte for byte what they were before the backup

#### Scenario: A restored backup refuses the tokens of the live database
- **GIVEN** a backup made after a sync of the live database returned a token
- **WHEN** the backup's `hippo.db` and `assets/` are copied into an empty data folder, the service starts on it, and the user sends a sync with that token
- **THEN** the answer is `410` with type `urn:hippo:problem:sync-expired`, and a sync without token then answers `200` with the items of the backup

#### Scenario: Each backup gets its own epoch
- **GIVEN** two backups of the same database, made one after the other
- **WHEN** the first is restored and the user syncs on it, then the second is restored in its place and the user sends a sync with the token of the first
- **THEN** the answer is `410` with type `urn:hippo:problem:sync-expired`

#### Scenario: A database behind the binary is copied without an epoch
- **GIVEN** a database whose last applied migration is older than the one that adds the database epoch
- **WHEN** a backup runs
- **THEN** it succeeds, its copy has the same last applied migration and holds no epoch, and its manifest's database size is the size of that copy

#### Scenario: The manifest counts the copy with its new epoch
- **GIVEN** a database with the epoch
- **WHEN** a backup runs
- **THEN** the manifest's database size equals the size of the backup's `hippo.db`, and that copy passes an integrity check

## MODIFIED Requirements

### Requirement: A backup restores to a working Hippo
Copying a backup's `hippo.db` and `assets/` into an empty data folder MUST give, at the next start of the same backend version, the items, private ones included, and the images of the backup, found by the search as before (RG-95, RG-98, ADR-0020).

#### Scenario: A restored backup serves the items and images as before
- **GIVEN** a backup of a data folder with a public item, a private item and an image
- **WHEN** its `hippo.db` and `assets/` are copied into an empty data folder and the service starts on it
- **THEN** the service starts, and both items and the image are served as they were when the backup was made

#### Scenario: A restored backup is searchable as before
- **GIVEN** a backup of a data folder with an analysed item titled « Levain maison » carrying the tag `boulange`, and a private note holding `confidentiel`
- **WHEN** its `hippo.db` and `assets/` are copied into an empty data folder, the service starts on it, and the user searches `levain`, then `boulange`, then `confidentiel`
- **THEN** each search finds its item, exactly once
