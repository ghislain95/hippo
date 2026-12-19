# edition-reading Specification

## Purpose
What the API answers of the morning editions (RG-90, RG-113, RG-114, RG-122 to RG-124): the list of the last 7 days, one edition whole, and the mark that it was read; apart from the sync, and leaving nothing once an edition is deleted.

## Requirements

### Requirement: The editions of the last seven days are listed
`GET /api/editions` SHALL answer the editions of the user whose day is today or one of the six days before, in Paris, the latest first, each with its day, when it was made and when it was read, null until then. It SHALL hold nothing of what they tell, and an empty list when there is none (RG-124).

#### Scenario: The list holds seven days at most, the latest first
- **GIVEN** an edition for each day from 8 to 16 December 2026, the one of 15 December read, and now 16 December at 07:00 in Paris
- **WHEN** the user lists the editions
- **THEN** the answer is `200` with those of 16 to 10 December in this order, only the one of 15 December has a `read_at`, and no answer holds a title

#### Scenario: The seven days follow the date in Paris
- **GIVEN** an edition for each day from 9 to 16 December 2026
- **WHEN** the user lists the editions on 16 December at 22:59 UTC, then at 23:01 UTC
- **THEN** the oldest one answered is the one of 10 December, then the one of 11 December

#### Scenario: A day without edition is not filled
- **GIVEN** editions of 16 and 13 December only, and one of 2 December
- **WHEN** the user lists the editions on 16 December
- **THEN** the answer holds those of 16 and 13 December

#### Scenario: A user without edition gets an empty list
- **GIVEN** a user without any edition, on a service whose watch is turned off
- **WHEN** the user lists the editions
- **THEN** the answer is `200` with an empty list

### Requirement: An edition is read whole
`GET /api/editions/{date}` SHALL answer an edition still kept: its events in their order, the general news apart from the tech watch, each with the title to show, its importance, the name its topic had when the edition was made, its sentences with the articles each comes from, and all its articles with their media, title and link. An event without a title of its own SHALL be answered with the title of its first article. Whether its sources could not be read and its reading time SHALL be answered too, the time computed at the speed of RG-25 from the titles and the sentences, rounded up, null without any event (RG-114 to RG-119, RG-122).

#### Scenario: A written edition is answered whole
- **GIVEN** an edition with an `important` general event of two articles and two sentences, the second from the second article only, and a tech event tied to the topic of Java
- **WHEN** the user reads it
- **THEN** the answer is `200` with both events in their section, the importance of the first, « Java et JVM » for the second, the sentences in order with the positions of their articles, and each article with its media, title and link

#### Scenario: An event without a title of its own takes the one of its first article
- **GIVEN** an edition made without the AI, with an event of three articles
- **WHEN** the user reads it
- **THEN** the event has the title of the article published first, no importance, no topic and no sentence, and its three articles in order

#### Scenario: A topic the service no longer knows is not named
- **GIVEN** an edition made before the user could choose, whose second event is tied to a topic key that no version named
- **WHEN** the service is updated, and the user reads it
- **THEN** the event is answered with a null topic

#### Scenario: An edition keeps the name of a topic renamed or stopped
- **GIVEN** an edition with an event of « Java et JVM » and one of « Vélo à Lille »
- **WHEN** the user renames the first topic, stops following the second, then reads the edition
- **THEN** the events are answered with « Java et JVM » and « Vélo à Lille »

#### Scenario: The reading time follows the words shown
- **GIVEN** an edition whose titles and sentences hold 231 words, and one of a single title
- **WHEN** the user reads each
- **THEN** the reading times are 2 minutes and 1 minute

#### Scenario: An empty edition says why
- **GIVEN** an empty edition of a calm day, and an empty one whose sources could not be read
- **WHEN** the user reads each
- **THEN** both have empty sections and a null reading time, and only the second has `sources_failed` true

### Requirement: An unknown edition is not found
An edition that does not exist, or no longer does, SHALL answer `404`, and a day that is not a date SHALL answer `400`, both with type `about:blank`, for the reading of an edition, for its mark and for the mark of one of its events (RG-114).

#### Scenario: A day without edition answers 404
- **GIVEN** a user without an edition on 14 December 2026
- **WHEN** the user reads the edition of that day, marks it read, then marks one of its events
- **THEN** the three answers are `404` with type `about:blank`, and no edition exists for that day

#### Scenario: A day that is not a date answers 400
- **WHEN** the user reads, then marks, then marks an event of, the editions `hier` and `2026-02-30`
- **THEN** the six answers are `400` with type `about:blank`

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

### Requirement: Each article of an edition tells whether the AI is refused
Each article of an edition SHALL carry `link_only`: true when its source is link-only, when a link-only source announced the same page, or when its site refused the AI that morning (RG-112, RG-121, RG-122).

#### Scenario: The articles the AI could not read are marked
- **GIVEN** an edition written that morning with an article of a link-only source, one whose site refused the AI, and one the AI read
- **WHEN** the user reads the edition
- **THEN** the first two have `link_only` true and the third false

#### Scenario: The editions already kept are marked by their sources
- **GIVEN** an edition made before the update, with an article that a link-only source of the user announced, one of an ordinary source, and one that only another user's link-only source announced
- **WHEN** the service is updated and the user reads the edition
- **THEN** only the first has `link_only` true, and the day, the date it was made and the rest of the edition are unchanged

### Requirement: The next steps of the followed events are answered apart
`GET /api/editions/{date}` SHALL answer the next steps of that morning in `followed`, apart from `general` and `tech`, those of the general news first, each in its order, with the same fields as any event. Each event SHALL carry `follow`: null, or on a next step the identifier of its follow, the day of its first step and the day and title shown of the step before it in the thread, null when there is none. `general` and `tech` SHALL hold no next step, and the reading time SHALL count them (RG-122, RG-128, RG-129).

#### Scenario: A next step is answered apart, with what came before
- **GIVEN** a follow started on 15 December 2026 whose last step, of 16 December, is « À Lorme, les dockers bloquent neuf terminaux », and the edition of 17 December with two general events and its next step
- **WHEN** the user reads the edition of 17 December
- **THEN** `general` holds the two events with a null `follow`, and `followed` holds the next step with the identifier of the follow, `since` 15 December and `previous` 16 December and « À Lorme, les dockers bloquent neuf terminaux »

#### Scenario: A next step stays what it was
- **GIVEN** the edition of 17 December with the next step of a follow
- **WHEN** the edition of 18 December adds another step to that follow, and the user reads the edition of 17 December
- **THEN** its next step still has `previous` 16 December

#### Scenario: An edition without follows has no next step
- **GIVEN** an edition made before the update, and one of a user who follows nothing
- **WHEN** the user reads each
- **THEN** both have an empty `followed`, and every event a null `follow`

### Requirement: A sentence tells whether it is a disagreement
Each sentence of an edition SHALL carry `kind`: `fact`, or `disagreement` for what the media do not say alike in a next step. The sentences of the editions made before SHALL be facts (RG-119, RG-129).

#### Scenario: A disagreement is answered as such
- **GIVEN** a next step with two facts and one disagreement
- **WHEN** the user reads the edition
- **THEN** its sentences have the kinds `fact`, `fact` and `disagreement`, in this order

### Requirement: An edition tells how many followed events had nothing new
`GET /api/editions/{date}` SHALL answer `followed_quiet`: the number of follows active when the edition was made that had no next step that morning; 0 when none was followed, and for an edition made before the update; null when the AI could not look for all of them: without the AI, a sorting that did not answer, a follow with nothing to send, or no article to sort (RG-116, RG-129).

#### Scenario: A morning with the AI counts the quiet follows
- **GIVEN** three follows, one continued that morning
- **WHEN** the edition is made with the AI, and the user reads it
- **THEN** `followed_quiet` is 2

#### Scenario: A morning without the AI says it could not look
- **GIVEN** three follows, and an edition made without the AI
- **WHEN** the user reads it
- **THEN** `followed_quiet` is null, and `followed` is empty

#### Scenario: An edition of a user without follows has nothing quiet
- **GIVEN** a user without follows, and an edition made without the AI
- **WHEN** the user reads it
- **THEN** `followed_quiet` is 0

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

### Requirement: The events of the editions finished before are read
After the update, every event of an edition already marked read SHALL be read, and none dismissed; the events of an edition not read SHALL be unread (RG-123).

#### Scenario: The update reads the events of a finished edition
- **GIVEN** an edition of 17 December read at 07:12, and one of 18 December not read, both made before the update
- **WHEN** the service is updated and the user lists the editions
- **THEN** every event of 17 December is `read` true, every event of 18 December `read` false, none `dismissed`, and the `read_at` of 17 December is still 07:12

### Requirement: An edition answers its events close to a dismissal apart
`GET /api/editions/{date}` SHALL answer `general_close` and `tech_close`: the events of each section kept as close to a dismissal, in their order, each with its articles (media, title, link, whether its site refuses the AI) and `dismissed`, the `date`, `made_at`, `story_id` and `title` of the event it resembles, read from its edition, or null when that event is deleted (RG-124). They SHALL have no title of their own, no sentence, no state, and be in neither `story_states` nor the reading time; empty for an edition without any (RG-122, RG-140).

#### Scenario: A close event is answered apart
- **GIVEN** an edition of 17 December 2026 with two general events and one close event of the general news, which resembles the event 41 of 16 December
- **WHEN** the user reads it
- **THEN** the answer is `200`, `general` holds two events, `general_close` one with its articles and `dismissed` naming 16 December, the `made_at` of that edition, `story_id` 41 and its title, and `story_states` holds two events

#### Scenario: Close events take no reading time
- **GIVEN** two editions with the same events, the second with three close events
- **WHEN** the user reads each
- **THEN** both have the same reading time

#### Scenario: An edition without close events answers empty arrays
- **GIVEN** an edition made before the update
- **WHEN** the user reads it
- **THEN** `general_close` and `tech_close` are empty

#### Scenario: An edition without events still shows its close events
- **GIVEN** an edition of 17 December 2026 whose sections hold no event, and one close event of the general news
- **WHEN** the user reads it
- **THEN** the answer is `200`, `general` and `tech` are empty, `general_close` holds the close event with its articles and `dismissed`, and `story_states` is empty

#### Scenario: A dismissed event is put back from its close event
- **GIVEN** an edition of 17 December whose close event names the event 41 of 16 December, dismissed
- **WHEN** the user sends `{"dismissed":false}` with the `made_at` it names for the event 41 of 16 December
- **THEN** the answer is `200` with `dismissed` false, and the close event of 17 December is unchanged

### Requirement: The list proposes less room for a topic
`GET /api/editions` SHALL answer `less_proposals`: each followed topic not at Moins, whose proposal was not declined in the last 30 days, with 3 or more events of the tech watch tied to it in the editions of today and the six days before, in Paris, still dismissed and not followed; its `topic_id`, `name` and number of such events `dismissed`, the most dismissed first, then by name (RG-133, RG-141).

#### Scenario: Three dismissals of a topic propose less room
- **GIVEN** a topic « Java et JVM » at Normal, and three of its events dismissed in the editions of 15, 16 and 17 December 2026
- **WHEN** the user lists the editions on 17 December
- **THEN** `less_proposals` holds « Java et JVM » with its `topic_id` and `dismissed` 3

#### Scenario: Two dismissals propose nothing
- **GIVEN** a topic with three events dismissed, one of them put back since
- **WHEN** the user lists the editions
- **THEN** `less_proposals` is empty

#### Scenario: A topic at Moins is not proposed
- **GIVEN** a topic at Moins with four events dismissed this week
- **WHEN** the user lists the editions
- **THEN** `less_proposals` is empty

#### Scenario: A declined proposal comes back after thirty days
- **GIVEN** a topic with three dismissed events, whose proposal was declined on 1 December 2026
- **WHEN** the user lists the editions on 30 December, then on 31 December, three events of that topic being dismissed in each week
- **THEN** the first list does not propose it, and the second does

#### Scenario: Dismissals older than the seven days are not counted
- **GIVEN** a topic with two events dismissed on 17 December 2026 and one on 10 December
- **WHEN** the user lists the editions on 17 December
- **THEN** `less_proposals` is empty

#### Scenario: Followed events and general events are not counted
- **GIVEN** a topic with two dismissed events and a third one dismissed then followed, and three dismissed general events
- **WHEN** the user lists the editions
- **THEN** `less_proposals` is empty

#### Scenario: Another user's dismissals propose nothing
- **GIVEN** two users following the same topic of the catalogue, the first with three of its events dismissed
- **WHEN** the second lists the editions
- **THEN** `less_proposals` is empty
