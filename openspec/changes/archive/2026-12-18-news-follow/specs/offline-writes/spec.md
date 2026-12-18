## ADDED Requirements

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
