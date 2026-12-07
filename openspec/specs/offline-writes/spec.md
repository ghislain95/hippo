# offline-writes Specification

## Purpose
The iPhone app's local queue of writes (RG-102, ADR-0018): which writes of an item are queued, how they show at once, when and in which order they are replayed to the server, what an answer does to them, where the queue lives and what it never logs. The capture's own queue comes with E5-05.

Terms used below: **the queue** is the app's local queue of writes; **the copy** is its local copy (`offline-cache`); a write is **pending** until the server answered it, **accepted** once it answered `2xx`; **the server** answers the writes as `item-editing` and `reading-progress` specify, scripted at the generated API client, and the syncs as `offline-sync` specifies; **without network**, every request fails before reaching the server, which records none. Every scenario runs in jest on a real SQLite queue and copy in a temporary folder; nothing mocks SQLite.

## Requirements

### Requirement: The item writes of RG-102 are queued and shown at once
The pin, the annotations, a reading position, a forced read status, the content type, the category and the tags of an item SHALL be written to the queue, shown at once by the copy, and sent to the server by the replay, with or without network (RG-102, ADR-0018).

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
Each pending write of the pin, the annotations, the type, the category or the tags SHALL be sent as its own `PATCH /api/items/{id}` carrying that field only; a new write of the same field of the same item SHALL replace the pending one (RG-60, RG-102, ADR-0018).

#### Scenario: Two fields are sent as two requests
- **GIVEN** an item pinned and annotated without network
- **WHEN** the server answers again and a sync succeeds
- **THEN** the server received `{"is_pinned":true}` then `{"annotations":"…"}`, in two requests

#### Scenario: For one field the last write wins
- **GIVEN** an item pinned, unpinned, then pinned again without network
- **WHEN** the server answers again and a sync succeeds
- **THEN** the server received one request, `{"is_pinned":true}`

### Requirement: The writes are replayed in the order they were made
The replay SHALL send the pending writes of an item in the order they were made, a replaced write taking the place of its last change; writes of different items keep no order between them (RG-102).

#### Scenario: Writes are replayed in their order
- **GIVEN** an item whose category, then pin, then category again were written without network
- **WHEN** the server answers again and a sync succeeds
- **THEN** the server received `{"is_pinned":…}` then `{"category_id":<the second category>}`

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
