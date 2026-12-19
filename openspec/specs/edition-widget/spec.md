# edition-widget Specification

## Purpose
Shows the morning edition on the iPhone's home screen (RG-135, ADR-0049): which edition and what of it the small and medium widgets show, their texts for each state, where a tap leads, how the widget reads the server itself without App Group and keeps its last answer, its refresh schedule and the reload asked by the app. Every scenario is pure logic run by `swift test`, but the reload, run by jest; what only a device can show is in the design of the change.

## Requirements

### Requirement: The widget is an extension without any shared capability
The widget SHALL be an iOS widget extension offered in the small and medium home-screen sizes only. Its configuration SHALL grant no entitlement: no App Group, no shared keychain; and it SHALL allow plain HTTP for local addresses only, like the share extension (RG-135, ADR-0013, ADR-0014, ADR-0049).

#### Scenario: Versioned configuration of the widget target
- **GIVEN** the widget's target configuration and its versioned `Info.plist`
- **WHEN** they are read
- **THEN** the configuration defines no entitlements
- **AND** the extension point is `com.apple.widgetkit-extension`
- **AND** the only transport security key is the one allowing local networking

### Requirement: The widget shows the edition Aujourd'hui would show
From the list of editions, the widget SHALL show the edition of the day in Paris when the server holds it, else the one of the day before; with neither, it SHALL show that there is no edition. While it shows the day before's, from 05:00 in Paris it SHALL add « Celle du jour n'est pas encore là » until noon and « Pas d'édition aujourd'hui » from noon (RG-122, RG-124, RG-135).

#### Scenario: The edition of the day is shown
- **GIVEN** the editions of 2026-12-19 and 2026-12-18
- **WHEN** the widget is drawn on 2026-12-19 at 07:00 in Paris
- **THEN** it shows the edition of 2026-12-19 with no awaited line

#### Scenario: Yesterday's edition before 05:00 says nothing of today's
- **GIVEN** the edition of 2026-12-18 only
- **WHEN** the widget is drawn on 2026-12-19 at 04:59 in Paris
- **THEN** it shows the edition of 2026-12-18 with no awaited line

#### Scenario: Yesterday's edition in the morning says today's is not there yet
- **GIVEN** the edition of 2026-12-18 only
- **WHEN** the widget is drawn on 2026-12-19 at 05:00 in Paris
- **THEN** it shows the edition of 2026-12-18 with « Celle du jour n'est pas encore là »

#### Scenario: Yesterday's edition after noon says there is none today
- **GIVEN** the edition of 2026-12-18 only
- **WHEN** the widget is drawn on 2026-12-19 at 12:00 in Paris
- **THEN** it shows the edition of 2026-12-18 with « Pas d'édition aujourd'hui »

#### Scenario: An older edition is not shown
- **GIVEN** the edition of 2026-12-17 only
- **WHEN** the widget is drawn on 2026-12-19 at 08:00 in Paris
- **THEN** it shows that there is no edition

#### Scenario: The day turns at midnight in Paris, not in UTC
- **GIVEN** the editions of 2026-12-19 and 2026-12-18
- **WHEN** the widget is drawn on 2026-12-18 at 23:30 UTC, 00:30 on 2026-12-19 in Paris
- **THEN** it shows the edition of 2026-12-19

### Requirement: The widget counts the unread events and lists the first three
An event SHALL count as unread when its state says neither read nor dismissed. The widget SHALL count the unread events of the edition shown, and list the first three of them in the order of the edition: « Tu suis », then the general news, then the tech watch, those folded under « Voir les autres » included. Each listed event SHALL carry an overline: « Tu suis » for a next step of a followed event, « Majeur » or « Important » for an event of the general news of that importance, the topic for an event of the tech watch, none otherwise (RG-122, RG-123, RG-133, RG-135).

#### Scenario: Read and dismissed events are not unread
- **GIVEN** an edition of five events, one read, one dismissed and three neither
- **WHEN** the widget reads it
- **THEN** it counts 3 unread events

#### Scenario: The first three unread, in the order of the edition
- **GIVEN** an edition with one followed event, read, three general events, the first dismissed, and two tech events
- **WHEN** the widget lists its unread events
- **THEN** it lists the second and third general events, then the first tech event

#### Scenario: Fewer than three unread
- **GIVEN** an edition with one unread event
- **WHEN** the widget lists its unread events
- **THEN** it lists that one event only

#### Scenario: Overlines of the listed events
- **GIVEN** a next step of a followed event, a major general event, an important general event, a notable general event and a tech event of the topic « Swift »
- **WHEN** the widget gives their overlines
- **THEN** they are « Tu suis », « Majeur », « Important », none and « Swift »

#### Scenario: An event without state is unread
- **GIVEN** an edition whose state list omits one of its events
- **WHEN** the widget reads it
- **THEN** that event counts as unread

### Requirement: Each state of the widget has its text
The small widget SHALL show its label, then « Tout est lu » when the edition has events and none unread, else the number of unread events with « non lue » or « non lues »; then a foot with the reading minutes and the number of events of the edition, dismissed ones included (« 6 min · 9 événements »), the minutes left out when the server gives none. The medium widget SHALL show the same label, the number of unread events and the minutes in its header, and the listed events, or « Tout est lu. Rien de nouveau avant demain matin. » when none is unread, only « Tout est lu. » over the edition of the day before, since the day's may still come. The label SHALL be « Édition du jour » for the edition of the day and « Édition d'hier » for the one of the day before; the medium widget names the day of the edition of the day, « Édition du 19 décembre ». An edition without events SHALL say « Un jour calme : rien à raconter. », or « Les sources n'ont pas pu être lues. » when its sources failed. Without edition the widget SHALL say « Pas d'édition » (RG-114, RG-122, RG-135).

#### Scenario: Unread count, minutes and events
- **GIVEN** the edition of the day with 9 events, 5 unread, read in 6 minutes
- **WHEN** the small widget is described
- **THEN** it reads « Édition du jour », « 5 », « non lues », « 6 min · 9 événements »

#### Scenario: One unread event
- **GIVEN** the edition of the day with 1 unread event out of 1
- **WHEN** the small widget is described
- **THEN** it reads « 1 », « non lue », « 1 événement »

#### Scenario: Nothing left to read
- **GIVEN** the edition of the day with 9 events, all read or dismissed
- **WHEN** the small and medium widgets are described
- **THEN** the small one reads « Tout est lu » and « 9 événements »
- **AND** the medium one reads « Tout est lu. Rien de nouveau avant demain matin. »

#### Scenario: Nothing left to read in yesterday's edition says nothing of tomorrow
- **GIVEN** yesterday's edition with every event read
- **WHEN** the medium widget is described in the morning
- **THEN** it reads « Tout est lu. »

#### Scenario: Empty list without its edition says it has no event
- **GIVEN** a list whose edition of the day has no event, the edition itself not received
- **WHEN** the small and medium widgets are described
- **THEN** both say « Aucun événement »

#### Scenario: No reading time
- **GIVEN** an edition with events whose reading minutes are null
- **WHEN** its foot is written
- **THEN** it holds the number of events only

#### Scenario: The medium header names the day
- **GIVEN** the edition of the day of 2026-12-01 with 2 unread events read in 4 minutes
- **WHEN** the medium widget is described
- **THEN** its label reads « Édition du 1er décembre » and its header « 2 non lues · 4 min »

#### Scenario: Empty edition, calm day or failed sources
- **GIVEN** an edition without events, its sources read, and another whose sources failed
- **WHEN** each is described
- **THEN** the first says « Un jour calme : rien à raconter. » and the second « Les sources n'ont pas pu être lues. »

#### Scenario: No edition
- **GIVEN** a list of editions without the day's nor the day before's
- **WHEN** the widget is described
- **THEN** it says « Pas d'édition »

### Requirement: A tap opens the event or Aujourd'hui
A tap on a listed event SHALL open the app on the screen of that event, which marks it read; a tap anywhere else on the widget SHALL open the app on Aujourd'hui (RG-123, RG-135).

#### Scenario: Link of an event
- **GIVEN** the event 42 of the edition of 2026-12-19
- **WHEN** its link is built
- **THEN** it opens the route of the screen of the event 42 of the edition of 2026-12-19

#### Scenario: Link of the widget
- **WHEN** the link of the widget itself is built
- **THEN** it opens the route of Aujourd'hui

### Requirement: The widget reads the server itself and keeps its last answer
The widget SHALL ask `GET /api/editions` with the build-time bearer token, then `GET /api/editions/{date}` for the edition it shows only when it does not already hold that day with the same `made_at`; it SHALL take the read and dismissed states from the list. It SHALL keep what it last received in its own container and draw from it when the server cannot be reached (no network, timeout, an answer other than 200 or 401, a body it cannot read), with « il y a N min », « il y a N h » or « il y a N j » since it was received; before any answer it SHALL say « Serveur injoignable ». A `401` SHALL show « Accès refusé » and keep nothing new. It SHALL never ask anything else of the server (RG-90, RG-135, ADR-0014, ADR-0049).

#### Scenario: The edition is asked only when it is not held
- **GIVEN** a held edition of 2026-12-19 made at `2026-12-19T05:12:00Z`
- **WHEN** the list gives 2026-12-19 made at the same time, then at `2026-12-19T09:00:00Z`
- **THEN** the first list asks no edition and the second asks the edition of 2026-12-19

#### Scenario: States come from the list
- **GIVEN** a held edition whose event 3 was unread
- **WHEN** a new list says the event 3 is read
- **THEN** the widget counts it read without asking the edition again

#### Scenario: Requests carry the token and the server URL
- **WHEN** the widget builds its requests
- **THEN** they are `GET <server>/api/editions` and `GET <server>/api/editions/<date>` with `Authorization: Bearer <token>`

#### Scenario: Unreachable server keeps the last state with its age
- **GIVEN** a state received at 08:00
- **WHEN** the server cannot be reached at 10:05
- **THEN** the widget draws that state with « il y a 2 h »

#### Scenario: Unreachable server before any answer
- **GIVEN** nothing ever received
- **WHEN** the server cannot be reached
- **THEN** the widget says « Serveur injoignable »

#### Scenario: Refused token
- **WHEN** the server answers `401`
- **THEN** the widget says « Accès refusé » and keeps what it held unchanged

#### Scenario: What is kept survives a new process
- **GIVEN** a state saved in the widget's container
- **WHEN** it is loaded again
- **THEN** the same state comes back, and a file that cannot be read comes back as nothing

#### Scenario: Decoded members exist in the contract
- **GIVEN** the bundled contract
- **WHEN** the members the widget decodes from `EditionList`, `EditionHead`, `Edition`, `EditionStory`, `EditionFollow` and `EditionStoryState` are checked
- **THEN** each of them is a property of its schema

### Requirement: The widget refreshes on a schedule and when the app leaves
After each timeline, the widget SHALL ask the next one 30 minutes later from 05:00 to noon in Paris, else 2 hours later but no later than the next 05:00. The app SHALL ask the widget to reload each time it goes to the background (RG-135, ADR-0049).

#### Scenario: Every 30 minutes in the morning
- **WHEN** a timeline is made at 05:00, then at 11:59, in Paris
- **THEN** the next is asked at 05:30, then at 12:29

#### Scenario: Every 2 hours otherwise
- **WHEN** a timeline is made at 12:00 in Paris
- **THEN** the next is asked at 14:00

#### Scenario: Not later than 05:00
- **WHEN** a timeline is made at 03:30 in Paris
- **THEN** the next is asked at 05:00

#### Scenario: The app asks a reload when it goes to the background
- **GIVEN** the app in the foreground
- **WHEN** it goes to the background
- **THEN** it asks the widgets to reload once
