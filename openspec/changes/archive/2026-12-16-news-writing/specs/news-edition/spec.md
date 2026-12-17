# Delta for news-edition

## RENAMED Requirements

- FROM: `### Requirement: An edition stays apart from the items and from the AI`
- TO: `### Requirement: An edition stays apart from the items`

## MODIFIED Requirements

### Requirement: One edition is made each morning after the 5:00 reading
For each user, the service SHALL make the edition of the day once the 5:00 reading is done, or by the first try from 6:00 on when the AI is silent before (`news-writing`). When it was stopped or asleep at 5:00, it SHALL make it after its first reading, until noon. From noon on, it SHALL make none that day. A day SHALL have one edition at most, whatever restarts the service (RG-114).

#### Scenario: The edition is made after the 5:00 reading
- **GIVEN** two sources of general news of two media, which announce the same event for the first time just before 05:00
- **WHEN** the clock reaches 05:00 in Paris
- **THEN** the edition of that day exists and holds both articles, and none existed before 05:00

#### Scenario: A restart the same morning makes no second edition
- **GIVEN** an edition made at 05:00, and a new event announced since
- **WHEN** the service restarts at 08:00 and reads its sources
- **THEN** the day has one edition, unchanged

#### Scenario: A service that wakes up in the morning makes the edition then
- **GIVEN** a service stopped since the evening before
- **WHEN** it starts at 08:20
- **THEN** it reads its sources, then makes the edition of the day with what they announced

#### Scenario: A service that wakes up after noon makes no edition that day
- **GIVEN** a service stopped since the evening before, and two media that announce the same event at 10:00
- **WHEN** it starts at 12:30 and runs until 05:00 the next day
- **THEN** the day has no edition, and the edition of the next day holds that event

#### Scenario: A change of clock gives one edition that day
- **WHEN** the service runs through the mornings of 28 March 2027 and 31 October 2027
- **THEN** each of the two days has one edition, made at 05:00 in Paris

### Requirement: The general news hold the events told by several media
Without the AI, the general news of an edition SHALL hold the groups of at least 2 media, 10 at most, without any minimum: those of the most media first, then those whose latest article is the most recent. With the AI, `news-writing` says what enters and in which order (RG-115, RG-116).

#### Scenario: An event told by one media is left out
- **GIVEN** an event told by two media and one told by a single media
- **WHEN** the edition is made
- **THEN** the general news hold the first one only

#### Scenario: The ten events told by the most media are kept in order
- **GIVEN** twelve events, one of 4 media, one of 3 and ten of 2 published at different times
- **WHEN** the edition is made
- **THEN** the general news hold 10 events: the one of 4 media, the one of 3, then the 8 most recent of the others, the latest first

### Requirement: The tech watch holds the latest announcements
Without the AI, the tech watch of an edition SHALL hold 10 groups at most, in the same order as the general news; an article alone SHALL be a group. With the AI, `news-writing` says what enters (RG-116, RG-118).

#### Scenario: Announcements of one source fill the tech watch after the shared ones
- **GIVEN** twelve tech articles of one media each, and an older event told by two media
- **WHEN** the edition is made
- **THEN** the tech watch holds 10 groups: the event of two media, then the 9 latest articles

### Requirement: An edition keeps its own copy of titles and links
Of each article, the edition SHALL keep the title, the link, the name of its source, its media and its publication date as they were when the edition was made. It SHALL hold no summary. An event SHALL hold a written text only when the AI gave one, and its title, sentences and sources SHALL not change afterwards either (RG-114, RG-116, RG-119).

#### Scenario: A group lists its articles
- **GIVEN** an event told by two media, one of which gave a summary
- **WHEN** the edition is made
- **THEN** its group lists both articles, the first published first, with their titles, links, sources, media and publication dates, and nothing of the summary

#### Scenario: An edition does not change with its articles
- **GIVEN** an edition that holds two articles
- **WHEN** a source changes the title of one, and the other is deleted from the watch
- **THEN** the edition still holds both, with the titles and links of that morning

#### Scenario: An edition made without the AI holds no written text
- **GIVEN** a morning when the AI is not asked
- **WHEN** the edition is made
- **THEN** no event has a title of its own, a sentence, an importance nor a topic

### Requirement: An edition is deleted after 30 days
An edition made more than 30 days ago SHALL be deleted with all it holds, its written text included, at the next start of the service or just before the next nightly backup, whether the reading is turned on or not. A backup made before SHALL keep it until that backup is erased (RG-114, RG-98).

#### Scenario: An old edition is deleted before the nightly backup
- **GIVEN** an edition made 31 days ago and one made 29 days ago
- **WHEN** the nightly backup runs
- **THEN** the first is gone, groups, articles, sentences and their sources included, from the database and from that backup, and the second is in both

#### Scenario: Old editions are deleted while the reading is turned off
- **GIVEN** an edition made 31 days ago and a service whose reading is turned off
- **WHEN** the service starts
- **THEN** that edition is gone

#### Scenario: The cost of a deleted edition still counts
- **GIVEN** an edition made on 1 January at 05:00, and the recorded cost of its calls
- **WHEN** a start of the service deletes it on 31 January at 06:00
- **THEN** the cost of January does not change

### Requirement: An edition stays apart from the items
An edition SHALL be absent from the library, the search, the synchronisation and the export. The nightly analysis SHALL send nothing of it (RG-113).

#### Scenario: The API answers nothing of an edition
- **GIVEN** a user with one item and one edition whose titles and sentences hold a word found nowhere else
- **WHEN** the user lists the items, searches that word, synchronises and exports
- **THEN** only the item is answered, and the word is in no answer nor in the archive

#### Scenario: The nightly analysis sends nothing of an edition
- **GIVEN** a user with one item waiting for its analysis and one edition
- **WHEN** the nightly analysis runs
- **THEN** the batch holds the item alone, and nothing of the edition

### Requirement: The logs of the edition hold no content
Each edition SHALL write one log line with its day, whether its sources could be read, the number of articles considered, of groups in each section and of articles kept, the number of events told by the AI, and its duration. No line SHALL hold a title, a sentence, an address nor the name of a media (RG-114).

#### Scenario: The log line counts and holds no content
- **GIVEN** an event of two media in general news and three tech articles
- **WHEN** the edition is made
- **THEN** one line gives 5 articles considered, 1 and 3 groups, 5 articles kept and no event told by the AI, and no line of the logs holds a title, an address nor a host
