## MODIFIED Requirements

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

## ADDED Requirements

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
