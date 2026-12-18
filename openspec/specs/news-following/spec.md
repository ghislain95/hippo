# news-following Specification

## Purpose
How the user follows an event of the morning edition from one morning to the next (RG-128, RG-129, ADR-0048): a follow, its thread copied beyond the 30 days of the editions, how the sorting recognises its next step, the disagreements of the media, the quiet mornings and the stop at 14, the purge 30 days after the stop, and what of it goes to the AI.

## Requirements

### Requirement: An event of an edition is followed by its place
`POST /api/follows` with `{id, date, made_at, section, position}` SHALL make a followed event of the event at `position`, from 1, of the array `general` or `tech` of the user's edition of `date` made at `made_at`, whose identifier is `id`, a ULID chosen by the app. It SHALL answer `201` with its head: its `id`, the title to show of the event, `started_on` and `last_step_on` the day of that edition, `steps` 1, `quiet_mornings` 0, `stopped_at` and `stopped_by` null, and `origin` with the four values sent. Its thread SHALL hold one step, a copy of the event as the edition answers it: the day, the title to show, the sentences with their kind and their sources, and the articles with their media, title, link and `link_only`. An edition of any of the seven previous mornings SHALL be accepted, the thread starting on its day (RG-114, RG-128).

#### Scenario: An event of the day is followed
- **GIVEN** the edition of 17 December 2026 with a second general event « Port de Lorme : un accord met fin au blocage », of three articles and two sentences
- **WHEN** the user follows it by its place, with a new identifier
- **THEN** the answer is `201` with that identifier, that title, `started_on` and `last_step_on` 17 December, `steps` 1 and no stop, and its thread holds one step dated 17 December with the two sentences, their sources and the three articles

#### Scenario: An event of a previous morning is followed
- **GIVEN** the editions of 14 and 17 December 2026
- **WHEN** the user follows the first tech event of the one of 14 December on 17 December
- **THEN** the answer is `201`, its thread holds one step dated 14 December, and the edition of 17 December is unchanged

#### Scenario: An event without text is followed by its titles
- **GIVEN** an edition made without the AI, with an event of two articles
- **WHEN** the user follows it
- **THEN** the answer is `201` with the title of its first article, and its step holds no sentence and both articles

### Requirement: Following is applied once
A creation whose `id` the user already has SHALL answer `200` with that follow, unchanged, whatever it says. A creation of an event that is the origin of another follow of the user SHALL answer `200` with that follow, taken up again when it was stopped. Neither SHALL make a second follow (RG-102, RG-128).

#### Scenario: A creation sent twice makes one follow
- **GIVEN** a follow made by a creation
- **WHEN** the same creation is sent again, then a creation with the same identifier and another event
- **THEN** both answers are `200` with the first follow, and the user has one follow

#### Scenario: A creation sent again after a stop does not undo it
- **GIVEN** a follow made, then stopped by the user
- **WHEN** its creation is sent again
- **THEN** the answer is `200` with the follow still stopped

#### Scenario: The same event followed from two iPhones is one follow
- **GIVEN** an event followed with a first identifier, then stopped
- **WHEN** the user follows the same event with a second identifier
- **THEN** the answer is `200` with the first identifier, the follow is active, and the user has one follow

### Requirement: An event that no medium lets the AI read cannot be followed
A creation of an event whose articles are all `link_only` SHALL answer `409` with the type `urn:hippo:problem:ai-refused`, and make nothing (RG-112, RG-121, RG-128).

#### Scenario: An event of media that refuse the AI is refused
- **GIVEN** an event of two articles, both `link_only`
- **WHEN** the user follows it
- **THEN** the answer is `409` with the type `urn:hippo:problem:ai-refused`, and the user has no follow

#### Scenario: One medium that accepts the AI is enough
- **GIVEN** an event of two articles, only the first `link_only`
- **WHEN** the user follows it
- **THEN** the answer is `201`

### Requirement: Ten events are followed at most
A creation or a taking up again that would make more than 10 active follows SHALL answer `409` with the type `urn:hippo:problem:news-limit`, and change nothing. Stopped follows SHALL not count (RG-128).

#### Scenario: An eleventh follow is refused
- **GIVEN** a user with 10 active follows and 3 stopped
- **WHEN** the user follows another event, then takes up again a stopped one
- **THEN** both answers are `409` with the type `urn:hippo:problem:news-limit`, and the user still has 10 active follows and 3 stopped

#### Scenario: A follow stopped makes room
- **GIVEN** a user with 10 active follows
- **WHEN** the user stops one, then follows another event
- **THEN** the second answer is `201`

### Requirement: An event that is not there is not found
A creation SHALL answer `404` with the type `about:blank` for a day without edition of the user, an edition of another user, a `made_at` that is not the one of the edition, or a position beyond its section; and `400` with the type `about:blank` for a body that breaks the contract: an identifier that is no ULID, an unknown section, a position below 1, a member unknown or missing (RG-90, RG-128).

#### Scenario: An edition made again does not take a gesture of the former one
- **GIVEN** an edition of the day made at 05:00, and a creation that names it made at 05:10
- **WHEN** the creation is sent
- **THEN** the answer is `404`, and the user has no follow

#### Scenario: An event beyond its section is not found
- **GIVEN** an edition with 3 general events and 2 next steps
- **WHEN** the user follows the fourth general event, then the edition of a day without edition
- **THEN** both answers are `404`

#### Scenario: A body that breaks the contract is refused
- **WHEN** the user sends creations with the identifier `abc`, the section `followed`, the position 0, and a member `title`
- **THEN** the four answers are `400` with the type `about:blank`, and the user has no follow

### Requirement: A follow is stopped and taken up again
`PATCH /api/follows/{follow_id}` with `{stopped: true}` SHALL stop an active follow, by the user, at the server's time; with `{stopped: false}`, it SHALL take up again a stopped one, its quiet mornings back to 0. Both SHALL answer `200` with its head; the same state again SHALL change nothing. A follow unknown, deleted or another user's SHALL answer `404` (RG-102, RG-128).

#### Scenario: A follow is stopped by the user
- **GIVEN** an active follow with 5 quiet mornings
- **WHEN** the user stops it at 07:12
- **THEN** the answer is `200` with `stopped_at` 07:12 and `stopped_by` `user`, and the list gives it stopped

#### Scenario: A follow taken up again starts its quiet mornings again
- **GIVEN** a follow stopped by itself after 14 quiet mornings
- **WHEN** the user takes it up again
- **THEN** the answer is `200` with `stopped_at` and `stopped_by` null and `quiet_mornings` 0, and its thread is unchanged

#### Scenario: A stop sent twice keeps its first date
- **GIVEN** a follow stopped at 07:12
- **WHEN** the same stop is sent again at 09:00
- **THEN** the answer is `200` with `stopped_at` 07:12

### Requirement: The follows and their threads are read
`GET /api/follows` SHALL answer the heads of every follow of the user, active and stopped, without their threads, and an empty list when there is none. `GET /api/follows/{follow_id}` SHALL answer the head and the thread, its steps the latest first. Both SHALL carry `Cache-Control: no-store`; a follow unknown or another user's SHALL answer `404` (RG-90, RG-128).

#### Scenario: The list holds the heads only
- **GIVEN** a user with two active follows, one of three steps, and one stopped
- **WHEN** the user lists the follows
- **THEN** the answer is `200` with the three heads, `steps` 3 for the first, no sentence nor article, and `Cache-Control: no-store`

#### Scenario: A thread is read the latest first
- **GIVEN** a follow with steps of 15, 16 and 17 December 2026
- **WHEN** the user reads it
- **THEN** the answer is `200` with the steps of 17, 16 and 15 December in this order, each with its title, sentences and articles

#### Scenario: A user without follows gets an empty list
- **WHEN** a user who never followed anything lists the follows
- **THEN** the answer is `200` with an empty list

### Requirement: A next step is added to its thread with the edition
When an edition holds the next step of a follow (`news-writing`), the same save SHALL add its copy to the thread, dated with the edition, make its title the one of the follow, set `last_step_on` and `steps`, and bring its quiet mornings back to 0. A follow has one step per morning at most (RG-128, RG-129).

#### Scenario: A next step lengthens the thread
- **GIVEN** a follow started on 16 December 2026 with 4 quiet mornings, and the edition of 17 December that holds its next step
- **WHEN** the edition is made
- **THEN** its thread holds the steps of 17 and 16 December, its title is the one of the step of 17 December, `last_step_on` is 17 December and `quiet_mornings` 0

#### Scenario: A follow stopped while the edition is made keeps its step
- **GIVEN** a follow active when the edition starts, stopped by the user before it is saved, and continued by an event of that edition
- **WHEN** the edition is saved
- **THEN** its thread holds the step of that morning, and it is still stopped, by the user

### Requirement: A follow stops by itself after fourteen quiet mornings
A follow active when an edition starts SHALL gain a quiet morning when that edition is saved without its next step, and the AI could look for the next step of every follow active when it started: each was sent to a sorting, and every sorting asked answered. At its fourteenth, it SHALL be stopped, `stopped_by` `quiet`, at the time the edition was made. A morning without the AI, a sorting that did not answer, a follow with nothing to send, a morning without any article to sort, a try postponed, an edition that could not be saved and a day without edition SHALL not count, for any follow; a follow made after the edition started SHALL count from the next one (RG-114, RG-116, RG-128).

#### Scenario: Fourteen quiet mornings stop a follow
- **GIVEN** a follow with 13 quiet mornings
- **WHEN** an edition is made with the AI, without its next step
- **THEN** it is stopped at the time the edition was made, with `stopped_by` `quiet` and 14 quiet mornings

#### Scenario: A morning without the AI does not count
- **GIVEN** a follow with 13 quiet mornings, and an AI that refuses every request until noon
- **WHEN** the edition of the day is made
- **THEN** it still has 13 quiet mornings and is active

#### Scenario: A sorting that failed does not count
- **GIVEN** a follow with 3 quiet mornings, a valid sorting of the general news, and two unusable answers to the sorting of the tech watch
- **WHEN** the edition is made
- **THEN** it still has 3 quiet mornings

#### Scenario: A follow with nothing to send leaves the morning uncounted
- **GIVEN** two follows with 3 quiet mornings, the second one of a step without text whose articles are all link-only or refused that morning
- **WHEN** the edition is made with the AI, without any next step
- **THEN** the sorting is told the first follow alone, both still have 3 quiet mornings, and `followed_quiet` is null

#### Scenario: A morning without any article to sort does not count
- **GIVEN** a follow with 3 quiet mornings, and sources read without any article
- **WHEN** the edition is made
- **THEN** no sorting is asked, the follow still has 3 quiet mornings, and `followed_quiet` is null

#### Scenario: A day without edition does not count
- **GIVEN** a follow with 3 quiet mornings, and a service stopped from 11:00 on 17 December to 13:00 on 18 December
- **WHEN** the edition of 19 December is made with the AI, without its next step
- **THEN** it has 4 quiet mornings

#### Scenario: A follow made during the edition counts from the next one
- **GIVEN** an edition whose sorting has started, and a follow made before it is saved
- **WHEN** the edition is saved
- **THEN** the follow has 0 quiet mornings, and no request of that edition held it

#### Scenario: An edition saved again counts once
- **GIVEN** a follow with 3 quiet mornings, and a database that refuses the first save of the edition
- **WHEN** the edition is made again and saved
- **THEN** the follow has 4 quiet mornings

### Requirement: A stopped follow is deleted thirty days later, after its editions
A follow stopped more than 30 days ago SHALL be deleted with its thread, at the next start of the service or just before the next nightly backup, right after the old editions; a follow that an edition still kept links SHALL wait for it. A backup made before SHALL keep it until that backup is erased (RG-98, RG-124, RG-128).

#### Scenario: A follow stopped 31 days ago is deleted
- **GIVEN** a follow stopped 31 days ago and one stopped 29 days ago
- **WHEN** the nightly backup runs
- **THEN** the first is gone with its thread, from the database and from that backup, and the second is in both

#### Scenario: The thread outlives its editions
- **GIVEN** an active follow whose first step comes from an edition made 31 days ago
- **WHEN** the service starts, then the user reads the follow
- **THEN** that edition is gone, and the thread still holds its step, with its sentences and its links

#### Scenario: A follow waits for the editions that hold its steps
- **GIVEN** a follow stopped 31 days ago, linked by an edition made 30 days ago by a clock that was wrong
- **WHEN** the old editions and follows are deleted
- **THEN** the follow and the edition are both still there, and the purge did not fail

### Requirement: A follow is never among the items
A follow and its thread SHALL be absent from the items, the search, the synchronisation of the items (`GET /api/sync`), the export and the nightly analysis (RG-91, RG-113, RG-128).

#### Scenario: The routes of the items answer nothing of a follow
- **GIVEN** a user with one item and one follow whose thread holds a word found nowhere else
- **WHEN** the user lists the items, searches that word, synchronises and exports, and the nightly analysis runs
- **THEN** only the item is answered and sent, and the word is in no answer, in no batch nor in the archive

### Requirement: The follows of another user are out of reach
Every route of the follows SHALL answer and change those of the authenticated user only; the same identifier chosen by two users SHALL be two follows (RG-90).

#### Scenario: Another user's follow is not found
- **GIVEN** a follow of the second user
- **WHEN** the first user lists the follows, reads it, stops it and follows the second user's event by its place
- **THEN** the list is empty, the three other answers are `404`, and the second user's follow is unchanged and still active

#### Scenario: The same identifier for two users is two follows
- **GIVEN** a follow of the second user with an identifier
- **WHEN** the first user follows an event of their own with the same identifier
- **THEN** the answer is `201`, and each user has one follow

### Requirement: The follows log no content
The routes of the follows and their purge SHALL log no title, sentence, media, link nor identifier of a follow (RG-128, ADR-0027).

#### Scenario: Following and reading log no content
- **GIVEN** an edition whose event holds a word found nowhere else in its title, a sentence, a media and a link
- **WHEN** the user follows it, lists and reads the follows, stops and takes it up again, and the purge runs
- **THEN** no log line holds the word nor the identifier of the follow
