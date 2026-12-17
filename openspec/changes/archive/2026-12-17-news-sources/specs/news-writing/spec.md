# news-writing Delta

## RENAMED Requirements

- FROM: `### Requirement: The editions cost one dollar a month at most`
- TO: `### Requirement: The editions cost 1.50 dollars a month at most`

## MODIFIED Requirements

### Requirement: A request stays under its size limit
A request SHALL hold 180,000 bytes at most, which keeps it under 100,000 tokens. When the articles of a section do not fit, the groups of the general news told by the most media SHALL be kept first, then the most recent. Those of the followed topics SHALL be kept in this order: the groups that hold a new article, the most media, then each source in its turn from its latest article, so that no source is left out because others publish more. The log SHALL give the number of articles left out (RG-81, RG-121).

#### Scenario: Too many articles keep the most covered, then the latest
- **GIVEN** general news with more articles than a request can hold, whose oldest event is told by three media
- **WHEN** the edition is made
- **THEN** the sorting request is within the limit, holds that event and the latest articles, not the oldest lone ones, and the log gives how many were left out

#### Scenario: A source that publishes little is not left out of a full request
- **GIVEN** a source that announced one article the afternoon before, and two others that announced hundreds during the night, more than a request can hold
- **WHEN** the sorting of the followed topics is asked
- **THEN** the request is within the limit and holds the article of the first source and the latest ones of the two others

### Requirement: The tech watch holds what is relevant to a followed topic
With the AI, the tech watch SHALL hold only the events that the answer ties to a followed topic, the most relevant first, 2 at most for each topic and 10 in all. The topics SHALL be those the user follows when the try starts, with their names and words; the topic of an event SHALL not depend on the source of its articles. It SHALL not be filled with anything else. The events chosen for the general news of the day SHALL be given to its sorting as already told (RG-118, RG-126).

#### Scenario: A topic holds two events at most
- **GIVEN** an answer that ranks four events of one topic, then one of another
- **WHEN** the edition is made
- **THEN** the tech watch holds the first two, then the one of the other topic, each with its topic, in the order of the answer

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
- **GIVEN** seven followed topics and an answer that ties two events to each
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

### Requirement: The editions cost 1.50 dollars a month at most
Before each request leaves, its highest possible cost SHALL be added to what the editions already cost in the Paris calendar month, and to the month's spend. Above 1.50 $ for the first or `MONTHLY_BUDGET_USD` for the second, the request SHALL not leave, and the edition SHALL be made as for an unusable answer. Otherwise that cost SHALL be recorded before the request leaves, then replaced by the real one, with its tokens, once the answer came; it becomes zero when the service refused the request. The model and its prices SHALL be those of the editions, whatever the model of the captures (RG-80, RG-81, RG-90, RG-121).

#### Scenario: Each call records its tokens and its cost
- **GIVEN** a day whose four requests are answered
- **WHEN** the edition is made
- **THEN** four calls are recorded for the user with the tokens of their answers, and each cost is 0.10 $ per million input tokens plus 0.50 $ per million output tokens

#### Scenario: A call without an answer keeps its highest cost
- **GIVEN** an AI service that cuts the connection once it has received the request
- **WHEN** the try ends
- **THEN** the recorded cost of the call is its highest possible one, and the statistics of the month count it

#### Scenario: An answer without its tokens keeps its highest cost
- **GIVEN** an AI service that answers without saying how many tokens it read or wrote
- **WHEN** the edition is made
- **THEN** the answer is used, the recorded cost of the call is its highest possible one, and the call counts among the three of the day

#### Scenario: A refused call costs nothing
- **GIVEN** an AI service that answers `429`
- **WHEN** the try ends
- **THEN** the recorded cost of the call is zero

#### Scenario: The cap of the editions is never passed
- **GIVEN** editions that cost 1.499 $ this month, and a budget far from reached
- **WHEN** the edition is made
- **THEN** the AI service receives nothing, and the edition is made without it

#### Scenario: The monthly budget stops the editions too
- **GIVEN** a budget of 5 $, captures that cost 4.999 $ this month and no edition yet
- **WHEN** the edition is made
- **THEN** the AI service receives nothing, and the edition is made without it

#### Scenario: A new month starts again from zero
- **GIVEN** editions that cost 1.50 $ in January, in Paris time
- **WHEN** the edition of 1 February is made
- **THEN** it is told by the AI

#### Scenario: The editions ignore the model of the captures
- **GIVEN** a service whose `ANALYSIS_MODEL` is another model with higher prices
- **WHEN** the edition is made
- **THEN** its requests name Claude Haiku 5.5, and their cost follows its prices
