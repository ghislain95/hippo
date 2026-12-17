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
An edition that does not exist, or no longer does, SHALL answer `404`, and a day that is not a date SHALL answer `400`, both with type `about:blank`, for the reading of an edition and for its mark (RG-114).

#### Scenario: A day without edition answers 404
- **GIVEN** a user without an edition on 14 December 2026
- **WHEN** the user reads the edition of that day, then marks it read
- **THEN** both answers are `404` with type `about:blank`, and no edition exists for that day

#### Scenario: A day that is not a date answers 400
- **WHEN** the user reads, then marks, the editions `hier` and `2026-02-30`
- **THEN** the four answers are `400` with type `about:blank`

### Requirement: An edition is marked read once
`PUT /api/editions/{date}/read` SHALL record that the edition is read, at the server's time, and answer its day, when it was made and when it was read. Sent again, it SHALL answer the same and keep the first date. Any edition still kept SHALL be marked, even one no longer listed. Nothing else of the edition, nor the date of the review, SHALL change (RG-71, RG-123).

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

### Requirement: The editions of another user are out of reach
Every route of the editions SHALL answer and change those of the authenticated user only (RG-90).

#### Scenario: Two users have their own edition of the same day
- **GIVEN** two users with an edition of the same day, each holding a word of its own
- **WHEN** the first lists, reads and marks the edition of that day
- **THEN** no answer holds the word of the second, whose edition is still not read

#### Scenario: A day that only another user has answers 404
- **GIVEN** an edition that only the second user has
- **WHEN** the first reads it, then marks it
- **THEN** both answers are `404`, and it is still not read

### Requirement: Nothing is left of a deleted edition
Once an edition is deleted (`news-edition`), no route SHALL answer anything of it, whether it was read or not, nor that it existed. Only the cost of its calls SHALL stay (RG-114, RG-121, RG-124).

#### Scenario: A deleted edition leaves no trace
- **GIVEN** a read edition made 31 days ago
- **WHEN** the service starts, then the user reads that edition and marks it
- **THEN** both answers are `404`, and the database holds neither a title, a link, a topic nor a reading date of it

### Requirement: No cache and no log keeps an edition
The answers of the editions SHALL forbid any cache to store them. No log line SHALL hold a title, a sentence, a topic, a media nor an address of an edition (RG-124, ADR-0027).

#### Scenario: The answers forbid storing
- **WHEN** the user lists the editions and reads one
- **THEN** both answers carry `Cache-Control: no-store`

#### Scenario: Reading the editions logs no content
- **GIVEN** an edition whose titles, sentences, media and links hold a word found nowhere else
- **WHEN** the user lists, reads and marks it, then reads an unknown day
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
