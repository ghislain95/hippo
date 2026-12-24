# Delta for edition-screen

## MODIFIED Requirements

### Requirement: The edition is scanned by its titles and has an end
Aujourd'hui SHALL show the edition shown (below): its title, then « N événements · M min · K non lues », N its events, next steps and dismissed ones included, K the unread, then « Tu suis » when it has one (below), « Actualités », « Ta veille », each with one line per event, laid on the page and separated by a hairline, in the order of the edition, then « C'est tout pour ce matin » and « Prochaine édition vers 6 h 15. ». A line SHALL show its overline, its title on three lines at most, the initials of three of its media and how many media tell it, or the name of the only one, « Gardée » and « Suivie », and a chevron; no sentence. The first event shown of « Actualités » SHALL lead: at the standard text sizes, a band of its own ink pattern above its title, and a larger title; the band SHALL be hidden from VoiceOver and ask nothing of the network (RG-97, RG-114, RG-122, RG-129).

#### Scenario: An edition is shown by its titles
- **GIVEN** an edition of 6 minutes with two general events, of three media and of one media named « Octet », and a tech event, none read
- **WHEN** Aujourd'hui is shown, the server not answering
- **THEN** « 3 événements · 6 min · 3 non lues », both sections, the three titles in order, « 3 médias », « Octet » and the end are visible, and no sentence is

#### Scenario: Two articles of one media count for one
- **GIVEN** an event of two articles of « Octet » and one of « La Dune »
- **WHEN** Aujourd'hui is shown
- **THEN** the line shows « 2 médias » and two initials

#### Scenario: The next steps come first and are counted
- **GIVEN** an edition with two general events, one tech event and one next step
- **WHEN** Aujourd'hui is shown
- **THEN** « 4 événements » is visible, and « Tu suis » with the next step comes before « Actualités »

#### Scenario: The unread are counted
- **GIVEN** an edition of nine events, two read and one dismissed
- **WHEN** Aujourd'hui is shown
- **THEN** « 9 événements · 5 min · 6 non lues » is visible

#### Scenario: The first event of Actualités leads
- **GIVEN** an edition with three general events and two tech events
- **WHEN** Aujourd'hui is shown, then the first general event is dismissed
- **THEN** only the first general event had a band and a larger title, then only the second has, and no image was asked

#### Scenario: The leading event has no band at the largest texts
- **GIVEN** an edition with two general events
- **WHEN** Aujourd'hui is shown at an accessibility text size
- **THEN** neither has a band, and both titles are whole

#### Scenario: A previous morning is laid out the same
- **GIVEN** the edition of 15 December, with two general events
- **WHEN** it is opened from « Matins précédents »
- **THEN** its first general event leads

### Requirement: A line tells whether its event is read
An unread event SHALL have a vermilion dot and its title in the colour of the text; a read one, no dot and a grey title, at the same place in the list, both in the title font. The state SHALL be the one the copy holds, with the marks still in the queue (RG-123).

#### Scenario: A read event keeps its place
- **GIVEN** an edition of three unread general events
- **WHEN** the second is marked read
- **THEN** the three lines are in the same order, the second without dot and with a grey title, the two others with their dot

#### Scenario: An event read on the other iPhone is read here
- **GIVEN** an edition shown with an unread event
- **WHEN** a refresh gives that event as read
- **THEN** its line has no dot, and the screen did not move
