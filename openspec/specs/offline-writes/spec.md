# offline-writes Specification

## Purpose
The iPhone app's local queue of writes, finished editions, changes of the shopping list and captures (RG-06, RG-102, RG-109, RG-123, ADR-0018): which writes of an item, which editions marked read, which changes of the list and which captures are queued, how they show at once, when and in which order they are replayed to the server, what an answer does to them, where the queue lives and what it never logs. What the app shows of a capture is `capture-screen`.

Terms used below: **the queue** is the app's local queue of writes; **the copy** is its local copy (`offline-cache`); a write is **pending** until the server answered it, **accepted** once it answered `2xx`; **the server** answers the writes as `item-editing` and `reading-progress` specify, scripted at the generated API client, and the syncs as `offline-sync` specifies; **without network**, every request fails before reaching the server, which records none. Every scenario runs in jest on a real SQLite queue and copy in a temporary folder; nothing mocks SQLite.

## Requirements

### Requirement: The item writes of RG-102 are queued and shown at once
The pin, the annotations, the capture note or the text of a note, a reading position, a forced read status, the content type, the category and the tags of an item SHALL be written to the queue, shown at once by the copy, and sent to the server by the replay, with or without network (RG-102, ADR-0018).

#### Scenario: A write without network is shown at once and kept
- **GIVEN** a copy holding an item not pinned, and a server that does not answer
- **WHEN** the item is pinned
- **THEN** the copy lists it under « Épinglés » at once, and the queue holds one pending write `{"is_pinned":true}` for it

#### Scenario: The queue outlives the app
- **GIVEN** a pending pin and a server that does not answer
- **WHEN** the app is closed, opened again, and the server answers
- **THEN** the server received `PATCH /api/items/{id}` with `{"is_pinned":true}`

#### Scenario: A write cut between the queue and the copy is shown at the next opening
- **GIVEN** a write stored in the queue while the app was killed before the copy showed it
- **WHEN** the app is opened again, offline
- **THEN** the copy shows the write

### Requirement: Each field is sent alone, the last write of a field winning
Each pending write of the pin, the annotations, the note, the type, the category or the tags SHALL be sent as its own `PATCH /api/items/{id}` carrying that field only, the category being the main one and the others, always sent together, and the note going with those it may have been written from; a new write of the same field of the same item SHALL replace the pending one. The server may have applied that one already, its answer lost or not come yet: a note SHALL then keep the notes the pending one went with, followed by its text, each once, 20 at most and 200,000 characters in all: the first always, then the latest that fit (RG-04, RG-50, RG-60, RG-102, ADR-0018).

#### Scenario: Two fields are sent as two requests
- **GIVEN** an item pinned and annotated without network
- **WHEN** the server answers again and a sync succeeds
- **THEN** the server received `{"is_pinned":true}` then `{"annotations":"…"}`, in two requests

#### Scenario: For one field the last write wins
- **GIVEN** an item pinned, unpinned, then pinned again without network
- **WHEN** the server answers again and a sync succeeds
- **THEN** the server received one request, `{"is_pinned":true}`

#### Scenario: The main category and the others are one write
- **GIVEN** an item in IA filed without network in Dev, then given Infra as another category, then filed in Cuisine without any other
- **WHEN** the server answers again and a sync succeeds
- **THEN** the server received one request, `{"category_id":<Cuisine>,"secondary_category_ids":[]}`

#### Scenario: A note is sent with the one it was written from
- **GIVEN** a link with the note « A », changed to « B » then to « C » without network
- **WHEN** the server answers again and a sync succeeds
- **THEN** « C » was shown at once, and the server received one request, `{"user_note":"C","user_note_bases":["A","B"]}`

#### Scenario: A note changed while the former one leaves keeps both
- **GIVEN** a link with the note « A », then in turn two without note, changed to « B », which is on its way
- **WHEN** the note is changed to « C », to « C », then cleared, before the server answers
- **THEN** once it answered, the server received « C » with « A » and « B », « C » with none and « B », then no note with none and « B »

#### Scenario: A long note written many times without network still leaves
- **GIVEN** a link with a note of 50,000 characters, written again whole 20 times without network
- **WHEN** the server answers again and a sync succeeds
- **THEN** the server accepts one request of less than 1 MiB, with the last note, the first one it was written from and the latest ones that fit

### Requirement: The writes are replayed in the order they were made
The replay SHALL send the pending writes of an item in the order they were made, a replaced write taking the place of its last change; writes of different items keep no order between them (RG-102).

#### Scenario: Writes are replayed in their order
- **GIVEN** an item whose category, then pin, then category again were written without network
- **WHEN** the server answers again and a sync succeeds
- **THEN** the server received `{"is_pinned":…}` then `{"category_id":<the second category>,"secondary_category_ids":[]}`

### Requirement: The reading writes of an item keep their meaning
The reading writes of an item SHALL be queued so that the server ends in the state RG-75 gives for the gestures in their order: a position after a forced « Lu » is sent with it; a position after a forced « Non lu » is sent after it; a forced « Non lu » replaces the reading writes before it; a position replaces the position before it (RG-75, RG-76, RG-102).

#### Scenario: A position after Lu is sent with it
- **GIVEN** an item marked read, then read to 30 %, without network
- **WHEN** the server answers again and a sync succeeds
- **THEN** the server received one progress request, `{"read_status":"read","read_progress":0.3}`

#### Scenario: A position after Non lu is sent after it
- **GIVEN** a read item marked unread, then opened again, without network
- **WHEN** the server answers again and a sync succeeds
- **THEN** the server received `{"read_status":"to_read"}`, then `{"read_progress":0}`

#### Scenario: Non lu replaces the reading writes before it
- **GIVEN** an item read to 60 %, then marked read, then marked unread, without network
- **WHEN** the server answers again and a sync succeeds
- **THEN** the server received one progress request, `{"read_status":"to_read"}`

#### Scenario: The reading shown follows RG-75
- **GIVEN** a copy holding an item to read, an item in progress at 40 % and an item read
- **WHEN** a position of 97 % is written for the first, 20 % for the second, and 30 % for the third, without network
- **THEN** the copy lists the first as read, the second in progress at 20 %, the third read at 30 %

### Requirement: The replay runs after a sync and after each write
The replay SHALL run after each sync that ends up to date, and after each write of the queue; never while a sync runs, a replay asked meanwhile running after it; never two at a time. After a replay that got at least one answer, one more sync SHALL be requested (RG-102, ADR-0018).

#### Scenario: A write with network is sent at once
- **GIVEN** a server that answers
- **WHEN** an item is pinned
- **THEN** the server received the write before any other sync was requested, then one sync

#### Scenario: A write made during a sync is sent after it
- **GIVEN** a sync whose page is held
- **WHEN** an item is pinned, then the page is released
- **THEN** the server received the write after the sync's last page, never before

#### Scenario: Nothing pending sends nothing
- **GIVEN** an empty queue
- **WHEN** a sync succeeds
- **THEN** the server received no write and no second sync

### Requirement: An accepted write stays shown until the sync after it
A write the server accepted SHALL leave the queue only at the end of the first sync started after its answer that ends up to date; until then, the copy SHALL keep showing it, even when a sync brings the item as it was before the write (RG-102, ADR-0035).

#### Scenario: An accepted write stays shown until the next sync brings it
- **GIVEN** a pin accepted by the server while a sync, started before the answer, brings the item not pinned
- **WHEN** that sync ends, then the next sync brings the item pinned
- **THEN** the item was shown pinned all along, and the queue is empty after the second sync

### Requirement: A refused write is dropped and said once
A write the server refuses with a `400` or another `4xx` than `401`, `404`, `408` and `429` SHALL be dropped, the item shown again as the copy holds it, and the app SHALL say it once with « Une modification n'a pas pu être appliquée »; the replay SHALL go on with the next writes (RG-58, RG-74, RG-102).

#### Scenario: A category merged meanwhile is dropped and said once
- **GIVEN** an item moved to Kubernetes without network, and a server that answers `400 unknown-category`
- **WHEN** the server answers again and syncs succeed twice
- **THEN** « Une modification n'a pas pu être appliquée » and « La catégorie choisie n'existe plus. L'élément garde celle du serveur. » were shown once, the item shows its server category, and the queue is empty

#### Scenario: The writes after a refused one are still sent
- **GIVEN** a refused category write followed by a pin of the same item
- **WHEN** the replay runs
- **THEN** the server received both, and the pin is accepted

### Requirement: A write for an item deleted meanwhile is dropped silently
A pending write answered `404` SHALL be dropped without any message (RG-79, RG-102).

#### Scenario: An item deleted meanwhile drops its writes silently
- **GIVEN** an item annotated without network, deleted on the server meanwhile
- **WHEN** the server answers the write with `404`
- **THEN** the queue is empty and no alert was shown

### Requirement: Without a usable answer the writes are kept for later
A `401`, a `408`, a `429`, a `5xx`, no answer within 15 seconds or no network SHALL stop the replay and keep every pending write, the one sent included, for the next replay (RG-102, ADR-0016).

#### Scenario: A server error stops the replay and keeps the writes
- **GIVEN** two pending writes, and a server that answers the first with `500`
- **WHEN** the replay runs, then runs again with a server that answers
- **THEN** the second write was not sent the first time, and both are accepted the second time

#### Scenario: A refused token keeps every write
- **GIVEN** a pending write, and a server that answers `401`
- **WHEN** the replay runs
- **THEN** the write is still pending and no alert about it was shown

#### Scenario: A write without answer is kept
- **GIVEN** a pending write, and a server that never answers
- **WHEN** the replay runs and 15 seconds pass
- **THEN** the write is still pending

#### Scenario: A server that asks to try later keeps the writes
- **GIVEN** a pending write, and a server that answers `408`, then `429`
- **WHEN** the replay runs twice
- **THEN** the write is still pending, it was sent each time, and no alert about it was shown

### Requirement: A position measured on a fiche replaced meanwhile is dropped
Each position SHALL carry the analysis date of the fiche it was measured on; at the replay, a position whose date is not the copy's for that item SHALL be dropped silently, a forced status sent with it kept; an immediate analysis that succeeded SHALL drop the item's pending positions (RG-62, RG-102).

#### Scenario: A position on a replaced fiche is dropped silently
- **GIVEN** an item read to 60 % without network, then reanalysed on the server, the sync bringing its new analysis date
- **WHEN** the replay runs
- **THEN** no progress request was sent, no alert was shown, and the queue is empty

#### Scenario: A forced Lu keeps its status when its position is dropped
- **GIVEN** an item marked read then read to 30 % without network, then reanalysed on the server and synced
- **WHEN** the replay runs
- **THEN** the server received `{"read_status":"read"}` only

#### Scenario: An immediate analysis drops the pending positions of its item
- **GIVEN** an item with a pending position and a pending pin
- **WHEN** its immediate analysis succeeds
- **THEN** the queue holds the pin only

### Requirement: Deleting, analysing and queuing again are never queued
A deletion, an immediate analysis and a « Relancer » SHALL be sent only with the network and never stored in the queue; a deletion that succeeded SHALL drop every pending write of its item (RG-33, RG-35, RG-79, RG-102).

#### Scenario: A network action without answer is not queued
- **GIVEN** a server that does not answer
- **WHEN** a deletion, an immediate analysis and a « Relancer » are tried, then the server answers and a sync succeeds
- **THEN** the server received each once and nothing after, and the queue is empty

#### Scenario: A deleted item's pending writes are dropped
- **GIVEN** an item with a pending pin that the server could not take yet
- **WHEN** the item is deleted and the server answers `204`
- **THEN** the queue is empty

### Requirement: A private item's writes are queued like the others
The writes of a private item SHALL be queued and replayed like the others, to the server only (RG-11, RG-12, RG-92).

#### Scenario: A private item's annotations are replayed to the server only
- **GIVEN** a private item annotated without network
- **WHEN** the server answers again and a sync succeeds
- **THEN** the server received `PATCH /api/items/{id}` with the annotations, and no request reached `analyze` nor `retry`

### Requirement: The queue lives next to the copy, out of the backups, bound to its token
The queue SHALL be its own file in the copy's caches folder (`Library/Caches`), never in a backed-up folder, created at its own schema version, and bound to the same fingerprint of server URL and token as the copy, never the token itself; opened with another server or token, it SHALL be emptied (RG-90, RG-92, RG-102, ADR-0016).

#### Scenario: The queue goes to the caches folder next to the copy
- **GIVEN** the default database folder `/var/mobile/Containers/Data/Application/X/Documents/SQLite`
- **WHEN** the queue is opened
- **THEN** its file is in `/var/mobile/Containers/Data/Application/X/Library/Caches/SQLite`, beside the copy, and its schema version is the current one

#### Scenario: A queue filled for another token is emptied
- **GIVEN** a queue holding a pending pin written through a token T-A
- **WHEN** the app opens it with a token T-B
- **THEN** the queue is empty, nothing is sent for the pin, and no file holds T-A nor T-B

### Requirement: The queue and the replay log nothing
No log line of the app SHALL hold a written value, a tag name, an annotation, an item id or the token, on a write, a replay, a refusal or an error (ADR-0027).

#### Scenario: The replay logs neither token nor content
- **GIVEN** pending annotations « secret » and tag `projet-x`, and a server that answers `500`, then `400`, then `401`
- **WHEN** the replay runs three times
- **THEN** no console output holds « secret », `projet-x`, the item's id nor the token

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
Opening a queue of an older schema version SHALL migrate it with its pending and accepted writes kept. A queue of a newer version SHALL be emptied. A migration that fails SHALL empty the queue too, unless it holds, for the server and the token of this build, something the server has not accepted: a capture, refused ones included, a change of an item other than its reading, a change of the shopping list or a gesture on a follow. That queue SHALL then be left as it was, the copy unavailable until the app is opened again (RG-06, RG-90, RG-102).

#### Scenario: A pin pending before the update is still sent
- **GIVEN** a queue of version 1 holding a pending pin
- **WHEN** the app of this version opens it and the server answers
- **THEN** the server received `{"is_pinned":true}`, and a capture can be queued

#### Scenario: A migration that fails loses no capture
- **GIVEN** a queue of the former version with a link and an image to send, and a phone without room left for its migration
- **WHEN** the app is opened, then opened again once there is room
- **THEN** the first time the queue holds the same rows and its image, and the second time both captures are sent

#### Scenario: A migration that fails loses no change
- **GIVEN** a queue of the former version with pending annotations and no capture, and a phone without room left for its migration
- **WHEN** the app is opened, then opened again once there is room
- **THEN** the second time the server receives the annotations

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

### Requirement: A finished edition is queued and shown read at once
Finishing an edition SHALL be written to the queue, shown at once by the copy, and sent as `PUT /api/editions/{date}/read` by the replay, after the pending writes of the items and before the captures, with or without network. It SHALL stay shown read until a refresh of the editions started after the server accepted it (RG-102, RG-123).

#### Scenario: An edition finished without network is sent later
- **GIVEN** an edition finished without network, and the app closed
- **WHEN** the app is opened again and the server answers
- **THEN** the edition was shown read all along, and the server received one `PUT` for its day

#### Scenario: A refresh does not undo an edition just finished
- **GIVEN** an edition finished while a sync was running, whose list gives it as not read
- **WHEN** that sync ends, then the server accepts the mark and the next sync gives it as read
- **THEN** the edition was shown read all along, and the queue is empty

#### Scenario: An edition finished twice is sent once
- **GIVEN** an edition finished twice without network
- **WHEN** the server answers again
- **THEN** it received one `PUT` for that day

#### Scenario: A finish cut between the queue and the copy is shown at the next opening
- **GIVEN** a finish stored in the queue while the app was killed before the copy showed it
- **WHEN** the app is opened again, offline
- **THEN** the edition is shown read

#### Scenario: The finish goes after the item writes and before the captures
- **GIVEN** a note captured, an edition finished, then an item pinned, all without network
- **WHEN** the server answers again
- **THEN** it received the pin, then the mark of the edition, then the capture

### Requirement: The finish of an edition deleted meanwhile is dropped silently
A finish answered `404` or any other `4xx` than `401`, `408` and `429` SHALL be dropped without any message. Any other failure SHALL keep it for the next replay. A finish that the server answers by `408`, `429`, `5xx` or a body that cannot be read SHALL not hold back the captures; `401` or no answer SHALL stop the replay (RG-06, RG-114, RG-123).

#### Scenario: An edition deleted meanwhile drops its finish
- **GIVEN** an edition finished without network, deleted on the server before the replay
- **WHEN** the server answers `404`
- **THEN** the queue is empty, nothing was shown, and the next writes are sent

#### Scenario: A server that fails keeps the finish
- **GIVEN** a finish to send, and a server that answers `500`, then `401`, then `200`
- **WHEN** the replay runs three times
- **THEN** it was sent each time, and the queue is empty after the third

#### Scenario: A finish the server fails on does not hold back the captures
- **GIVEN** a finish and a note to send, and a server that answers each mark by `408`, `429`, `500`, `503` or a body that is not JSON
- **WHEN** the replay runs
- **THEN** the note was received, and the finish is still in the queue, its edition shown read

### Requirement: The queue keeps what waits when it learns the editions
A queue of the former version SHALL be migrated with its writes and captures kept; a queue opened for another server or token SHALL lose the finishes too (RG-06, RG-102).

#### Scenario: A queue of the former version keeps its writes
- **GIVEN** a queue of version 2 with a pin and a note to send
- **WHEN** the app opens it, an edition is finished and the server answers
- **THEN** the server received the pin, the mark of the edition and the note

#### Scenario: Another token empties the finishes
- **GIVEN** a queue that holds a finish
- **WHEN** it is opened with another token
- **THEN** it holds none

### Requirement: The changes of the shopping list are queued and shown at once
Each gesture on the shopping list SHALL be written to the queue with its own change id, shown at once, and sent by the replay in the order made, 100 at a time, with or without network; the answered list SHALL replace the one held (RG-102, RG-109, ADR-0018).

#### Scenario: The list is changed without network
- **GIVEN** a list with épinards and lait de coco, and a server that does not answer
- **WHEN** épinards is ticked and « café » added, the app closed and opened again
- **THEN** épinards is ticked and « café » is there; once the server answers, it received both changes in one request, in order

#### Scenario: The answer brings what the other iPhone did
- **GIVEN** a list on which another iPhone ticked lait de coco
- **WHEN** épinards is ticked here, with network
- **THEN** both are shown ticked, and no sync was requested

#### Scenario: The app and the server apply a change alike
- **GIVEN** the cases shared with the server: each kind of change, alone and after another, on ids known, unknown and twice
- **WHEN** each is applied by the app
- **THEN** the list is the one the server answers

### Requirement: The shopping list is read after each sync
After each sync the server answered, the app SHALL ask the shopping list and replace the one it holds; an answer asked before the last accepted change SHALL be ignored; a failure SHALL change nothing, neither the list nor the state of the sync (RG-97, RG-109).

#### Scenario: A slow answer does not bring back an older list
- **GIVEN** a list asked, its answer held, and épinards ticked and accepted meanwhile
- **WHEN** the answer arrives, with épinards not ticked
- **THEN** épinards is still shown ticked

#### Scenario: A failed reading leaves the library up to date
- **GIVEN** a server that answers the sync and `500` for the list
- **WHEN** a sync runs
- **THEN** the state is up to date, the list held is still shown, and the editions are refreshed

### Requirement: A change of the list never blocks the rest of the queue
A change the server refuses with another `4xx` than `401`, `404`, `408` and `429` SHALL be dropped alone and said once; after a `404`, `408`, `429`, `5xx` or an unreadable answer the changes SHALL be kept and the replay SHALL go on with the writes of items and the captures; after a `401` or without answer everything SHALL be kept (RG-102, RG-109).

#### Scenario: One refused change is dropped and said once
- **GIVEN** three pending changes, the second of which the server refuses
- **WHEN** the replay runs twice
- **THEN** the first and the third are applied, « Un changement de la liste de courses n'a pas pu être appliqué. » is shown once, and the queue is empty

#### Scenario: A server without the list keeps its changes
- **GIVEN** a server that answers `404` for the list, a pending change and a pending pin
- **WHEN** the replay runs
- **THEN** the pin is accepted, the change is still in the queue and shown, and nothing is said

### Requirement: The shopping list follows the life of the copy and of the queue
The list held and its pending changes SHALL be kept by a full sync and by a new version of the copy or of the queue, and emptied for another server or token (RG-90, RG-92, RG-109).

#### Scenario: A full sync leaves the list
- **GIVEN** a list held and a pending change
- **WHEN** the server answers `410` and a full sync replaces the copy
- **THEN** the list and the change are still shown

#### Scenario: Another token empties the list
- **GIVEN** a list held and a pending change
- **WHEN** the app is opened with another token
- **THEN** neither is there, and nothing is sent

#### Scenario: An older queue learns the list and keeps what waits
- **GIVEN** a queue of the version before, with a pin, a finished edition and a capture waiting
- **WHEN** the app is opened
- **THEN** the three are still pending, and a change of the list can be queued

### Requirement: The gestures on the followed events are queued and shown at once
Following, stopping and taking up again SHALL be written to the queue, with the identifier of the follow chosen by the app, shown at once by the copy, and sent by the replay in the order made, after the finishes of the editions and before the captures, with or without network. A gesture SHALL stay shown until a refresh of the follows started after the server accepted it (RG-102, RG-128).

#### Scenario: A gesture made without network is sent later
- **GIVEN** an event followed without network, and the app closed
- **WHEN** the app is opened again and the server answers
- **THEN** the event was shown followed all along, and the server received one creation

#### Scenario: A refresh does not undo a gesture just made
- **GIVEN** a follow stopped while a sync was running, whose list gives it as active
- **WHEN** that sync ends, then the server accepts the stop and the next sync gives it as stopped
- **THEN** the follow was shown stopped all along, and the queue is empty

#### Scenario: A gesture cut between the queue and the copy is shown at the next opening
- **GIVEN** a creation stored in the queue while the app was killed before the copy showed it
- **WHEN** the app is opened again, offline
- **THEN** the event is shown followed

#### Scenario: The gestures go after the finishes and before the captures
- **GIVEN** a note captured, an event followed and an edition finished, all without network
- **WHEN** the server answers again
- **THEN** it received the mark of the edition, then the creation, then the capture

### Requirement: A gesture the server refuses is dropped and said once
A creation answered by a `4xx` other than `401`, `408` and `429` SHALL be dropped with the gestures made after it, and said once: « Une nouvelle n'a pas été suivie : tu en suis déjà 10. » for `news-limit`, « Une nouvelle n'a pas été suivie : ses médias refusent l'IA. » for `ai-refused`, « Une nouvelle n'a pas été suivie : son édition n'est plus disponible. » for `404`, « Une nouvelle n'a pas été suivie. » for any other (a `400`). A stop answered by such a `4xx` SHALL be dropped without any message. A taking up again answered `404` SHALL be dropped without any message; answered by another such `4xx`, it SHALL be dropped and said once: « Une nouvelle n'a pas été reprise : tu en suis déjà 10. » for `news-limit`, « Une nouvelle n'a pas été reprise. » otherwise. A creation answered `200` with another identifier SHALL replace the follow of the app by that one, and drop its waiting gestures. Any other failure SHALL keep the gesture: `408`, `429`, `5xx` or an unreadable body SHALL not hold back the captures; `401` or no answer SHALL stop the replay (RG-102, RG-128).

#### Scenario: A follow refused at the replay is said once
- **GIVEN** an event followed without network, while the other iPhone made the tenth follow
- **WHEN** the server answers `409` with the type `urn:hippo:problem:news-limit`, and the replay runs again
- **THEN** « Une nouvelle n'a pas été suivie : tu en suis déjà 10. » was shown once, the event offers « Suivre », and the queue is empty

#### Scenario: A creation refused for its form is said once
- **GIVEN** an event followed without network
- **WHEN** the server answers the creation `400`, and the replay runs again
- **THEN** « Une nouvelle n'a pas été suivie. » was shown once, the event offers « Suivre », and the queue is empty

#### Scenario: A stop of a follow deleted meanwhile is dropped silently
- **GIVEN** a stop waiting, and a server that answers `404`
- **WHEN** the replay runs
- **THEN** the queue is empty, nothing was shown, and the next writes are sent

#### Scenario: A follow made on both iPhones becomes one
- **GIVEN** an event followed here without network, then stopped here, while the other iPhone followed it
- **WHEN** the server answers the creation with the follow of the other iPhone
- **THEN** the copy holds that follow, the stop was not sent, and the event shows « Suivie »

#### Scenario: A server that fails keeps the gesture without holding back the captures
- **GIVEN** a creation and a note to send, and a server that answers the creation by `500`
- **WHEN** the replay runs
- **THEN** the note was received, and the creation is still in the queue, its event shown followed

### Requirement: The queue keeps what waits when it learns the follows
A queue of the former version SHALL be migrated with its writes, finishes, changes of the list and captures kept; a queue opened for another server or token SHALL lose the gestures on the follows too (RG-06, RG-90, RG-102).

#### Scenario: A queue of the former version keeps its writes
- **GIVEN** a queue of version 4 with a pin, a change of the list and a note to send
- **WHEN** the app opens it, an event is followed and the server answers
- **THEN** the server received the pin, the change, the creation and the note

#### Scenario: Another token empties the gestures
- **GIVEN** a queue that holds a creation
- **WHEN** it is opened with another token
- **THEN** it holds none

### Requirement: The marks of an event are queued and shown at once
Marking an event read, unread, dismissed or put back SHALL be written to the queue with the day and the making of its edition, shown at once, and sent as `PATCH /api/editions/{date}/stories/{story_id}` by the replay, with or without network. A new mark of the same field of the same event SHALL replace the one waiting; the fields waiting for one event SHALL go in one request. A mark SHALL stay shown until a refresh of the editions started after the server accepted it (RG-102, RG-123, RG-133).

#### Scenario: A dismissal without network is sent later
- **GIVEN** an event dismissed without network, and the app closed
- **WHEN** the app is opened again and the server answers
- **THEN** the event was out of the list all along, and the server received one `PATCH` with `{"dismissed":true,"read":true}` and the `made_at` of its edition

#### Scenario: For one field the last mark wins
- **GIVEN** an event marked read, unread, then read again without network
- **WHEN** the server answers again
- **THEN** it received one `PATCH` for that event, with `{"read":true}`

#### Scenario: A refresh does not undo a mark just made
- **GIVEN** an event dismissed while a refresh was running, whose list gives it not dismissed
- **WHEN** that refresh ends, then the server accepts the mark and the next refresh gives it dismissed
- **THEN** the event was out of the list all along, and the queue is empty

#### Scenario: A mark cut between the queue and the copy is shown at the next opening
- **GIVEN** a mark stored in the queue while the app was killed before the screen showed it
- **WHEN** the app is opened again, offline
- **THEN** the event is shown with that mark

### Requirement: The marks go after the finishes, and a finish reads what was unread before it
The replay SHALL send the marks after the finishes of the editions and before the gestures on the follows and the captures. Finishing an edition SHALL drop the marks « unread » of its events waiting in the queue, and show all its events read but those marked unread after it (RG-102, RG-123).

#### Scenario: A mark made after the finish goes after it
- **GIVEN** an edition finished, then one of its events marked unread, all without network
- **WHEN** the server answers again
- **THEN** it received the mark of the edition, then the `PATCH` with `{"read":false}`, and the event is shown unread

#### Scenario: An unread mark made before the finish is dropped
- **GIVEN** an event marked unread, then its edition finished, without network
- **WHEN** the server answers again
- **THEN** it received the mark of the edition and no `PATCH` for that event, and the event is shown read

#### Scenario: The marks go before the follows and the captures
- **GIVEN** a note captured, an event followed, an event dismissed and an edition finished, all without network
- **WHEN** the server answers again
- **THEN** it received the mark of the edition, then the `PATCH`, then the creation, then the capture

### Requirement: A mark the server refuses is dropped silently
A mark answered `404` or any other `4xx` than `401`, `408` and `429` SHALL be dropped without any message, and the event shown as the copy holds it. `408`, `429`, `5xx` or a body that cannot be read SHALL keep it without holding back the follows nor the captures; `401` or no answer SHALL stop the replay (RG-06, RG-114, RG-123).

#### Scenario: A mark for an edition deleted meanwhile is dropped
- **GIVEN** an event dismissed without network, whose edition is deleted on the server before the replay
- **WHEN** the server answers `404`
- **THEN** the queue is empty, nothing was shown, and the next writes are sent

#### Scenario: A server that fails keeps the mark without holding back the captures
- **GIVEN** a mark and a note to send, and a server that answers the mark by `500`
- **WHEN** the replay runs
- **THEN** the note was received, and the mark is still in the queue, its event shown with it

### Requirement: The queue keeps what waits when it learns the marks
A queue of the former version SHALL be migrated with everything that waits in it kept; a queue opened for another server or token SHALL lose the marks too (RG-06, RG-90, RG-102).

#### Scenario: A queue of the former version keeps its writes
- **GIVEN** a queue of version 5 with a pin, a finish, a follow and a note to send
- **WHEN** the app opens it, an event is dismissed and the server answers
- **THEN** the server received the pin, the finish, the mark, the follow and the note

#### Scenario: Another token empties the marks
- **GIVEN** a queue that holds a mark
- **WHEN** it is opened with another token
- **THEN** it holds none

### Requirement: The queue keeps what waits when it learns the note
A queue of the former version SHALL be migrated with everything that waits in it kept: the writes of the items with their order, the captures with their images, the finishes, the marks, the gestures on the follows and the changes of the shopping list (RG-06, RG-102).

#### Scenario: A full queue of the former version loses nothing
- **GIVEN** a queue of the former version with a pending and an accepted write of each kind, a link, a note and an image to send, a refused capture, a finish, a mark, a gesture on a follow and a change of the list
- **WHEN** the app is opened with the update, and a note is written
- **THEN** every row is there with the same content and in the same order, the image has its file, the note comes after them, and the replay sends them

#### Scenario: A queue of the first version is brought up to date
- **GIVEN** a queue of each former version with a pending pin
- **WHEN** the app is opened with the update
- **THEN** the pin is still sent

### Requirement: An analysis waits for the changes of its item
Before « Réanalyser cette nuit », « Relancer », « Réanalyser maintenant » or « Analyser maintenant » is sent, the pending changes of the item other than its reading SHALL have been accepted by the server. When they are not within 10 seconds, nothing SHALL be sent, and the app SHALL say « Tes modifications ne sont pas encore arrivées au serveur. Réessaie dans un instant. »; when the server refuses one after the gesture, nothing SHALL be sent, and the app SHALL say the refusal once. A change made while captures are sent SHALL leave before the next one, or at the end of the sync that runs (RG-33, RG-63, RG-102, RG-155).

#### Scenario: An analysis leaves after the note
- **GIVEN** an analysed link whose note was just changed, and a server whose answer to this change is held
- **WHEN** « Réanalyser maintenant » is confirmed, then the answer is released
- **THEN** the server received the note first, then one `analyze`

#### Scenario: An analysis does not leave without the note
- **GIVEN** an analysed link whose note was changed, and a server that does not answer this change
- **WHEN** « Réanalyser cette nuit » is chosen and 10 seconds pass
- **THEN** the server received no `retry`, the message is shown, and the note is still pending

#### Scenario: An analysis does not leave after a refused note
- **GIVEN** an analysed link whose note was changed, and a server that refuses this change
- **WHEN** « Réanalyser maintenant » is confirmed
- **THEN** the server received no `analyze`, and the user is told

#### Scenario: A change refused during the confirmation stops the analysis
- **GIVEN** an analysed link with a pending change, and a server that refuses it while « Réanalyser maintenant ? » is shown
- **WHEN** the user confirms
- **THEN** the server received no `analyze`

#### Scenario: A change made while images leave goes before the next one
- **GIVEN** two images captured, the first being sent
- **WHEN** the user pins another item
- **THEN** the server receives the first image, the pin, then the second image

#### Scenario: A reading position does not hold back an analysis
- **GIVEN** an analysed link whose only pending write is a position, that the server does not answer
- **WHEN** « Réanalyser cette nuit » is chosen
- **THEN** the server received `retry`

### Requirement: The title is queued and shown at once
A title of the user, and Hippo's put back, SHALL be written to the queue as a field of its own, shown at once by the copy, its lists and its search, and sent by the replay as `PATCH` with `title` alone, with or without network. The copy SHALL show what the server will answer: the title, the one Hippo gave, and whether it was changed; the title Hippo draws from a note changed without network (RG-26) comes with the sync. A kept article with a title of its user SHALL NOT be undone as if it held nothing (RG-102, RG-125, RG-163, ADR-0018).

#### Scenario: A title written without network
- **GIVEN** a copy holding an item, and a server that does not answer
- **WHEN** the user changes its title
- **THEN** the lists and the search of the copy show the new one at once, and the queue holds one pending write with `title`

#### Scenario: The title of Hippo put back without network
- **GIVEN** an item whose title the user changed, and a server that does not answer
- **WHEN** the user puts Hippo's back
- **THEN** the copy shows Hippo's title, not changed by the user, and the pending write is `{"title": null}`

#### Scenario: An older server says nothing of its title
- **GIVEN** a copy whose items were answered by a server without `given_title`
- **WHEN** a fiche is opened
- **THEN** its title is shown as Hippo's

### Requirement: The queue keeps what waits when it learns the title
A queue written by a former version of the app SHALL take titles once opened by this one, every write that waited being kept, in its order (RG-102).

#### Scenario: Writes that waited before the title are still there
- **GIVEN** a queue of the former version holding a pin, a note and a position to send
- **WHEN** this version opens it, and a title is written
- **THEN** the queue holds the three writes in their order, then the title

### Requirement: A passage is queued and shown at once
A passage written or removed SHALL be queued, shown at once by the copy and sent alone, with or without network. Two passages of one item SHALL be two writes; a new write of the same passage SHALL replace the one that waits (RG-102, RG-164).

#### Scenario: Two passages are two writes
- **GIVEN** no network
- **WHEN** a passage is changed twice, and another annotated
- **THEN** both are shown at once, and when the server answers it receives two requests, the first passage with its last text

#### Scenario: A passage put back before it left
- **GIVEN** a passage changed without network
- **WHEN** it is put back, then the server answers
- **THEN** the text of Hippo was shown at once, and the server holds no record

#### Scenario: Two iPhones overwrite nothing
- **GIVEN** two iPhones without network, each changing another passage of the same item
- **WHEN** both have sent their writes, then synced
- **THEN** both show the two changes

#### Scenario: A server that does not know the passages says so once
- **GIVEN** a server that answers `400` to `passage`
- **WHEN** the write is sent
- **THEN** it leaves the queue, the text of Hippo is shown, and the app says once that a change was refused

#### Scenario: An analysis waits for the passages
- **GIVEN** a passage that waits in the queue
- **WHEN** « Réanalyser maintenant » is confirmed
- **THEN** the server receives the passage, then the analysis

### Requirement: The queue keeps what waits when it learns the passages
A queue written by a former version of the app SHALL take passages once opened by this one, every write that waited being kept, in its order (RG-102).

#### Scenario: Writes that waited before the passages are still there
- **GIVEN** a queue of the former version holding a pin, a title and a position to send
- **WHEN** this version opens it, and two passages are written
- **THEN** the queue holds the three writes in their order, then the two passages
