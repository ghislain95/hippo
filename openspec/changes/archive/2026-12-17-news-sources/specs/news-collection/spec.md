# news-collection Delta

## REMOVED Requirements

### Requirement: Each user has the starting sources
**Reason**: the list no longer owns the sources at every start: the user does. A source gone from the list now stays with its user.
**Migration**: replaced by « Each user is given the starting sources once », which keeps its other scenarios.

## ADDED Requirements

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

## MODIFIED Requirements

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
