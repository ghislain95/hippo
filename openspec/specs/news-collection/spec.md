# news-collection Specification

## Purpose
Describes the sources of the watch (« veille »), those given at the start, their reading during the day without AI, what is kept of the articles they announce and for how long, and the facts recorded about a source that fails (RG-110 to RG-113). The user chooses them in `news-choices`; the observable behaviour here is the state of the database, the requests the sites receive and the log lines.

Terms used below: a **source** is a feed followed for a user; an **article** is a watch article, never an item; a **reading time** is an odd hour of Paris (01:00, 03:00 … 23:00); a **reading** is one request to a source, with what it records; a reading is **complete** when the whole feed was read. Every scenario runs on a real SQLite database with every migration applied; the sites are local test servers, the clock and the catalogue are set by the test.

## Requirements

### Requirement: Active sources are read at the odd hours of Paris
Every source to read SHALL be read once at each reading time, one source after the other. A source is to read when it is active and, outside the general news, when a followed topic uses it; a source that becomes to read SHALL be read within 15 minutes. A reading time missed while the service was stopped or asleep SHALL be caught up once, as soon as it runs again; a restart SHALL NOT read again a source already asked since the last reading time (RG-111, RG-127).

#### Scenario: Every source is read at each reading time
- **GIVEN** two active sources read at 05:00 in Paris
- **WHEN** the clock goes from 05:01 to 07:00
- **THEN** each site receives no request before 07:00, then exactly one

#### Scenario: A restart between two reading times reads nothing
- **GIVEN** sources read at 03:00
- **WHEN** the service restarts at 04:10
- **THEN** no site receives a request before 05:00

#### Scenario: A missed reading time is caught up at once
- **GIVEN** sources last read at 21:00 and a service stopped since
- **WHEN** the service starts at 08:20
- **THEN** each source is read once at once, then at 09:00

#### Scenario: An inactive source is not read
- **GIVEN** two sources, one of them inactive
- **WHEN** a reading time comes
- **THEN** only the site of the active one receives a request

#### Scenario: The reading times follow the clock changes of Paris
- **GIVEN** the nights of 28 March 2027 (02:00 becomes 03:00) and 31 October 2027 (03:00 becomes 02:00)
- **WHEN** the reading times of each night are computed
- **THEN** 01:00, 03:00 and 05:00 in Paris each occur exactly once, 1 hour then 2 hours apart in March, 3 hours then 2 hours apart in October

#### Scenario: A source read in the future is read again
- **GIVEN** a source whose site gives a validator, and whose last reading is dated three months ahead, because the clock of the NAS was wrong: an article of the day was then too old to be kept
- **WHEN** the service runs with the right time
- **THEN** the source is read at once and without validator, the article is kept, and the last reading is dated with the right time

#### Scenario: A source without a followed topic is not read
- **GIVEN** a source of the second section used by one topic only, and one of general news without any topic
- **WHEN** the user stops following that topic, and a reading time comes
- **THEN** only the site of the general one receives a request

#### Scenario: A source added between two reading times is read at once
- **GIVEN** sources read at 07:00, and a source added at 07:20
- **WHEN** 15 minutes pass
- **THEN** the site of the new one received one request for its articles, and no other site any

### Requirement: A failed reading is recorded and the source asked again
A reading SHALL fail when the site answers with an error status, does not answer completely within 15 seconds, breaks the connection before the end of its answer, or answers with something that is not a feed. The service SHALL record since when the source fails and the class of the last failure, never the address nor the text of an error. A source failing for 24 hours or less SHALL be asked at each reading time; beyond, once a day. A successful reading SHALL clear the failure (RG-111).

#### Scenario: An error status is a failed reading
- **GIVEN** a source read successfully at 05:00
- **WHEN** its site answers `503` at 07:00 and at 09:00
- **THEN** the source is failing since 07:00 with the class `status`, its last success is still 05:00, and its site received one request at each of the two times

#### Scenario: A site too slow is a failed reading
- **GIVEN** two sources, one of which starts its answer and never ends it
- **WHEN** a reading time comes
- **THEN** the slow source is failing with the class `timeout`, none of its articles is kept, and the other source is read

#### Scenario: A connection cut in the middle of an answer is a failed reading
- **GIVEN** a source whose site closes the connection after the first article of its feed
- **WHEN** a reading time comes
- **THEN** the source is failing with the class `unreachable`, and none of its articles is kept

#### Scenario: A page that is not a feed is a failed reading
- **GIVEN** a source that answers `200` with a web page
- **WHEN** a reading time comes
- **THEN** the source is failing with the class `not_feed`

#### Scenario: A source failing for more than 24 hours is asked once a day
- **GIVEN** a source failing since 07:00 the day before and asked at 07:00 today
- **WHEN** the clock goes through the next 48 hours, the site still failing
- **THEN** its site receives exactly two requests, and the source is still failing since the same time

#### Scenario: A source that answers again is read at every reading time
- **GIVEN** a source failing for three days
- **WHEN** its daily request succeeds, then the next reading time comes
- **THEN** the source is no longer failing, and its site receives a request at that reading time

### Requirement: A network failure of the NAS is not a failure of the sources
When no site answered any request of a round of readings, the service SHALL record no failure, leave the sources to be read, and try again within 15 minutes. When at least one site answered, a site that did not SHALL be a failed reading of its source (RG-111).

#### Scenario: Without network, no source is failing
- **GIVEN** two sources read successfully, and a network that is down at the next reading time
- **WHEN** that reading time comes, then the network is back
- **THEN** neither source is failing, and both are read within 15 minutes, without waiting for the next reading time

#### Scenario: A silent site among others is a failed reading
- **GIVEN** two sources, one whose site answers and one whose site refuses the connection
- **WHEN** a reading time comes
- **THEN** only the second is failing, with the class `unreachable`

### Requirement: A source is asked only for what changed
After a complete reading whose articles are saved, the next request SHALL carry the validators the site gave, and an answer that nothing changed SHALL be a successful reading. A failed or an unchanged reading SHALL leave those validators as they are. After a reading in part, or one whose articles are not saved, the next request SHALL carry none from it, so that no article is lost behind an answer that nothing changed. Nor SHALL it carry any when the clock was wrong: after a reading dated in the future, until a reading succeeds, and after a deletion of old articles made while the source had not been asked for more than 7 days (RG-111).

#### Scenario: An unchanged source is a successful reading
- **GIVEN** a source whose site gave an `ETag` and a `Last-Modified` date
- **WHEN** it is read again and its site answers `304`
- **THEN** the request carried both validators, the last success is the time of that reading, and its articles are unchanged

#### Scenario: A feed read in part is asked again in full
- **GIVEN** a source with a validator, whose feed is broken halfway
- **WHEN** it is read, then read again at the next reading time
- **THEN** the second request carries no validator

#### Scenario: Articles deleted by a wrong clock come back
- **GIVEN** an article collected the same day, from a source whose site gives a validator, then deleted because the service started with a clock three months ahead
- **WHEN** the service starts again with the right time, whether or not the source was read with the wrong one
- **THEN** the source is read without validator, and the article is kept again

#### Scenario: A reading whose articles are not saved is asked again in full
- **GIVEN** a source whose site gives a validator, and a database that refuses to write its articles
- **WHEN** it is read, then the database accepts writes again
- **THEN** nothing of the first reading is recorded, the source is not failing, and it is read again within 15 minutes, without validator, its articles kept

### Requirement: RSS 2.0, RSS 1.0 and Atom feeds are read
The service SHALL read feeds in RSS 2.0, RSS 1.0 and Atom, in the character set they declare, and the publication date of an entry with its time zone, given as an offset or as a usual name (RG-111).

#### Scenario: An RSS 2.0 feed is read
- **WHEN** a source answers with an RSS 2.0 feed of two entries, which also holds an Atom link to itself
- **THEN** both articles are kept, each with its own title, link, publication date and summary

#### Scenario: An RSS 1.0 feed is read
- **WHEN** a source answers with an RSS 1.0 feed whose entries have Dublin Core dates
- **THEN** its articles are kept with their titles, links, publication dates and summaries

#### Scenario: An Atom feed is read
- **WHEN** a source answers with an Atom feed, one entry with a publication date and one with an update date only
- **THEN** both articles are kept with the link of the page they announce, the first with its publication date, the second with its update date

#### Scenario: A feed in another character set is read
- **WHEN** a source answers with a feed declared in ISO-8859-1 whose title holds accented letters
- **THEN** the article is kept with the right accents

#### Scenario: A publication date with a time zone name is read at the right time
- **WHEN** a source answers with entries dated `08:00:00 CEST` and `08:00:00 EST` on their days
- **THEN** the articles are kept as published at 06:00 and 13:00 UTC

### Requirement: A damaged or hostile feed never costs more than itself
A feed broken before its end, longer than 2 MB once decompressed, of more than 5,000 entries, or with a tag of more than 256 KB SHALL keep the articles read whole before that point and count as a successful, incomplete reading. An entry left open SHALL be dropped, the entries after it read, and the reading SHALL count as incomplete too. A feed without any readable beginning, or nested beyond reason, SHALL be a failed reading. The other sources SHALL still be read (RG-111).

#### Scenario: A feed broken halfway keeps the articles before the break
- **GIVEN** a feed of three entries whose third is cut in the middle
- **WHEN** it is read
- **THEN** the first two articles are kept, and the source is not failing

#### Scenario: An entry left open is dropped and the feed asked again in full
- **GIVEN** a feed of three entries, the closing tag of the first missing, whose site gives a validator
- **WHEN** it is read, then read again, mended, at the next reading time
- **THEN** the last two articles are kept, then the first one too

#### Scenario: A feed of more than 5,000 entries keeps the first 5,000
- **GIVEN** a feed of 5,001 entries, whose site gives a validator
- **WHEN** it is read
- **THEN** the first 5,000 articles are kept, the source is not failing, and no validator is kept

#### Scenario: A feed over 2 MB keeps the articles of its beginning
- **GIVEN** a compressed feed of more than 2 MB once decompressed
- **WHEN** it is read
- **THEN** the articles that end before 2 MB are kept, none after, and the source is not failing

#### Scenario: A feed nested beyond reason is a failed reading
- **GIVEN** two sources, the first answering 2 MB of elements opened one inside the other
- **WHEN** a reading time comes
- **THEN** the first source is failing with the class `not_feed`, and the second is read

#### Scenario: A feed with a tag beyond reason keeps the articles before it
- **GIVEN** two sources, the first answering a validator and a feed of two entries, the second of which starts with a tag of 1 MB, full of attributes
- **WHEN** a reading time comes
- **THEN** the first article of that feed is kept, its source is not failing and no validator is kept, and the second source is read

### Requirement: An article is kept as its source announces it
Of an article, the service SHALL keep its title, its link, its publication date, the time it was collected and, as plain text of at most 1,000 characters, its summary or else the beginning of the content the feed gives. An entry without a title, a web link or a readable date SHALL be ignored and counted; an entry published more than 7 days before the reading SHALL be ignored. A publication date later than the reading SHALL become the time of the reading (RG-113).

#### Scenario: An HTML summary is kept as plain text
- **WHEN** an entry has a summary in HTML, with links, entities, an image and a script
- **THEN** the summary kept holds the words the reader would see, without tags, entities nor script

#### Scenario: A long summary is cut on a whole word
- **WHEN** an entry has a summary of 5,000 characters
- **THEN** the summary kept has at most 1,000 characters and ends on a whole word

#### Scenario: An entry without summary gives the beginning of its content
- **WHEN** an entry has no summary and a content of several paragraphs
- **THEN** the summary kept is the beginning of that content, in plain text

#### Scenario: An entry without title, link or date is ignored
- **WHEN** a feed has one complete entry, one without title, one without link, one whose link is not a web address and one whose date cannot be read
- **THEN** only the complete one is kept, and the log line of the reading counts 4 entries ignored

#### Scenario: An article older than 7 days is ignored
- **WHEN** a feed never read before has an entry of 6 days and one of 8 days
- **THEN** only the first is kept

#### Scenario: A future publication date becomes the time of the reading
- **GIVEN** an entry dated two days ahead
- **WHEN** it is read at 07:00, then again at 09:00
- **THEN** the article is published at 07:00

### Requirement: An article is kept once per source
Two entries of a source whose links have the same normalised form SHALL be one article. Read again with another title or summary, the article SHALL take them and keep its link, its publication date and the time it was first collected. The same link announced by two sources SHALL be an article of each (RG-05, RG-113).

#### Scenario: The same article read twice is kept once
- **GIVEN** an article collected at 07:00
- **WHEN** its source announces the same page at 09:00 with another tracking parameter in the link
- **THEN** the source still has one article

#### Scenario: A changed title updates the article and not its dates
- **GIVEN** an article collected at 07:00
- **WHEN** its source gives it another title, another summary and another publication date at 09:00
- **THEN** the article has the new title and summary, the publication date read at 07:00, and is still collected at 07:00

#### Scenario: The same link in two sources is kept for each
- **WHEN** two sources announce the same page
- **THEN** each source has its own article

### Requirement: A link-only source keeps no summary
For a link-only source, only the title, the link and the dates of an article SHALL be kept, whatever the feed gives. A source that becomes link-only SHALL lose the summaries already kept (RG-112).

#### Scenario: A link-only source keeps titles and links only
- **WHEN** a link-only source gives entries with a summary and a content
- **THEN** its articles are kept with their titles, links and dates, without summary

#### Scenario: A source that becomes link-only loses its summaries
- **GIVEN** a source read in full, with articles that have a summary
- **WHEN** the service restarts with a starting list where it is link-only
- **THEN** its articles are still there, without summary, and the next ones have none

### Requirement: An article is deleted 30 days after it was collected
An article collected more than 30 days ago SHALL be deleted at the next start of the service or just before the next nightly backup, whichever comes first, whether the reading is turned on or not. A backup made before SHALL keep it until that backup is erased (RG-113, RG-98).

#### Scenario: An old article is deleted before the nightly backup
- **GIVEN** an article collected 31 days ago and one collected 29 days ago
- **WHEN** the nightly backup runs
- **THEN** the first is gone from the database and from that backup, and the second is in both

#### Scenario: Old articles are deleted while the reading is turned off
- **GIVEN** an article collected 31 days ago and a service whose reading is turned off
- **WHEN** the service starts
- **THEN** the article is gone

#### Scenario: A deleted article still announced is not collected again
- **GIVEN** an article published and collected 31 days ago, then deleted
- **WHEN** its source is read and still announces it with the same date
- **THEN** it is not kept

### Requirement: An article is not an item
An article SHALL be absent from the library, the search, the synchronisation and the export, and SHALL never be part of an analysis (RG-113, RG-112).

#### Scenario: The API answers nothing of an article
- **GIVEN** a user with one item and one article whose title and summary hold a word found nowhere else
- **WHEN** the user lists the items, searches that word, synchronises and exports
- **THEN** only the item is answered, and the word is in no answer nor in the archive

#### Scenario: The nightly analysis sends nothing of an article
- **GIVEN** a user with one item waiting for its analysis and one article
- **WHEN** the nightly analysis runs
- **THEN** the batch holds the item alone, and nothing of the article

### Requirement: The reading of a source reaches its site alone and says nothing of the user
The request SHALL ask the address of the feed, at a public address only, redirections included, and SHALL carry nothing about the user: no cookie kept from another reading, no credentials, no page of origin (RG-27, RG-92).

#### Scenario: A source that leads to a local address is never read
- **GIVEN** two sources, one of which redirects to an address of the home network
- **WHEN** a reading time comes
- **THEN** the local address receives no connection, and the source is failing with the class `blocked`

#### Scenario: A request carries nothing about the user
- **GIVEN** a source whose site sets a cookie and redirects to another page
- **WHEN** it is read twice
- **THEN** the second reading sends no cookie of the first, and no request carries credentials nor a page of origin

### Requirement: The sources and articles of a user are the user's own
Every source and every article SHALL belong to one user, and the readings of a user SHALL change nothing of another user's (RG-90).

#### Scenario: Two users keep their own sources and articles
- **GIVEN** two users with the same starting sources, one of which the first user's data holds inactive
- **WHEN** a reading time comes
- **THEN** that source is read for the second user only, and each article belongs to the user it was read for

### Requirement: The reading is off unless the configuration turns it on
The service SHALL read the sources only when `NEWS_ENABLED` is `true`. Absent, empty or `false`, it SHALL ask no site and create no source; any other value SHALL refuse the start-up.

#### Scenario: Without the switch, no source is created nor read
- **GIVEN** a configuration without `NEWS_ENABLED`
- **WHEN** the service starts
- **THEN** it answers as usual, the user has no source, and the logs announce no reading

#### Scenario: An invalid switch refuses the start-up
- **GIVEN** `NEWS_ENABLED` set to `maybe`
- **WHEN** the service starts
- **THEN** it refuses to start with an error that names `NEWS_ENABLED`

### Requirement: A stop interrupts a reading without recording it
When the service is asked to stop during a reading, it SHALL abandon it at once and record nothing of it: neither a failure nor an attempt.

#### Scenario: A stop during a reading leaves the source to read
- **GIVEN** a source whose site is slow to answer
- **WHEN** the service is asked to stop during its reading, then starts again
- **THEN** the stop does not wait for the site, the source is not failing, and it is read at once at the new start

### Requirement: The logs of the readings hold no content
Each round of readings that ends SHALL write, for each user, one log line with its outcome, the number of sources read, unchanged, read in part and failed, of articles added and updated, of entries ignored, and its duration. A source that starts or stops failing, and a feed read in part, SHALL write one line with the key of the source, which says nothing of its site for a source the user added. No line SHALL hold a title, a summary, an address, a host nor the text of a network error.

#### Scenario: The log lines name sources by key and hold no content
- **GIVEN** a source that gives articles, one read in part and one whose site refuses the connection
- **WHEN** a reading time comes, then the last one answers at the next
- **THEN** each round writes its line with the right counts, the failure, its end and the partial reading name the keys of their sources, and no line holds a title, a summary, an address nor a host

#### Scenario: A source added by the user is logged without its site
- **GIVEN** a source added by its address, whose site then answers `503`
- **WHEN** a reading time comes
- **THEN** one line says that a source is failing, and no line holds its name, its address nor its host

### Requirement: Each user is given the starting sources once
The first time the reading is turned on for a user, the service SHALL give them the sources of the starting list, all active, each with its name, its media, its section (general news or the followed topics), its address and whether it is link-only, and the five starting topics, followed, each source of the second section tied to one of them at least. It SHALL give them once: what the list holds later is only proposed (`news-choices`). A source of the list whose address the user follows already, its form aside (RG-05), SHALL not be given a second time: the one they have takes its place in the topics given. At each start, a source the user has and the list knows SHALL take the name and the media of the list, and its address and link-only value unless the user changed the address or has another source at the new one, its form aside (RG-05). A start SHALL NOT take its link-only mark from a source that has it, whatever the list says: its site was seen refusing the AI (RG-112). No start SHALL change whether a source is cut, a link, or the words of a topic, nor touch a source the list does not hold (RG-110, RG-126, RG-127, RG-90).

#### Scenario: The first start gives the starting sources
- **GIVEN** a user without any source
- **WHEN** the service starts with its real starting list
- **THEN** the user has 44 active sources, 16 of general news and 28 of tech watch, 7 of them link-only, the two sources of the BBC have the same media, five topics are followed, and every source of the second section serves one of them at least

#### Scenario: An address followed before the first start is not given again
- **GIVEN** a user who, with the reading off, added a source at the address of one of the starting list
- **WHEN** the service starts for the first time with the reading on
- **THEN** the user has one source at that address, the one they added, and it serves the starting topics of the other

#### Scenario: A restart neither duplicates nor reactivates a source
- **GIVEN** a user who has the starting sources, one of them made inactive
- **WHEN** the service restarts
- **THEN** the user has the same sources, and that one is still inactive

#### Scenario: A new address in the starting list replaces the old one
- **GIVEN** a source already read, whose site gave a validator for conditional requests, and which is failing
- **WHEN** the service restarts with another address for that source
- **THEN** the next reading asks the new address, at once and without the old validator, the source is no longer failing, and its articles are still there

#### Scenario: A source gone from the starting list stays with its user
- **GIVEN** a source with one article
- **WHEN** the service restarts with a starting list without that source, and a reading time comes
- **THEN** its site receives a request, and its article is still there

#### Scenario: A database of before the choices keeps all it holds
- **GIVEN** a user with the 44 sources and no topic, one source made inactive, articles of each and an edition whose events are tied to the five topics
- **WHEN** the service starts with this version
- **THEN** the sources have the same identifiers, articles and failures, that one is still inactive, the five topics are followed with their words of before, the edition names the same topics, and the next reading of each active source asks its whole feed

#### Scenario: A restart gives nothing again
- **GIVEN** a user who stopped following every topic, untied a source and cut another
- **WHEN** the service restarts with a starting list that holds one more source and one more topic
- **THEN** the user still follows no topic, has no source more, and both are proposed

#### Scenario: An address changed by the user is never taken back
- **GIVEN** two sources of the starting list, the user having changed the address of the first
- **WHEN** the service restarts with a new address for both
- **THEN** the first keeps the address of the user, and the second takes the new one

#### Scenario: A refusal of the AI seen once stays after an update
- **GIVEN** a source of the list that the list does not say link-only, added by its address on a day its site refused the AI
- **WHEN** the service restarts, a reading time comes, then the service restarts with another address for that source
- **THEN** the source is still link-only, at the new address, and its article has no summary

#### Scenario: An address already followed is not taken by a second source
- **GIVEN** a source of the starting list, and one the user added at another address
- **WHEN** the service restarts with, for the first, the address of the second, and a reading time comes
- **THEN** the first keeps its former address, and each site receives one request
