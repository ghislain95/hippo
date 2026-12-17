# user-isolation Specification

## Purpose
Describes how the API as a whole keeps each user's data to that user (RG-90, ADR-0022): a sweep of every operation of the contract, called by one user with their own identifiers and with another user's, proves that no answer reveals the other user's data and that the other user's data never changes, and fails when a new operation arrives without its place in the sweep.

Terms used below: **the user** is the authenticated user; **the other user** a second user of the same database, with their own token; **the other user's state** is everything the API answers the other user (full sync, statistics, review, lists of categories, content types and tags, every item and image, the export, the list and the content of the editions, the choices of the watch); a **marker** is a word written in every title, note, annotation, tag and category name of one user, and in the bytes of their images. Every scenario runs on a real SQLite database with every migration applied, real image files, the fake AI service, and a clock the test sets.

## Requirements

### Requirement: Every operation of the contract is swept
The sweep SHALL hold an entry for every operation of the contract (`api/openapi.bundled.gen.json`), giving its calls as the user. An operation missing from the sweep SHALL fail the test, and an entry for an operation the contract no longer has SHALL fail it too.

#### Scenario: The sweep covers every operation of the contract
- **WHEN** the sweep reads the operations of the bundled contract
- **THEN** each has an entry, and each entry names an operation of the contract

#### Scenario: An operation without its entry fails the sweep
- **GIVEN** the operations of the contract with one entry left out
- **WHEN** the sweep checks its coverage
- **THEN** it reports the operation without entry

### Requirement: No answer to a user reveals another user's data
For every operation of the sweep, called by the user with their own identifiers and, where it takes one, with an identifier of the other user (item, image, category, tag), no answer SHALL hold the other user's marker, nor an identifier of an item, image, category or tag of the other user: not in a JSON body, a header, a problem, nor an entry of an export archive (RG-90). An identifier of the other user SHALL be answered as unknown (`404`, or the `400` of an unknown category or tag where the operation refuses an unknown reference).

#### Scenario: Reads with the user's own identifiers reveal nothing of the other user
- **GIVEN** two users with full libraries, each carrying their own marker
- **WHEN** the user calls every operation of the sweep with their own identifiers
- **THEN** no answer holds the other user's marker or identifiers

#### Scenario: The other user's identifiers are unknown to the user
- **GIVEN** an item, an image, a category and a tag of the other user
- **WHEN** the user calls every operation that takes one of them with it
- **THEN** each answers as for an unknown identifier, and holds nothing of the other user

#### Scenario: The export holds nothing of the other user
- **WHEN** the user exports the library
- **THEN** no entry name nor entry content of the archive holds the other user's marker, and no image bytes of the other user are in it

### Requirement: No operation of a user changes another user's data
After every call of the sweep by the user, writes included (capture, corrections, reading, deletion, analysis, retry, review, category, type and tag management), the other user's state SHALL be unchanged, except the changes to shared content types that ADR-0022 allows (RG-90).

#### Scenario: The other user's state is unchanged after every operation
- **GIVEN** the other user's state read before the sweep
- **WHEN** the user runs every call of the sweep, writes included
- **THEN** the other user's state read again is the same, the shared content types aside

#### Scenario: A capture of the same link creates the user's own item
- **GIVEN** a link the other user captured
- **WHEN** the user captures the same link
- **THEN** the user gets a new item of their own, not the other user's duplicate, and the other user's item is unchanged

#### Scenario: Shared content types reveal no item of the other user
- **GIVEN** a content type proposed for an item of the other user
- **WHEN** the user lists, renames, accepts or merges content types
- **THEN** the user's counts count only the user's items, and no answer holds the other user's marker

### Requirement: The sweep sends nothing to the AI for a private item
No call of the sweep SHALL send a private item of either user to the AI (RG-12); an analysis of the user's public item SHALL send nothing of the other user.

#### Scenario: The sweep sends no private item and nothing of the other user to the AI
- **GIVEN** private items of both users at every status
- **WHEN** the sweep runs, its analyses and retries included
- **THEN** the fake AI service received no private item, and nothing holding the other user's marker
