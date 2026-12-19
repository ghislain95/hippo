# Spec Delta

## ADDED Requirements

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
