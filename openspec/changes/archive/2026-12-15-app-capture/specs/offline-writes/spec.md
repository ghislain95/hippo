# Spec Delta

## ADDED Requirements

### Requirement: A capture is queued with its capture id
A capture made in the app SHALL be written to the queue, with or without network, with a capture id drawn at that moment: a ULID of 26 characters whose first 48 bits are the current time in milliseconds. It SHALL keep that id for every sending (RG-06, RG-08, ADR-0035).

#### Scenario: A capture outlives the app
- **GIVEN** a note captured without network
- **WHEN** the app is closed, opened again, and the server answers
- **THEN** the server received `POST /api/items` with the note once

#### Scenario: Two captures of the same millisecond have two ids
- **WHEN** two notes are captured in the same millisecond
- **THEN** their capture ids match `^[0-7][0-9A-HJKMNP-TV-Z]{25}$`, share their first 10 characters, and differ

### Requirement: A capture is sent as the contract's capture
The replay SHALL send a link or a note as a JSON `POST /api/items` holding only `url` or `note`, `user_note` when there is one, `is_private`, `client_id` and `source` `manual`; and an image as `multipart/form-data` with one `image` part holding the file's bytes unchanged, under a neutral file name, and the same members as text fields (RG-01, RG-03, RG-07, RG-10).

#### Scenario: A private link with a note is sent
- **WHEN** `https://example.com/a` is captured with the note `à tester` and Privé on
- **THEN** the server received `{"url":"https://example.com/a","user_note":"à tester","is_private":true,"client_id":<its id>,"source":"manual"}` with the token

#### Scenario: An image is sent whole
- **WHEN** a PNG image is captured without a note
- **THEN** the server received a multipart body with `image`, declared `image/png`, the photo's bytes and the file name `<its id>.png`, `is_private` `false`, `client_id` and `source` `manual`, and no `user_note`, with the token

### Requirement: The captures are sent after the item writes, in their order
A replay SHALL send the pending item writes first, then the captures not refused in the order they were made, one request at a time (RG-06, RG-102).

#### Scenario: Writes leave before captures
- **GIVEN** a link captured, then an item pinned, then a note captured, without network
- **WHEN** the server answers again and a sync succeeds
- **THEN** the server received the pin, then the link, then the note

### Requirement: A capture sent twice makes one item
A capture whose answer was lost SHALL be sent again with the same capture id and the same content (RG-08).

#### Scenario: A lost answer is sent again unchanged
- **GIVEN** a server that receives a note and never answers
- **WHEN** 15 seconds pass, then the server answers and a sync succeeds
- **THEN** the server received the same body twice, byte for byte, and the block is empty once the item is synced

#### Scenario: A capture replayed after its item was deleted creates it again
- **GIVEN** a note whose first answer was lost, its item synced, then deleted by the user
- **WHEN** the replay sends the note again and the server answers `201`
- **THEN** the new item is shown after the sync, and no alert was shown

### Requirement: A capture the server refuses is kept, not sent again
A capture answered with a `4xx` other than `401`, `408` and `429`, `404` included, SHALL be kept as refused with its status and detail; the replay SHALL go on with the next captures and MUST NOT send a refused capture again nor say « Une modification n'a pas pu être appliquée » (RG-06).

#### Scenario: The captures after a refused one are still sent
- **GIVEN** two links captured without network, and a server that refuses the first with `400`
- **WHEN** the replay runs twice
- **THEN** the server received the first link once and the second once, the second is accepted, and no alert was shown

### Requirement: Without a usable answer the captures are kept for later
A `401`, a `408`, a `429`, any status that is neither a `2xx` nor a `4xx`, no network, or no answer within 15 seconds for a link or a note and 330 seconds for an image SHALL stop the replay and keep the capture for the next one (RG-06, ADR-0016).

#### Scenario: A server error keeps the capture
- **GIVEN** two notes captured, and a server that answers `500`
- **WHEN** the replay runs, then runs again with a server that answers
- **THEN** only the first note was sent the first time, and both are accepted the second time

#### Scenario: A slow image is given more time than a note
- **GIVEN** an image captured, and a server that answers it after 60 seconds with `201`
- **WHEN** the replay runs
- **THEN** the image is accepted and was sent once

#### Scenario: An image without answer is given up after 330 seconds
- **GIVEN** an image captured, and a server that never answers
- **WHEN** 330 seconds pass
- **THEN** its sending is cancelled and it is « Pas encore envoyée »

### Requirement: The images of the queue live with it and leave with it
The image of a capture SHALL wait in the app's `Library/Caches`, never in a backed-up folder, and be deleted once the capture is accepted, removed or dropped; at launch the app SHALL delete every image without a capture, and drop every capture not accepted whose image is gone (RG-06, RG-92).

#### Scenario: An accepted image leaves no file
- **WHEN** an image is captured and the server answers `201`
- **THEN** no image file is left

#### Scenario: An image without a capture is deleted at launch
- **GIVEN** an image file written while the app was killed before its capture was queued
- **WHEN** the app is opened again
- **THEN** the file is gone and nothing was sent

### Requirement: A new version of the queue keeps what waits in it
Opening a queue of an older schema version SHALL migrate it with its pending and accepted writes kept; only a newer version, or a migration that fails, SHALL empty it (RG-102).

#### Scenario: A pin pending before the update is still sent
- **GIVEN** a queue of version 1 holding a pending pin
- **WHEN** the app of this version opens it and the server answers
- **THEN** the server received `{"is_pinned":true}`, and a capture can be queued

### Requirement: The captures are bound to the token they were made with
Opened with another server or token, the queue SHALL drop its captures and their images with its writes: a capture MUST NOT leave under another token (RG-06, RG-90).

#### Scenario: A capture made with another token is never sent
- **GIVEN** a note and an image captured without network through a token T-A
- **WHEN** the app is opened with a token T-B and a sync succeeds
- **THEN** nothing was sent for them, the block is absent and no image file is left

### Requirement: A private capture goes to the server only
A private capture SHALL be queued and sent like the others, to the server only, with `is_private` `true` (RG-10, RG-12, RG-92).

#### Scenario: A private image is sent as private
- **WHEN** an image is captured with Privé on
- **THEN** the server received `is_private` `true`, and no request reached `analyze` nor `retry`
