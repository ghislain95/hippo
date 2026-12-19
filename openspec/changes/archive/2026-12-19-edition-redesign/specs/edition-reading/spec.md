# Spec Delta

## ADDED Requirements

### Requirement: Each event of an edition is named and tells its state
`GET /api/editions/{date}` SHALL answer an `id` for each event, `followed`, `general` and `tech` alike, which names it for as long as its edition is kept. `GET /api/editions`, `GET /api/editions/{date}` and `PUT /api/editions/{date}/read` SHALL answer `story_states`: every event of the edition, in the order of the edition, with its `id`, whether it is `read` and whether it is `dismissed`; none is read nor dismissed until the user says so (RG-122, RG-123, RG-133).

#### Scenario: A new edition has every event unread and shown
- **GIVEN** an edition made this morning with one next step, two general events and one tech event
- **WHEN** the user lists the editions, then reads that edition
- **THEN** both answers hold four `story_states`, the next step first, each with `read` and `dismissed` false, and the `id` of each is the one of the same event in the edition

#### Scenario: The list tells the state without what the events tell
- **GIVEN** an edition whose second general event is read and dismissed
- **WHEN** the user lists the editions
- **THEN** the head of that edition holds that event with `read` and `dismissed` true, and no title, sentence, medium nor link

### Requirement: An event is marked read, unread, dismissed or put back
`PATCH /api/editions/{date}/stories/{story_id}` SHALL take the `made_at` of the edition and `read`, `dismissed` or both, change only the fields sent, and answer `200` with the event's `id`, `read` and `dismissed`. The same body sent again SHALL answer the same. For one field, the last request received SHALL win. Nothing else of the edition, nor of its follows, SHALL change (RG-102, RG-123, RG-133).

#### Scenario: An event is marked read then unread
- **GIVEN** an edition whose first general event is unread
- **WHEN** the user sends `{"read":true}` for it, then `{"read":false}`
- **THEN** both answers are `200`, the first with `read` true, the second with `read` false, and the list gives it unread

#### Scenario: A field not sent is left as it is
- **GIVEN** an event read and dismissed
- **WHEN** the user sends `{"read":false}` for it
- **THEN** the answer is `200` with `read` false and `dismissed` true

#### Scenario: A mark sent twice is applied once
- **GIVEN** an event unread
- **WHEN** the user sends `{"dismissed":true}` twice
- **THEN** both answers are `200` with `read` and `dismissed` true

#### Scenario: An event is put back
- **GIVEN** an event dismissed
- **WHEN** the user sends `{"dismissed":false}`
- **THEN** the answer is `200` with `dismissed` false and `read` true

#### Scenario: The last mark received wins
- **GIVEN** an event dismissed by one iPhone
- **WHEN** the other iPhone sends `{"read":false}` for it, then the first sends `{"dismissed":false,"read":true}`
- **THEN** the event is `read` true and `dismissed` false

#### Scenario: A next step is marked like any event
- **GIVEN** an edition with a next step of a follow
- **WHEN** the user sends `{"dismissed":true}` for it
- **THEN** the answer is `200`, the follow is still active, and the next step is still in `followed`

### Requirement: Dismissing an event marks it read
A request with `dismissed` true SHALL also make the event read, whether `read` is sent or not; one with `dismissed` true and `read` false SHALL be refused `400` with type `about:blank`, and nothing changed (RG-133).

#### Scenario: A dismissed event is read
- **GIVEN** an unread event
- **WHEN** the user sends `{"dismissed":true}`
- **THEN** the answer has `read` true

#### Scenario: A dismissal cannot leave the event unread
- **GIVEN** an unread event
- **WHEN** the user sends `{"dismissed":true,"read":false}`
- **THEN** the answer is `400` with type `about:blank`, and the event is neither read nor dismissed

### Requirement: A mark that breaks the contract is refused
A mark without `made_at`, with neither `read` nor `dismissed`, with an undeclared member, a value that is not a boolean, or a `story_id` that is not a whole number from 1 SHALL be refused `400` with type `about:blank`, and nothing changed (RG-123, RG-133).

#### Scenario: A mark without a field is refused
- **WHEN** the user sends `{"made_at":"…"}`, `{"read":"yes"}` with its `made_at`, `{"read":true,"pinned":true}` with its `made_at`, then a mark for the event `abc`
- **THEN** the four answers are `400` with type `about:blank`, and no event changed

### Requirement: A mark names an event of the edition as it was made
A mark SHALL answer `404` with type `about:blank`, and change nothing, for a day without edition of the user, an edition deleted, a `made_at` that is not the one of the edition, or an event that is not one of that edition (RG-90, RG-114, RG-123).

#### Scenario: A mark for an edition made again is not applied
- **GIVEN** an edition of the day made again after a backup was put back, whose events have new identifiers
- **WHEN** the user sends a mark with the former `made_at`, then one with an event of the former edition and the new `made_at`
- **THEN** both answers are `404`, and no event of the new edition changed

#### Scenario: An event of another day is not found
- **GIVEN** the editions of 17 and 18 December 2026
- **WHEN** the user sends a mark on the day of 18 December for an event of 17 December
- **THEN** the answer is `404`, and that event did not change

### Requirement: A dismissal changes nothing of the next editions
The making of an edition SHALL not read which events were read or dismissed: the requests to the AI, the articles taken and the order of the next edition SHALL be the same whether or not an event was dismissed (RG-12, RG-114, RG-133).

#### Scenario: The next edition is made as if nothing were dismissed
- **GIVEN** two users with the same sources and the same articles, and an edition of 17 December whose first general event the first user dismissed and read
- **WHEN** the edition of 18 December is made for each
- **THEN** both sent the same requests to the AI, and both editions hold the same events in the same order

### Requirement: The events of the editions finished before are read
After the update, every event of an edition already marked read SHALL be read, and none dismissed; the events of an edition not read SHALL be unread (RG-123).

#### Scenario: The update reads the events of a finished edition
- **GIVEN** an edition of 17 December read at 07:12, and one of 18 December not read, both made before the update
- **WHEN** the service is updated and the user lists the editions
- **THEN** every event of 17 December is `read` true, every event of 18 December `read` false, none `dismissed`, and the `read_at` of 17 December is still 07:12

## MODIFIED Requirements

### Requirement: An edition is marked read once
`PUT /api/editions/{date}/read` SHALL record that the edition is read, at the server's time, and answer its day, when it was made, when it was read and the state of its events. The first time, it SHALL make every unread event of the edition read, in the same write. Sent again, it SHALL answer the same, keep the first date and change no event. Any edition still kept SHALL be marked, even one no longer listed. Nothing else of the edition, nor the date of the review, SHALL change (RG-71, RG-123).

#### Scenario: An edition marked read is read everywhere
- **GIVEN** the edition of the day, not read
- **WHEN** the user marks it read at 07:12
- **THEN** the answer is `200` with `read_at` 07:12, and the list and the edition both give that date

#### Scenario: A second mark changes nothing
- **GIVEN** an edition marked read at 07:12
- **WHEN** the user marks it again at 19:40
- **THEN** the answer is `200` with `read_at` 07:12

#### Scenario: An edition no longer listed can still be marked
- **GIVEN** an edition of 10 days ago
- **WHEN** the user marks it read
- **THEN** the answer is `200`, and the list does not hold it

#### Scenario: Marking an edition leaves the review as it was
- **GIVEN** a completed review, and an item analysed since
- **WHEN** the user marks the edition read
- **THEN** the review still holds the item, with the same last review date

#### Scenario: Finishing an edition reads its unread events
- **GIVEN** an edition of three events, the second read, the third dismissed
- **WHEN** the user marks it read
- **THEN** the answer gives the three events `read` true, and the third still `dismissed`

#### Scenario: An event made unread after the finish stays unread
- **GIVEN** an edition marked read, whose first event the user then marked unread
- **WHEN** the user marks the edition read again
- **THEN** the first event is still `read` false

### Requirement: An unknown edition is not found
An edition that does not exist, or no longer does, SHALL answer `404`, and a day that is not a date SHALL answer `400`, both with type `about:blank`, for the reading of an edition, for its mark and for the mark of one of its events (RG-114).

#### Scenario: A day without edition answers 404
- **GIVEN** a user without an edition on 14 December 2026
- **WHEN** the user reads the edition of that day, marks it read, then marks one of its events
- **THEN** the three answers are `404` with type `about:blank`, and no edition exists for that day

#### Scenario: A day that is not a date answers 400
- **WHEN** the user reads, then marks, then marks an event of, the editions `hier` and `2026-02-30`
- **THEN** the six answers are `400` with type `about:blank`

### Requirement: The editions of another user are out of reach
Every route of the editions SHALL answer and change those of the authenticated user only, the marks of their events included (RG-90).

#### Scenario: Two users have their own edition of the same day
- **GIVEN** two users with an edition of the same day, each holding a word of its own
- **WHEN** the first lists, reads and marks the edition of that day
- **THEN** no answer holds the word of the second, whose edition is still not read

#### Scenario: A day that only another user has answers 404
- **GIVEN** an edition that only the second user has
- **WHEN** the first reads it, then marks it
- **THEN** both answers are `404`, and it is still not read

#### Scenario: An event of another user cannot be marked
- **GIVEN** two users with an edition of the same day and the same `made_at`
- **WHEN** the first sends `{"dismissed":true}` for an event of the second
- **THEN** the answer is `404`, and that event is neither read nor dismissed

### Requirement: Nothing is left of a deleted edition
Once an edition is deleted (`news-edition`), no route SHALL answer anything of it, whether it or its events were read or dismissed, nor that it existed. Only the cost of its calls SHALL stay (RG-114, RG-121, RG-124).

#### Scenario: A deleted edition leaves no trace
- **GIVEN** a read edition made 31 days ago, with an event dismissed
- **WHEN** the service starts, then the user reads that edition, marks it and marks that event
- **THEN** the three answers are `404`, and the database holds neither a title, a link, a topic, a reading date nor a mark of it

### Requirement: No cache and no log keeps an edition
The answers of the editions and of the marks of their events SHALL forbid any cache to store them. No log line SHALL hold a title, a sentence, a topic, a media nor an address of an edition (RG-124, ADR-0027).

#### Scenario: The answers forbid storing
- **WHEN** the user lists the editions, reads one and marks one of its events
- **THEN** the three answers carry `Cache-Control: no-store`

#### Scenario: Reading the editions logs no content
- **GIVEN** an edition whose titles, sentences, media and links hold a word found nowhere else
- **WHEN** the user lists, reads and marks it, marks one of its events, then reads an unknown day
- **THEN** no log line holds the word
