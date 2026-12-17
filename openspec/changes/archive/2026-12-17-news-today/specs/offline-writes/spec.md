# offline-writes Delta

Further term used below: **finishing** an edition is pressing « J'ai terminé » (`edition-screen`).

## ADDED Requirements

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
