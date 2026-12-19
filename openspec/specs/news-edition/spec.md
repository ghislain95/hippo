# news-edition Specification

## Purpose
Describes the morning edition (« édition ») made from the articles of the watch; what the AI does in it is in the capability `news-writing`: when it is made, from which articles, how the articles about one event are grouped, what enters and in which order, what is kept and for how long (RG-114 to RG-116). Its observable behaviour here is the state of the database and the log lines; the API answers it in `edition-reading`, and the app shows it in `edition-screen`.

Terms used below: a **source**, an **article** and a **reading** are those of the capability `news-collection`; a **media** is the publisher of one or more sources; a **group** is the articles of one section that tell the same event, one article at least; the **day** of an edition is its date in Paris. Every scenario runs on a real SQLite database with every migration applied; the sites are local test servers, the clock and the list of sources are set by the test, and every title is fictional.

## Requirements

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

### Requirement: The edition waits for the network, not for ever
When no site answered since 5:00, the service SHALL wait for a reading that gets an answer, until its first try one hour after the first one without answer and never past noon, then make the edition with the articles it has. When no source was read successfully since the previous edition, or for 48 hours, the edition SHALL say that its sources could not be read (RG-114).

#### Scenario: The edition waits for a network that comes back
- **GIVEN** a network down at 05:00 and back at 05:20
- **WHEN** the sources are read at the next try
- **THEN** the edition is made after that reading, and holds what it announced

#### Scenario: Without network, the edition is made from the articles of the night
- **GIVEN** an event of two media collected at 03:00, and a network down from 04:00 on
- **WHEN** the clock reaches 06:00
- **THEN** the edition is made, holds that event, and does not say that its sources could not be read

#### Scenario: An edition whose sources could not be read says so
- **GIVEN** a network down since the previous edition
- **WHEN** the clock reaches 06:00
- **THEN** the edition of the day exists, holds no group, and says that its sources could not be read

#### Scenario: A service that wakes up late without network still makes the edition before noon
- **GIVEN** a service stopped since the evening before, and no network
- **WHEN** it starts at 11:30
- **THEN** the edition of the day is made before 12:00

### Requirement: An edition covers the last 48 hours, without what was already given
An edition SHALL be made from the articles collected during the last 48 hours whose page is in no edition still kept, among its events or among its events close to a dismissal, whichever source announced it. An article published more than 48 hours before the edition SHALL stay out, whenever it was collected. A group SHALL enter only if it holds at least one article collected since the previous edition (RG-114, RG-140).

#### Scenario: An article is in one edition only
- **GIVEN** an event of two media collected before the edition of one day
- **WHEN** the edition of the next day is made, the sources still announcing it
- **THEN** the event is in the first edition and not in the second

#### Scenario: A page already given does not come back from another source
- **GIVEN** an edition that holds a page of the tech watch
- **WHEN** another source announces that page later, with another title, and the edition of the next day is made
- **THEN** the second edition does not hold it

#### Scenario: A page close to a dismissal does not come back
- **GIVEN** an edition that keeps an event of two articles as close to a dismissal
- **WHEN** that dismissal is put back, and the edition of the next day is made, the sources still announcing both pages
- **THEN** the second edition holds neither page, among its events nor among its close events

#### Scenario: An event announced on both sides of an edition enters the next one
- **GIVEN** an event one media announced before the edition of one day, which does not hold it, and a second media an hour after
- **WHEN** the edition of the next day is made
- **THEN** it holds the event with both articles

#### Scenario: An event without anything new does not come back
- **GIVEN** twelve tech announcements, two of which were left out of the edition of one day
- **WHEN** the edition of the next day is made, with one new announcement
- **THEN** it holds the new one only

#### Scenario: Several days without edition give 48 hours
- **GIVEN** a last edition four days old, an event of two media published and collected 3 days ago and another one 1 day ago
- **WHEN** an edition is made
- **THEN** it holds the second event only

#### Scenario: An old article announced for the first time stays out
- **GIVEN** a new source whose first reading brings an article of the day and one published 5 days before, and a second media for each of the two events
- **WHEN** the edition is made
- **THEN** it holds the event of the day only

### Requirement: Articles about the same event are grouped by the words of their titles
Two titles SHALL be about the same event when they share at least three significant words in three separate places, words that follow each other in both titles counting as one place. Case, accents and word endings SHALL not matter; short words, common words of French and English, years and the usual words of the news, in the singular or in the plural, SHALL not count. A number written in groups of digits SHALL be one word. An article SHALL join a group when its title matches at least half of the titles of the group. A group SHALL hold articles of one section (RG-115, RG-116).

#### Scenario: Two titles about the same event form one group
- **GIVEN** two media whose titles tell the same event in other words, with three names or words in common, one in capitals, one without its accents and one in the plural
- **WHEN** the edition is made
- **THEN** it holds one group with both articles

#### Scenario: A name of several words counts once
- **GIVEN** two media whose titles share the first and last names of one person and one other word, about two events
- **WHEN** the edition is made
- **THEN** the two articles are not in the same group

#### Scenario: The usual words of the news do not make an event
- **GIVEN** two media whose titles share only the name of a country, « accord », « milliards » and the year, or only that name and « ministres », « accords » and « mondiaux »
- **WHEN** the edition is made
- **THEN** the two articles are not in the same group

#### Scenario: A group does not grow from one neighbour to the next
- **GIVEN** three titles in a group, and a fourth that matches one of them only
- **WHEN** the edition is made
- **THEN** the fourth article is not in that group

#### Scenario: Two sections never share a group
- **GIVEN** a source of general news and a source of tech watch that tell the same event in the same words
- **WHEN** the edition is made
- **THEN** no group holds both articles

### Requirement: Media are counted, not sources nor pages
The size of an event SHALL be the number of distinct media in its group. Sources of the same media SHALL count for one, link-only sources SHALL count like the others, and one page announced by several sources SHALL be one article, the first published, or the one of the general news when both sections announce it (RG-115, RG-112).

#### Scenario: Two sources of one media count for one
- **GIVEN** two sources of general news with the same media, whose titles tell the same event
- **WHEN** the edition is made
- **THEN** the general news do not hold that event

#### Scenario: A link-only source counts as a media
- **GIVEN** an event told by one source read in full and one link-only source
- **WHEN** the edition is made
- **THEN** the general news hold that event with both articles

#### Scenario: One page announced by two sources is one article
- **GIVEN** two sources of tech watch of two media that announce the same page, and an event told by two media with two pages
- **WHEN** the edition is made
- **THEN** the page appears once, from the source that published it first, after the event of two media

#### Scenario: A page announced in both sections stays in the general news
- **GIVEN** a page that a source of tech watch and one of general news announce, published first in either, and a second media of general news that tells the same event
- **WHEN** the edition is made
- **THEN** the general news hold the event with both media, and the tech watch does not hold the page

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

### Requirement: A quiet day gives an empty edition
When the sources were read and no group enters, the service SHALL make an edition without any group, which does not say that its sources could not be read. It SHALL not fill it with anything else (RG-114).

#### Scenario: A day with nothing to tell gives an empty edition
- **GIVEN** sources read successfully, whose only new article is told by one media of general news
- **WHEN** the edition is made
- **THEN** the edition of the day exists, holds no group, and does not say that its sources could not be read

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

### Requirement: Each user has an edition of their own
An edition SHALL be made from the articles of its user only, and belong to that user (RG-90).

#### Scenario: Two users have their own editions
- **GIVEN** two users, the first with an event told by two media, the second with one article of that event
- **WHEN** the clock reaches 05:00
- **THEN** each has the edition of the day, and only the first user's holds the event

### Requirement: The edition is made only when the reading is turned on
Without `NEWS_ENABLED` set to `true`, the service SHALL make no edition (RG-114).

#### Scenario: Without the switch, no edition is made
- **GIVEN** a configuration without `NEWS_ENABLED`, and articles of two media about one event already in the database
- **WHEN** the service starts in the morning
- **THEN** it answers as usual and the user has no edition

### Requirement: An edition is saved whole or not at all
When an edition cannot be saved, or the service stops while making it, nothing of it SHALL be kept, neither the steps it adds to the threads nor the quiet mornings it counts (`news-following`), and it SHALL be made again within 15 minutes or at the next start, until noon (RG-114, RG-128).

#### Scenario: An edition that cannot be saved is made again
- **GIVEN** a database that refuses to write the articles of an edition at 05:00, then accepts them
- **WHEN** the service tries again
- **THEN** nothing of the first try is in the database, and the edition of the day exists, whole, before 05:30

#### Scenario: An edition that cannot be saved leaves the follows as they were
- **GIVEN** a follow with 2 quiet mornings, another one continued by an event of the edition, and a database that refuses to write the sentences of that edition
- **WHEN** the first try ends
- **THEN** the first follow has 2 quiet mornings, the thread of the second holds no new step, and its title is unchanged

### Requirement: The logs of the edition hold no content
Each edition SHALL write one log line with its day, whether its sources could be read, the number of articles considered, of groups in each section and of articles kept, the number of events told by the AI, the numbers of follows sent to a sorting (0 without the AI), of next steps, of quiet follows and of follows stopped by themselves, and its duration. No line SHALL hold a title, a sentence, an address, the name of a media nor the identifier of a follow (RG-114, RG-128).

#### Scenario: The log line counts and holds no content
- **GIVEN** an event of two media in general news and three tech articles
- **WHEN** the edition is made
- **THEN** one line gives 5 articles considered, 1 and 3 groups, 5 articles kept and no event told by the AI, and no line of the logs holds a title, an address nor a host

#### Scenario: The log line counts the follows
- **GIVEN** three follows, one continued that morning and one at its thirteenth quiet morning
- **WHEN** the edition is made with the AI
- **THEN** its line gives 3 follows sent, 1 next step, 2 quiet and 1 stopped, and no line holds the title nor the identifier of a follow

### Requirement: An edition is never among the items
An edition SHALL be absent from the library, the search, the synchronisation of the items (`GET /api/sync`) and the export; only its own routes (`edition-reading`) SHALL answer it. The nightly analysis SHALL send nothing of it (RG-113, RG-124).

#### Scenario: The routes of the items answer nothing of an edition
- **GIVEN** a user with one item and one edition whose titles and sentences hold a word found nowhere else
- **WHEN** the user lists the items, searches that word, synchronises and exports
- **THEN** only the item is answered, and the word is in no answer nor in the archive

#### Scenario: The nightly analysis sends nothing of an edition
- **GIVEN** a user with one item waiting for its analysis and one edition
- **WHEN** the nightly analysis runs
- **THEN** the batch holds the item alone, and nothing of the edition

### Requirement: Only the sources the user keeps feed an edition
An edition SHALL be made from the articles of the sources to read when it is made (`news-collection`): nothing of a source cut, or that no followed topic uses, SHALL enter, whenever its articles were collected. A source read again SHALL bring back those it still has. For a user without any source to read, no edition SHALL be made, and none SHALL say that its sources could not be read (RG-114, RG-127).

#### Scenario: A source cut in the evening is out of the next edition
- **GIVEN** an event told by two general sources, collected at 21:00
- **WHEN** the user cuts one of them at 23:00, and the edition is made at 05:00 without the AI
- **THEN** the edition holds nothing of that source, and the event, told by one media, is not in it

#### Scenario: A source turned on again counts again
- **GIVEN** a source cut at 21:00 with an article of the day
- **WHEN** the user turns it on at 23:00, and the edition is made at 05:00
- **THEN** the article is among those considered

#### Scenario: A cut link-only source still keeps its pages from the AI
- **GIVEN** a page announced by a link-only source, then cut, and by an aggregator read in full
- **WHEN** the edition is made with the AI
- **THEN** no request holds the title of that page

#### Scenario: Without any source there is no edition
- **GIVEN** a user who cut every general source and follows no topic
- **WHEN** the clock goes from 05:00 to 12:00
- **THEN** the day has no edition, and no site nor the AI receives a request

### Requirement: The events close to a dismissal are kept with their edition
An edition SHALL keep, apart from its events and in the order of the answer, the events of each section set aside as close to a dismissal, 10 at most a section: a copy of the titles, media, links and link-only state of their articles, and a reference to the dismissed event they resemble, whose day, making, identifier and title shown are read from its edition, never copied. They SHALL be saved with the edition, whole or not at all, and deleted with it; the dismissed event deleted with its own edition SHALL leave the close event without any resemblance (RG-114, RG-124, RG-140).

#### Scenario: Close events are kept apart from the events
- **GIVEN** an answer of the general news with two events, the second marked as continuing a dismissed event of 15 December
- **WHEN** the edition is made
- **THEN** the edition holds one general event and one close event, with its articles and the day, the making, the identifier and the title of the dismissed event

#### Scenario: A section keeps ten close events at most
- **GIVEN** an answer of the tech watch that marks twelve events as continuing dismissed events
- **WHEN** the edition is made
- **THEN** the edition keeps the first ten as close events

#### Scenario: Close events are deleted with their edition
- **GIVEN** an edition made 31 days ago that holds a close event
- **WHEN** the nightly backup runs
- **THEN** nothing of that close event nor of its articles is left

#### Scenario: A close event whose dismissed event is deleted shows no resemblance
- **GIVEN** an edition of 20 December whose close event resembles an event of 14 December
- **WHEN** the edition of 14 December is deleted, and the user reads the edition of 20 December
- **THEN** the close event is answered with its articles and `dismissed` null, and nothing of the event of 14 December is left in the database

#### Scenario: An edition that cannot be saved keeps no close event
- **GIVEN** a database that refuses to write the articles of a close event
- **WHEN** the try ends
- **THEN** nothing of that edition is in the database

#### Scenario: The close events of a user are the user's own
- **GIVEN** two users with the same sources, the first with a dismissed event that an answer continues
- **WHEN** the edition of each is made
- **THEN** only the edition of the first user holds a close event
