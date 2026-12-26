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
Before « Réanalyser cette nuit », « Relancer », « Réanalyser maintenant » or « Analyser maintenant » is sent, the pending changes of the item other than its reading SHALL have been accepted by the server. When they are not within 10 seconds, nothing SHALL be sent, and the app SHALL say « Tes modifications ne sont pas encore arrivées au serveur. Réessaie dans un instant. » (RG-33, RG-63, RG-102, RG-155).

#### Scenario: An analysis leaves after the note
- **GIVEN** an analysed link whose note was just changed, and a server whose answer to this change is held
- **WHEN** « Réanalyser maintenant » is confirmed, then the answer is released
- **THEN** the server received the note first, then one `analyze`

#### Scenario: An analysis does not leave without the note
- **GIVEN** an analysed link whose note was changed, and a server that does not answer this change
- **WHEN** « Réanalyser cette nuit » is chosen and 10 seconds pass
- **THEN** the server received no `retry`, the message is shown, and the note is still pending

#### Scenario: A reading position does not hold back an analysis
- **GIVEN** an analysed link whose only pending write is a position, that the server does not answer
- **WHEN** « Réanalyser cette nuit » is chosen
- **THEN** the server received `retry`

## MODIFIED Requirements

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
Each pending write of the pin, the annotations, the note, the type, the category or the tags SHALL be sent as its own `PATCH /api/items/{id}` carrying that field only, the category being the main one and the others, always sent together, and the note going with the one it was written from; a new write of the same field of the same item SHALL replace the pending one, a note keeping the one that the first pending write started from (RG-04, RG-50, RG-60, RG-102, ADR-0018).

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
- **THEN** « C » was shown at once, and the server received one request, `{"user_note":"C","user_note_base":"A"}`
