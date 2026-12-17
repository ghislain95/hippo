# edition-reading Delta

## MODIFIED Requirements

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
