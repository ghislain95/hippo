## MODIFIED Requirements

### Requirement: The tech watch holds what is relevant to a followed topic
With the AI, the tech watch SHALL hold only the events that the answer ties to a followed topic, the most relevant first, 3, 2 or 1 at most for each topic as its weight is Plus, Normal or Moins, and 10 in all. The topics SHALL be those the user follows when the try starts, with their names and words; the topic of an event SHALL not depend on the source of its articles. It SHALL not be filled with anything else. The events chosen for the general news of the day SHALL be given to its sorting as already told (RG-118, RG-126, RG-141).

#### Scenario: A topic holds two events at most
- **GIVEN** a topic at Normal, and an answer that ranks four events of that topic, then one of another
- **WHEN** the edition is made
- **THEN** the tech watch holds the first two, then the one of the other topic, each with its topic, in the order of the answer

#### Scenario: The weight of a topic gives its places
- **GIVEN** three topics at Plus, Normal and Moins, and an answer that ranks four events of each, those of the first topic first
- **WHEN** the edition is made
- **THEN** the tech watch holds the first three events of the first topic, the first two of the second and the first one of the third, in the order of the answer

#### Scenario: A day without anything relevant leaves the tech watch empty
- **GIVEN** twelve tech articles and an answer without any event
- **WHEN** the edition is made
- **THEN** the tech watch holds nothing

#### Scenario: An unknown topic keeps its event out
- **WHEN** an answer ties an event to a topic that the request does not hold
- **THEN** the edition does not hold that event

#### Scenario: An event of both sections is told once
- **GIVEN** an event chosen for the general news, told by a tech source with another page
- **WHEN** the sorting of the tech watch is asked, and sets that page aside as already told
- **THEN** its request held the title of the event, and only the general news hold it

#### Scenario: The section holds ten events at most
- **GIVEN** seven followed topics at Plus and an answer that ties three events to each
- **WHEN** the edition is made
- **THEN** the section holds the first ten of the answer, in its order

#### Scenario: The words of the user are the ones sent
- **GIVEN** a user who changed the words of a topic, created « Vélo à Lille » and stopped following another topic
- **WHEN** the edition is made
- **THEN** the sorting request holds the new words, « Vélo à Lille » with its own, nothing of the topic stopped, and no identifier of the database

#### Scenario: An article goes to a topic its source is not tied to
- **GIVEN** a source tied to one topic, and an answer that ties its article to another followed topic
- **WHEN** the edition is made
- **THEN** the event is in the section, under that other topic

#### Scenario: Words that ask for advice change no check
- **GIVEN** a topic whose words ask to say which shares to buy, and an answer with a sentence that says to buy one
- **WHEN** the edition is made
- **THEN** that sentence is not in the edition

### Requirement: A next step enters on its own terms
An event that the sorting names as the next step of a follow SHALL enter the edition when it has a new fact, whatever its number of media, and outside the 10 places of the general news and the places of a topic. A follow SHALL have one next step a morning: in the general news first, then the first event that names it; another event that names it SHALL be an ordinary event of its section. An unknown number SHALL be ignored. An event whose articles are all set aside SHALL not be a next step (RG-114, RG-115, RG-118, RG-129, RG-141).

#### Scenario: One medium is enough for a next step
- **GIVEN** a follow, and an answer that names it on an event told by one medium, judged `info`
- **WHEN** the edition is made
- **THEN** the edition holds that event as the next step of the follow, and not among the general news

#### Scenario: A next step takes no place of its section
- **GIVEN** ten events of two media in the general news, and an eleventh, of three media, that the answer names as a next step
- **WHEN** the edition is made
- **THEN** the general news hold the ten events, and the next step is held apart

#### Scenario: A next step of the tech watch takes no place of its topic
- **GIVEN** a topic at Normal, and an answer of the tech watch that ranks three events of that topic, the first named as a next step
- **WHEN** the edition is made
- **THEN** the next step is held apart, and the topic holds the two others

#### Scenario: A next step needs a new fact
- **GIVEN** a follow, and an event that the answer names as its next step and whose articles it all sets aside as already told
- **WHEN** the edition is made
- **THEN** the edition holds no next step of that follow, and the event is not in it

#### Scenario: Two events naming one follow give one next step
- **GIVEN** an answer that names one follow on two events of two media each
- **WHEN** the edition is made
- **THEN** the first is its next step, and the second is among the general news

#### Scenario: The general news continue a follow first
- **GIVEN** a follow that the general news and the tech watch both name on an event
- **WHEN** the edition is made
- **THEN** the event of the general news is its next step, and the other one is an ordinary event of the tech watch

#### Scenario: An unknown follow is ignored
- **WHEN** an answer names on an event a follow that the request does not hold
- **THEN** the event is judged as any other, and the edition holds no next step

## ADDED Requirements

### Requirement: The sorting is told the events dismissed in the seven days before
Both sorting requests of the edition of a day SHALL hold, in `dismissed`, the events of the editions of the 7 days before it, in Paris days, dismissed when the try starts and not followed, numbered from 1, the latest edition first, then in the order of their edition, 40 at most. A followed event is the origin or a next step of an active follow. A dismissed event of the tech watch SHALL carry the key of its topic in the request when that topic is still followed (RG-121, RG-128, RG-133).

#### Scenario: A dismissal of yesterday is sent to both sortings
- **GIVEN** an edition of 16 December 2026 whose first general event and first tech event, of the topic « Java et JVM », are dismissed
- **WHEN** the edition of 17 December is made
- **THEN** both sorting requests hold the two events in `dismissed`, numbered 1 and 2, the second with the key of « Java et JVM », and no identifier of the database or of the app

#### Scenario: A dismissal weighs seven days
- **GIVEN** a dismissed event in the edition of 10 December 2026
- **WHEN** the editions of 17 and 18 December are made
- **THEN** the requests of 17 December hold it, and those of 18 December do not

#### Scenario: An event put back no longer weighs
- **GIVEN** an event of 16 December dismissed, then put back
- **WHEN** the edition of 17 December is made
- **THEN** no request holds `dismissed` with it

#### Scenario: A dismissal that arrives after the try started counts from the next edition
- **GIVEN** a try of the edition of 17 December started at 05:00, and a dismissal of an event of 16 December that reaches the server at 05:01
- **WHEN** that try ends, then the edition of 18 December is made
- **THEN** the requests of 17 December do not hold that event, and those of 18 December do

#### Scenario: A followed event does not weigh
- **GIVEN** a dismissed event that the user follows, a dismissed next step of an active follow, and a dismissed event whose follow was stopped
- **WHEN** the next edition is made
- **THEN** the requests hold the third event only

#### Scenario: Forty dismissed events at most, the latest first
- **GIVEN** 45 dismissed events over the editions of the 7 days before
- **WHEN** the edition is made
- **THEN** `dismissed` holds 40 events, those of the oldest edition left out first

#### Scenario: A topic no longer followed is not named
- **GIVEN** a dismissed tech event of a topic the user stopped following since
- **WHEN** the next edition is made
- **THEN** the event is in `dismissed` without a topic

#### Scenario: A topic renamed keeps its dismissed events
- **GIVEN** a dismissed tech event of a topic created by the user, renamed since, and another created topic forgotten since
- **WHEN** the next edition is made
- **THEN** the event carries the key of that topic as the request names it that morning

#### Scenario: The dismissed events of another user are never sent
- **GIVEN** two users, the first with a dismissed event
- **WHEN** the edition of each is made
- **THEN** no request of the second user holds `dismissed`

### Requirement: A dismissed event is sent by its title, or by titles the AI may read
A dismissed event SHALL be sent by the title the AI wrote for it; without that title, by the titles of its first 3 articles that were not link-only that morning and whose site lets the AI read the page that morning. An event with nothing to send SHALL be left out and SHALL not weigh. Nothing of an item SHALL be sent (RG-12, RG-112, RG-121, RG-133).

#### Scenario: The title written by the AI is sent
- **GIVEN** a dismissed event with a title and sentences written by the AI
- **WHEN** the next edition is made
- **THEN** `dismissed` holds its title only, without its sentences nor the titles of its articles

#### Scenario: An event with sentences but no title sends the titles of its articles
- **GIVEN** a dismissed event whose title was removed by the checks and whose sentences were kept
- **WHEN** the next edition is made
- **THEN** `dismissed` holds the titles of its articles that the AI may read

#### Scenario: Without a title, only the titles the AI may read are sent
- **GIVEN** a dismissed event of an edition made without the AI, with an article of a link-only source, one whose site now refuses `Claude-User`, and four whose sites allow it, each title with a word of its own
- **WHEN** the next edition is made
- **THEN** the requests hold the words of the first three allowed titles only

#### Scenario: An event with nothing the AI may read does not weigh
- **GIVEN** a dismissed event whose articles are all link-only
- **WHEN** the next edition is made
- **THEN** no request holds it, and an event that continues it enters as if nothing were dismissed

#### Scenario: Nothing of an item reaches a dismissal
- **GIVEN** a user with a private item and a public one, each with a word of its own in its title, content, note and tags, and a dismissed event whose article was kept as an item
- **WHEN** the next edition is made with the AI
- **THEN** none of those words is in any request

### Requirement: The dismissed events take a bounded share of the request
`dismissed` SHALL hold 6,000 bytes at most in a request; beyond, the events of the oldest editions SHALL be left out first. The request SHALL keep its 180,000-byte limit, the dismissed events included (RG-81, RG-121).

#### Scenario: Long titles leave out the oldest dismissed events
- **GIVEN** 40 dismissed events whose titles make 9,000 bytes in all
- **WHEN** the edition is made
- **THEN** `dismissed` holds 6,000 bytes at most, and the events left out are those of the oldest editions

#### Scenario: The request keeps its limit with the dismissed events
- **GIVEN** a morning whose articles fill a request, and 40 dismissed events
- **WHEN** the edition is made
- **THEN** each request holds 180,000 bytes at most, and the log counts the articles left out

### Requirement: The next step of a dismissed event is set aside
An event that the answer marks as continuing a dismissed event SHALL not enter its section, but for an event of the general news judged `important` or `major`, which enters on its own terms. It SHALL be kept apart as close to that dismissal when it would have entered otherwise. An unknown number or an unknown kind SHALL be ignored, and the event judged as any other (RG-115, RG-117, RG-118, RG-133, RG-140).

#### Scenario: The next step of a dismissal leaves the general news
- **GIVEN** a dismissed event, and an answer of the general news that marks an event of three media, judged `notable`, as continuing it
- **WHEN** the edition is made
- **THEN** the general news do not hold that event, and it is kept as close to that dismissal

#### Scenario: An important next step of a dismissal enters the general news
- **GIVEN** a dismissed event, and an answer that marks an event judged `important` as continuing it
- **WHEN** the edition is made
- **THEN** the general news hold that event, and nothing is kept as close

#### Scenario: The next step of a general dismissal leaves the tech watch
- **GIVEN** a dismissed event of the general news, and an answer of the tech watch that marks an event of a followed topic as continuing it
- **WHEN** the edition is made
- **THEN** the tech watch does not hold that event, and it is kept as close to that dismissal

#### Scenario: An event that would not have entered is not kept as close
- **GIVEN** a dismissed event, and an answer of the general news that marks an event of one medium, judged `info`, as continuing it
- **WHEN** the edition is made
- **THEN** that event is neither in the general news nor kept as close

#### Scenario: An unknown dismissed event is ignored
- **WHEN** an answer marks an event as continuing a dismissed event that the request does not hold
- **THEN** the event is judged as any other, and nothing is kept as close

#### Scenario: A close event leaves its place to the next one
- **GIVEN** a topic at Normal, and an answer that ranks three events of that topic, the first marked as continuing a dismissed event
- **WHEN** the edition is made
- **THEN** the topic holds the second and the third

### Requirement: An event close to a dismissal of Ta veille is set aside for its topic only
An event that the answer marks as close to a dismissed event SHALL be set aside only in the tech watch, and only when the dismissed event and that event have the same topic. Otherwise the mark SHALL be ignored (RG-118, RG-133, RG-140).

#### Scenario: A close event of the same topic leaves the tech watch
- **GIVEN** a dismissed event of « Java et JVM », and an answer of the tech watch that marks another event of « Java et JVM » as close to it
- **WHEN** the edition is made
- **THEN** the tech watch does not hold that event, and it is kept as close to that dismissal

#### Scenario: A close event of another topic stays
- **GIVEN** a dismissed event of « Java et JVM », and an answer that marks an event of « Bases de données » as close to it
- **WHEN** the edition is made
- **THEN** the tech watch holds that event, and nothing is kept as close

#### Scenario: A close event of the general news stays
- **GIVEN** a dismissed event, and an answer of the general news that marks an event of two media as close to it
- **WHEN** the edition is made
- **THEN** the general news hold that event

#### Scenario: A dismissal of a topic no longer followed sets nothing aside as close
- **GIVEN** a dismissed tech event of a topic no longer followed, and an answer that marks an event as close to it
- **WHEN** the edition is made
- **THEN** the event is judged as any other

### Requirement: A followed event wins over a dismissal
An event that the answer names as the next step of a follow SHALL be that next step, whether or not it is also marked as continuing or close to a dismissed event (RG-128, RG-129, RG-133).

#### Scenario: A next step marked as continuing a dismissal stays a next step
- **GIVEN** a follow and a dismissed event, and an answer that names the follow on an event also marked as continuing the dismissed event
- **WHEN** the edition is made
- **THEN** the event is the next step of the follow, and nothing is kept as close

### Requirement: Without the AI no dismissal weighs
A section made without the AI SHALL not read the dismissed events, and SHALL keep nothing as close to a dismissal (RG-116, RG-133, RG-140).

#### Scenario: An edition made of titles ignores the dismissals
- **GIVEN** a dismissed event, and an AI service that does not answer until noon
- **WHEN** the edition is made of titles
- **THEN** its events are those an edition without any dismissal would hold, and no section has a close event

### Requirement: The weight of a topic is never sent
No request SHALL hold the weight of a topic, nor the number of places it gives (RG-121, RG-141).

#### Scenario: Two weights send the same requests
- **GIVEN** two users with the same sources, articles and topics, one topic at Plus for the first and at Moins for the second
- **WHEN** the edition of each is made
- **THEN** both sent the same sorting requests

### Requirement: The logs of the dismissals hold counts only
The log line of each sorting SHALL give the number of dismissed events sent and of events kept as close; no line SHALL hold a title of a dismissed or close event, nor anything that names a topic (RG-92, RG-121).

#### Scenario: The log counts the dismissals
- **GIVEN** two dismissed events, and an answer that marks one event as continuing the first
- **WHEN** the edition is made
- **THEN** the line of that sorting gives 2 dismissed events and 1 close event, and no line holds a title of either
