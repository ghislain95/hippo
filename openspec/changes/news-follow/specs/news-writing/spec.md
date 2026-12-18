## ADDED Requirements

### Requirement: The sorting is told the last step of each followed event
Each sorting request SHALL hold the last step of each follow active when the try starts, numbered from 1 in the request: the title and the sentences the AI wrote of it; for a step without any, the titles of its articles that were not `link_only` that morning and whose site lets the AI read the page that morning. It SHALL hold no identifier of the database or of the app, no stopped follow, no title of a `link_only` article, and no title shown for a step that had none of its own. A follow with nothing to send SHALL be left out of the request. The sorting of the tech watch SHALL not be told a follow that the general news just continued (RG-12, RG-112, RG-121, RG-129).

#### Scenario: The written text of the last step is sent
- **GIVEN** a follow whose steps are those of 15 and 16 December 2026, both written, and a stopped follow
- **WHEN** the edition of 17 December is made
- **THEN** both sorting requests hold the title and the sentences of the step of 16 December, numbered 1, nothing of the step of 15 December, nothing of the stopped follow, and no identifier of either

#### Scenario: A step without text sends the titles the AI may read
- **GIVEN** a follow from an edition made without the AI, whose step holds an article of a link-only source, one whose site now refuses `Claude-User`, and one whose site allows it, each title with a word of its own
- **WHEN** the edition is made
- **THEN** the requests hold the word of the third title only

#### Scenario: Nothing of an item reaches a follow
- **GIVEN** a user with a private item and a public one, each with a word of its own, and a follow
- **WHEN** the edition is made with the AI
- **THEN** none of those words is in any request

#### Scenario: A follow continued by the general news is not told to the tech watch
- **GIVEN** two follows, and a sorting of the general news that names the first one on an event
- **WHEN** the sorting of the tech watch is asked
- **THEN** its request holds the second follow only, and the headline of the first one's next step among the events already told

### Requirement: A next step enters on its own terms
An event that the sorting names as the next step of a follow SHALL enter the edition when it has a new fact, whatever its number of media, and outside the 10 places of the general news and the 2 places of a topic. A follow SHALL have one next step a morning: in the general news first, then the first event that names it; another event that names it SHALL be an ordinary event of its section. An unknown number SHALL be ignored. An event whose articles are all set aside SHALL not be a next step (RG-114, RG-115, RG-118, RG-129).

#### Scenario: One medium is enough for a next step
- **GIVEN** a follow, and an answer that names it on an event told by one medium, judged `info`
- **WHEN** the edition is made
- **THEN** the edition holds that event as the next step of the follow, and not among the general news

#### Scenario: A next step takes no place of its section
- **GIVEN** ten events of two media in the general news, and an eleventh, of three media, that the answer names as a next step
- **WHEN** the edition is made
- **THEN** the general news hold the ten events, and the next step is held apart

#### Scenario: A next step of the tech watch takes no place of its topic
- **GIVEN** an answer of the tech watch that ranks three events of one topic, the first named as a next step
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

### Requirement: The writing of a next step is told its previous step
The writing of a next step SHALL be given, beside its articles, the last step of its follow as the sorting was given it. That step SHALL never be a source: a figure that only it holds SHALL remove the sentence (RG-119, RG-129).

#### Scenario: The previous step is sent, and is no source
- **GIVEN** a follow whose last step says « 9 terminaux sur 12 », and a next step whose articles do not hold « 9 »
- **WHEN** the answer has a sentence with « 9 terminaux » that names those articles
- **THEN** the writing request held the previous step, and that sentence is not in the edition

### Requirement: A disagreement is told for a next step, from two media
A sentence that the AI marks as a disagreement SHALL stay, as such, only in a next step and only when the articles it names are of 2 media at least; in a next step with fewer, it SHALL be removed. In any other event, the mark SHALL be dropped and the sentence checked as any other. Every other check of a sentence SHALL hold for it. In an event, the sentences that are facts SHALL come first, then the disagreements, each in the order written (RG-119, RG-129).

#### Scenario: A disagreement of two media is kept
- **GIVEN** a next step whose articles of « La Dune » and « Le Marais » give 11 and 7 terminals reopened, and a disagreement that names both
- **WHEN** the edition is made
- **THEN** the step holds that sentence as a disagreement, after its facts

#### Scenario: A disagreement of one medium is removed
- **GIVEN** a next step and a disagreement that names two articles of « La Dune »
- **WHEN** the edition is made
- **THEN** that sentence is not in the edition

#### Scenario: A disagreement of an ordinary event is told as a fact
- **GIVEN** an event that continues no follow, and a sentence marked as a disagreement that names two media
- **WHEN** the edition is made
- **THEN** the sentence is in the edition as a fact

#### Scenario: A disagreement with an unknown figure is removed
- **GIVEN** a next step and a disagreement of two media with a figure that none of its articles holds
- **WHEN** the edition is made
- **THEN** that sentence is not in the edition

## MODIFIED Requirements

### Requirement: A request stays under its size limit
A request SHALL hold 180,000 bytes at most, which keeps it under 100,000 tokens. When the articles of a section do not fit, the groups whose titles match the last step of a follow SHALL be kept first, in both sections. Then the groups of the general news told by the most media SHALL be kept first, then the most recent. Those of the followed topics SHALL be kept in this order: the groups that hold a new article, the most media, then each source in its turn from its latest article, so that no source is left out because others publish more. The log SHALL give the number of articles left out (RG-81, RG-121, RG-129).

#### Scenario: Too many articles keep the most covered, then the latest
- **GIVEN** general news with more articles than a request can hold, whose oldest event is told by three media
- **WHEN** the edition is made
- **THEN** the sorting request is within the limit, holds that event and the latest articles, not the oldest lone ones, and the log gives how many were left out

#### Scenario: A source that publishes little is not left out of a full request
- **GIVEN** a source that announced one article the afternoon before, and two others that announced hundreds during the night, more than a request can hold
- **WHEN** the sorting of the followed topics is asked
- **THEN** the request is within the limit and holds the article of the first source and the latest ones of the two others

#### Scenario: The likely next step of a follow is kept in a full request
- **GIVEN** a follow whose last step is titled « Les dockers de Lorme bloquent le port », general news with more articles than a request can hold, and an old article of one medium titled « Port de Lorme : les dockers lèvent le blocage »
- **WHEN** the sorting of the general news is asked
- **THEN** the request is within the limit and holds that article

### Requirement: An edition reads in six minutes at most
The titles shown and the sentences of an edition SHALL hold 1,380 words at most, an event without a title of its own being shown with the one of its first article, the next steps included: 6 minutes at the reading speed of RG-25. Beyond, the last sentences SHALL be removed, from the last event of the tech watch to the first of the general news, then from the last next step to the first, one at a time for each, never the first one of an event. An event of the general news SHALL hold 3 sentences at most, one of the tech watch 5, a next step as many as its section, disagreements included (RG-114, RG-129).

#### Scenario: An edition too long loses its last sentences
- **GIVEN** valid answers of 20 events that hold 1,500 words, and one of them with a sentence more than its section allows
- **WHEN** the edition is made
- **THEN** it holds 1,380 words at most, every event keeps its first sentence, and the sentences removed are the last ones of the last events

#### Scenario: The next steps are shortened last
- **GIVEN** valid answers of 12 events and 2 next steps, of three sentences each, that hold 1,450 words
- **WHEN** the edition is made
- **THEN** it holds 1,380 words at most, and both next steps keep their three sentences
