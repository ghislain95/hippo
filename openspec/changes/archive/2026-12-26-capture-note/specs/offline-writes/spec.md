# offline-writes Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
