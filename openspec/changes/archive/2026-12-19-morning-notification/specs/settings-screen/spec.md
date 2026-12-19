## MODIFIED Requirements

### Requirement: Réglages shows its sections in order
Réglages SHALL show, top to bottom: the budget alert when the budget is reached, then the sections « Serveur », « Analyse », « Ta veille », « Gestes de l'édition », « Notification du matin », « Échecs », « Apparence », « Export » and « Application » (the version) (RG-81, RG-82, RG-126, RG-134, RG-135).

#### Scenario: Sections are shown in order
- **GIVEN** statistics with the budget not reached
- **WHEN** Réglages is shown
- **THEN** the section titles read « Serveur », « Analyse », « Ta veille », « Gestes de l'édition », « Notification du matin », « Échecs », « Apparence », « Export », « Application », in that order

#### Scenario: Réglages opens the page of the watch
- **GIVEN** Réglages opened from the Bibliothèque
- **WHEN** « Thèmes et sources » is pressed under « Ta veille »
- **THEN** Réglages is closed, and the page « Ta veille » is open in Aujourd'hui, with Aujourd'hui behind it

## ADDED Requirements

### Requirement: Réglages turns the morning notification on and off
The section « Notification du matin » SHALL show a switch « Prévenir quand l'édition est prête », on when the choice is on and iOS allows the notifications, and a footnote that says it comes once a day at its hour, with numbers and never titles, and that iOS does not promise the edition is on the iPhone before. Turning it on or off SHALL keep the choice at once, online or not (RG-135).

#### Scenario: The switch turns the notification off
- **GIVEN** the choice on, iOS allowing
- **WHEN** the switch « Prévenir quand l'édition est prête » is turned off
- **THEN** the switch reads off, the choice kept is off, and no notification of the app is planned

#### Scenario: The switch turns the notification on again
- **GIVEN** the choice off, iOS allowing
- **WHEN** the switch is turned on
- **THEN** the switch reads on, and the notifications are planned at the hour kept

#### Scenario: The switch works offline
- **GIVEN** the choice on, the sync state « Hors ligne »
- **WHEN** the switch is turned off
- **THEN** the switch reads off, and no notification of the app is planned

### Requirement: Réglages chooses the hour of the notification
While the choice is on, the section SHALL show « Heure » with the hour kept (« 7:00 »); pressing it SHALL open a sheet of the half-hours from 5:30 to 11:00, the hour kept marked; choosing one SHALL keep it, plan the notifications at it, and close the sheet. While the choice is off, « Heure » SHALL not be shown (RG-135).

#### Scenario: Choosing an hour plans at that hour
- **GIVEN** the choice on at 7:00
- **WHEN** « Heure » is pressed and « 8:30 » chosen
- **THEN** the sheet is closed, « Heure » reads « 8:30 », and the notifications are planned at 8:30

#### Scenario: The sheet offers the half-hours
- **GIVEN** the choice on at 7:00
- **WHEN** « Heure » is pressed
- **THEN** the sheet lists « 5:30 » to « 11:00 », twelve hours, « 7:00 » marked as selected

#### Scenario: Off hides the hour
- **GIVEN** the choice off
- **WHEN** Réglages is shown
- **THEN** « Heure » is not shown

### Requirement: Réglages says when iOS refuses the notifications
When iOS does not allow Hippo's notifications, the switch SHALL read off and be disabled, and the section SHALL show « Les notifications de Hippo sont coupées dans les Réglages de l'iPhone. » and a line « Autoriser dans les Réglages d'iOS » that opens the page of Hippo in the iOS Settings. Coming back to the app SHALL read the permission again (RG-135).

#### Scenario: A refused permission is said with a way to the iOS Settings
- **GIVEN** Hippo's notifications refused in iOS
- **WHEN** Réglages is shown
- **THEN** the switch reads off and disabled, the refusal is said, and pressing « Autoriser dans les Réglages d'iOS » opens the iOS Settings

#### Scenario: A permission given in iOS is seen on return
- **GIVEN** Réglages showing the refusal
- **WHEN** the notifications are allowed in iOS and the app comes back to the foreground
- **THEN** the switch reads on, and the refusal is no longer said
