# morning-notification Specification

## Purpose
Describes the morning notification of the iPhone: a local notification, at the hour each iPhone chooses, that says whether the edition of the day is there and how long it reads, planned from the app's local copy, kept up to date by a background task when iOS allows it, without any push service (RG-117, RG-135, ADR-0013).

Terms used below: **the copy** is the app's local copy (`offline-cache`); **today's edition** is the edition of the current day of Paris (`edition-screen`); **the choice** is this iPhone's setting, on or off and the hour; **planned** means handed to iOS to be shown at a date. Every scenario runs in jest on a real SQLite copy filled by a fake server; iOS notifications, the permission and the background tasks are replaced by fakes that record what they are asked.

## Requirements

### Requirement: A notification is planned for each of the next mornings
While the choice is on and iOS allows the notifications, the app SHALL plan one notification at the chosen hour, in the iPhone's local time, for today when that hour is still ahead and for each of the six following days, and none other of its own (RG-135).

#### Scenario: Seven mornings are planned at the chosen hour
- **GIVEN** the choice on at 7:30, iOS allowing, and the time 21:00 on 19 December
- **WHEN** the notifications are planned
- **THEN** six notifications are planned, at 7:30 on 20 to 25 December

#### Scenario: Today is planned while its hour is ahead
- **GIVEN** the choice on at 7:00, iOS allowing, no edition of the day in the copy, and the time 6:10 on 19 December
- **WHEN** the notifications are planned
- **THEN** seven notifications are planned, at 7:00 on 19 to 25 December

#### Scenario: A change of hour keeps the local hour
- **GIVEN** the choice on at 7:00, the time 20:00 on 24 March 2027, and summer time starting on 28 March
- **WHEN** the notifications are planned
- **THEN** the notification of 29 March is planned at 7:00 local time

### Requirement: Each planning replaces the previous one
Each planning SHALL hand iOS each notification under the identifier of its day, which replaces the one planned before, then remove the other notifications the app planned; a notification less than a minute ahead SHALL not be planned, and one that iOS refuses SHALL not stop the others. Plannings asked while one runs SHALL run one after the other, the last one last (RG-135).

#### Scenario: A second planning leaves only its own notifications
- **GIVEN** six notifications planned at 7:00, the time 21:00
- **WHEN** the hour becomes 8:00 and the notifications are planned again
- **THEN** six notifications are planned, all at 8:00, and none at 7:00

#### Scenario: A notification iOS refuses does not stop the others
- **GIVEN** six notifications planned at 7:00, and iOS refusing the one of 22 December
- **WHEN** the hour becomes 8:00 and the notifications are planned again
- **THEN** the five others are planned at 8:00, and none is left for 22 December

#### Scenario: A morning less than a minute ahead is not planned
- **GIVEN** the choice on at 7:00
- **WHEN** the notifications are planned at 6:59:30
- **THEN** the first notification planned is the one of the next day

#### Scenario: Two plannings at once end with the latest choice
- **GIVEN** a planning running for 7:00
- **WHEN** a planning for 9:00 is asked before it ends
- **THEN** once both have ended, the planned notifications are all at 9:00

### Requirement: The notification tells the numbers of an edition the iPhone holds
When the copy holds today's edition, not finished, with at least one event, today's notification SHALL say « Ton édition est prête » and « N événements · M min », M as the edition tells its reading time, and only « N événements » when it tells none (RG-122, RG-135).

#### Scenario: An edition held gives its numbers
- **GIVEN** today's edition in the copy, with 9 events and a reading time of 5 minutes, not finished, and the hour ahead
- **WHEN** the notifications are planned
- **THEN** today's notification has the title « Ton édition est prête » and the text « 9 événements · 5 min »

#### Scenario: An edition without reading time gives the events alone
- **GIVEN** today's edition in the copy, with 1 event and no reading time
- **WHEN** the notifications are planned
- **THEN** today's notification has the text « 1 événement »

### Requirement: The notification of an empty edition says why it is empty
When the copy holds today's edition without any event, today's notification SHALL say « Ton édition est prête » and what the edition says: « Les sources n'ont pas pu être lues. » when its sources could not be read, « Un jour calme : rien à raconter. » otherwise (RG-114, RG-135).

#### Scenario: A calm day says so
- **GIVEN** today's edition in the copy, without event, its sources read
- **WHEN** the notifications are planned
- **THEN** today's notification has the text « Un jour calme : rien à raconter. »

#### Scenario: Sources that could not be read say so
- **GIVEN** today's edition in the copy, without event, its sources not read
- **WHEN** the notifications are planned
- **THEN** today's notification has the text « Les sources n'ont pas pu être lues. »

### Requirement: A notification without the edition promises nothing
A notification of a day whose edition the copy does not hold SHALL say « L'édition du matin » and « Ouvre Hippo pour la recevoir. », and nothing of its events (RG-135).

#### Scenario: The next days promise nothing
- **GIVEN** today's edition in the copy with 9 events, and the hour ahead
- **WHEN** the notifications are planned
- **THEN** the notifications of the six following days have the title « L'édition du matin » and the text « Ouvre Hippo pour la recevoir. »

#### Scenario: Today without its edition promises nothing
- **GIVEN** only yesterday's edition in the copy, and today's hour ahead
- **WHEN** the notifications are planned
- **THEN** today's notification has the title « L'édition du matin » and the text « Ouvre Hippo pour la recevoir. »

### Requirement: A finished edition has no notification
When the edition of a morning is finished in the copy (RG-123), no notification SHALL be planned for that morning; an edition finished on another iPhone counts once this iPhone has synced (RG-135).

#### Scenario: Finishing before the hour drops today's notification
- **GIVEN** today's notification planned at 8:00 with the numbers of its edition
- **WHEN** « J'ai terminé » is pressed at 7:40
- **THEN** no notification is planned for today, and the six following days still are

#### Scenario: A planning at 0:30 keeps the morning after yesterday's finished edition
- **GIVEN** yesterday's edition finished in the copy, and the time 0:30
- **WHEN** the notifications are planned
- **THEN** today's notification at 7:00 is planned, and promises nothing

### Requirement: The notification shows no title of the edition
No planned notification SHALL hold a title, a sentence, a medium, a topic or a link of an edition or of an item: only the texts above and numbers (RG-12, RG-135).

#### Scenario: A held edition gives no title
- **GIVEN** today's edition in the copy, its events titled « Un titre bien reconnaissable » by « Un média reconnaissable », in the topic « Un thème reconnaissable »
- **WHEN** the notifications are planned
- **THEN** no planned notification holds « reconnaissable »

### Requirement: The notifications follow the copy and the choice
The app SHALL plan the notifications again at its launch, each time it comes back to the foreground, after each change of the copy, after each change of the choice, and at the end of each background task (RG-135).

#### Scenario: An edition that arrives updates today's notification
- **GIVEN** the app open at 6:20, today's notification planned without numbers
- **WHEN** a sync brings today's edition, with 4 events and 2 minutes
- **THEN** today's notification has the text « 4 événements · 2 min »

### Requirement: Nothing is planned when the notification is off or refused
When the choice is off, or iOS does not allow Hippo's notifications, the app SHALL remove every notification it planned and plan none (RG-135).

#### Scenario: Turning the notification off removes them all
- **GIVEN** seven notifications planned
- **WHEN** the choice is turned off
- **THEN** no notification of the app is planned

#### Scenario: A permission refused in iOS plans nothing
- **GIVEN** the choice on, and Hippo's notifications refused in the iOS Settings
- **WHEN** the app comes back to the foreground
- **THEN** no notification of the app is planned

### Requirement: The permission is asked at the first launch
At a launch where iOS has never been asked for Hippo's notifications, the app SHALL ask iOS once, for alerts and sounds, without a badge, while it is shown: an app that iOS started in the background SHALL ask when it first comes to the foreground. It SHALL never ask again at a later launch (RG-135).

#### Scenario: The first launch asks
- **GIVEN** iOS never asked for Hippo's notifications
- **WHEN** the app is launched
- **THEN** iOS is asked once for the permission, and the notifications are planned once it is given

#### Scenario: An app started in the background asks at its first opening
- **GIVEN** iOS never asked for Hippo's notifications, and the app started by iOS in the background
- **WHEN** the app comes to the foreground
- **THEN** iOS is asked once, and the notifications are planned

#### Scenario: A later launch does not ask
- **GIVEN** Hippo's notifications refused in iOS
- **WHEN** the app is launched
- **THEN** iOS is not asked for the permission

### Requirement: The choice belongs to the iPhone
The choice SHALL be kept on the iPhone, outside the copy, so that erasing or replacing the copy keeps it; it SHALL never be sent to the server. Without a choice kept, or with one that does not parse or names an hour not offered, the choice SHALL be on, at 7:00. When the file of the choice cannot be read, the notifications planned SHALL stay as they were (RG-92, RG-135).

#### Scenario: Without a kept choice the notification is on at 7:00
- **GIVEN** no choice kept on the iPhone, and iOS allowing
- **WHEN** the notifications are planned
- **THEN** they are planned at 7:00

#### Scenario: A kept choice survives a new copy
- **GIVEN** the choice kept on at 8:30
- **WHEN** the copy is erased and filled again
- **THEN** the notifications are planned at 8:30

#### Scenario: A file that cannot be read keeps what was planned
- **GIVEN** six notifications planned at 8:00
- **WHEN** the file of the choice cannot be read and the notifications are planned again
- **THEN** the six notifications at 8:00 are still planned

### Requirement: A background task looks for the edition
While the choice is on and iOS allows the notifications, the app SHALL ask iOS for a background task, and the notifications SHALL be planned even when iOS refuses it; when iOS runs it, the app SHALL sync the copy, editions included, then plan the notifications. With the choice off, the task SHALL be withdrawn. The task SHALL write no log (RG-135, ADR-0027).

#### Scenario: The background task brings the numbers
- **GIVEN** the app in the background, the choice on at 7:00, today's notification planned without numbers, and the server holding today's edition with 6 events and 4 minutes
- **WHEN** iOS runs the background task at 5:50
- **THEN** today's edition is in the copy, and today's notification has the text « 6 événements · 4 min »

#### Scenario: A background task without network keeps the notification
- **GIVEN** today's notification planned without numbers, and the server unreachable
- **WHEN** iOS runs the background task
- **THEN** the task ends without failing, and today's notification is still planned, without numbers

#### Scenario: iOS refusing the task never stops the notifications
- **GIVEN** the choice on, and background tasks unavailable on the iPhone
- **WHEN** the notifications are planned
- **THEN** they are planned, and no task is asked of iOS

#### Scenario: Turning the notification off withdraws the task
- **GIVEN** the background task asked of iOS
- **WHEN** the choice is turned off
- **THEN** the task is withdrawn

### Requirement: Touching the notification opens Aujourd'hui
Touching a notification of the app SHALL open the app on Aujourd'hui, whatever screen was open (RG-122, RG-135).

#### Scenario: A touch from the Bibliothèque opens Aujourd'hui
- **GIVEN** the app open on the Bibliothèque
- **WHEN** the morning notification is touched
- **THEN** Aujourd'hui is shown

#### Scenario: A touch while Réglages is open shows Aujourd'hui
- **GIVEN** Réglages open above the tabs
- **WHEN** the morning notification is touched
- **THEN** Réglages is closed, and Aujourd'hui is shown
