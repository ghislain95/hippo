# settings-screen Specification

## Purpose
Describes Réglages beyond the server and the copy: the theme choice, the text size line, the nightly queue and the cost of the month read from the server, the budget alert, the failed items with « Relancer », the way into « Ta veille », the swipe settings of the edition and of « À lire », the morning notification of the iPhone, and the Markdown export, as the user sees them (RG-14, RG-35, RG-81, RG-82, RG-91, RG-92, RG-134, RG-135, RG-137).

Terms used below: **the statistics** are the answer of `GET /api/stats`; **the copy** is the app's local copy (`offline-cache`); **offline** means the sync state says « Hors ligne ». Every scenario runs in jest on a real SQLite copy filled by fake sync pages, with a fake server; the native download, the share sheet and the appearance are replaced by fakes that record what they are asked.

## Requirements

### Requirement: Réglages shows its sections in order
Réglages SHALL show, top to bottom: the budget alert when the budget is reached; the state of the copy (`app-shell`); the cost of the month and the queue of the night; then « Le matin » (the notification of the edition, its hour under it while it is on, « Thèmes et sources »), « Gestes » (those of the edition, those of « À lire », each unfolding its two sides), « Échecs », « Apparence » (the theme, the text size) and « Application » (the export, « Le serveur », the version). Each row that sets or opens something SHALL have its icon, silent to VoiceOver. What a row unfolds SHALL be folded when Réglages opens (RG-81, RG-82, RG-126, RG-134, RG-135, RG-137).

#### Scenario: Sections are shown in order
- **GIVEN** statistics with the budget not reached
- **WHEN** Réglages is shown
- **THEN** the state of the copy, the cost of the month and the queue of the night come first, then the section titles read « Le matin », « Gestes », « Échecs », « Apparence », « Application », in that order

#### Scenario: Réglages opens the page of the watch
- **GIVEN** Réglages opened from the Bibliothèque
- **WHEN** « Thèmes et sources » is pressed under « Le matin »
- **THEN** Réglages is closed, and the page « Ta veille » is open in Aujourd'hui, with Aujourd'hui behind it

#### Scenario: No line of Réglages is lost
- **WHEN** Réglages is shown, then « Gestes de l'édition », « Gestes de « À lire » » and « Le serveur » are unfolded
- **THEN** the four sides of the gestures with their actions, the state of the server, the last sync, the number of items, the theme, the text size, the export and the version are all there

### Requirement: The theme can be forced
Réglages SHALL offer « Automatique », « Clair » and « Sombre », one selected. « Clair » and « Sombre » SHALL apply at once to every screen, whatever the iOS appearance; « Automatique » SHALL follow iOS. Nothing is sent to the server.

#### Scenario: Forcing the dark theme over a light iOS
- **GIVEN** iOS in light appearance and « Automatique » selected
- **WHEN** « Sombre » is pressed
- **THEN** « Sombre » is selected, the app's appearance is set to dark, and Réglages uses the dark tokens

#### Scenario: Forcing the light theme over a dark iOS
- **GIVEN** iOS in dark appearance
- **WHEN** « Clair » is pressed
- **THEN** the app's appearance is set to light and Réglages uses the light tokens

#### Scenario: Automatique follows iOS again
- **GIVEN** « Sombre » selected and iOS in light appearance
- **WHEN** « Automatique » is pressed
- **THEN** the app's appearance override is removed and Réglages uses the light tokens

### Requirement: The theme choice is kept across launches
The theme choice SHALL be kept on the iPhone outside the local copy, so that erasing the copy keeps it, and applied before the first screen at the next launch. A choice that cannot be read SHALL count as « Automatique ».

#### Scenario: The choice survives a relaunch
- **GIVEN** « Sombre » chosen
- **WHEN** the app is launched again
- **THEN** the appearance is set to dark before Aujourd'hui is shown, and Réglages shows « Sombre » selected

#### Scenario: An unreadable choice is Automatique
- **GIVEN** a stored choice that cannot be read
- **WHEN** the app is launched
- **THEN** no appearance is forced and Réglages shows « Automatique » selected

### Requirement: The text size follows iOS
Réglages SHALL say « Taille du texte » with « Suit le réglage d'iOS », and SHALL offer no text size of its own.

#### Scenario: Réglages says the text size follows iOS
- **WHEN** Réglages is shown
- **THEN** « Taille du texte » and « Suit le réglage d'iOS » are visible, and no control sets a text size

### Requirement: Réglages shows the nightly queue and the cost of the month
Each time Réglages opens it SHALL read the statistics, then show two tanks of water: the cost of the month rounded to the cent, « sur » the budget, its level being their ratio, at most full; and `queue_size`, « à ranger cette nuit », its level higher when there are more. Each SHALL be read by VoiceOver as one element, « Coût du mois » and « File de la nuit » with their values (RG-82).

#### Scenario: Queue and cost are shown
- **GIVEN** statistics with `queue_size` 7, `month_cost_usd` 1.2391 and `monthly_budget_usd` 5
- **WHEN** Réglages is shown
- **THEN** « 1,24 $ », « sur 5 $ ce mois-ci », « 7 » and « à ranger cette nuit » are visible, and the level of the cost reads 25 %

#### Scenario: One item in the queue
- **GIVEN** statistics with `queue_size` 1
- **WHEN** Réglages is shown
- **THEN** the tank reads « File de la nuit : 1 élément »

#### Scenario: The statistics are read at each opening
- **GIVEN** the app started, its statistics read once by Aujourd'hui
- **WHEN** Réglages is shown, closed, then shown again
- **THEN** one more statistics request is sent at each opening, each with the token

#### Scenario: A cost over the budget fills the gauge
- **GIVEN** statistics with `month_cost_usd` 5.02 and `monthly_budget_usd` 5
- **WHEN** Réglages is shown
- **THEN** « 5,02 $ » and « sur 5 $ ce mois-ci » are visible and the level reads 100 %

### Requirement: Without an answer, Réglages shows the last statistics of the session
When the statistics are not answered (no network, an error, or 10 seconds without answer), Réglages SHALL show the last answer received since launch with its age; without one, it SHALL say « Disponible avec le réseau » instead of the queue and the cost. Nothing is kept across launches.

#### Scenario: Offline after an answer shows it dated
- **GIVEN** statistics answered 12 minutes ago, then a server that does not answer
- **WHEN** Réglages is shown again
- **THEN** the earlier queue and cost are visible with « Chiffres lus il y a 12 min. »

#### Scenario: Offline without an answer since launch
- **GIVEN** a server that does not answer since launch
- **WHEN** Réglages is shown
- **THEN** « Disponible avec le réseau » is visible and no cost is shown

#### Scenario: A statistics request without answer is cancelled
- **GIVEN** a server that does not answer the statistics
- **WHEN** Réglages has been shown for 10 seconds
- **THEN** the request is cancelled and « Disponible avec le réseau » is visible

### Requirement: Réglages alerts when the budget is reached
When the last statistics say `budget_reached`, Réglages SHALL head with an alert « Budget du mois atteint » saying « Plus aucune analyse jusqu'au 1er <next month>. Les éléments restent dans la file. », the next month taken in Paris time (RG-81).

#### Scenario: The budget reached is alerted
- **GIVEN** statistics with `budget_reached` true, on 7 December in Paris
- **WHEN** Réglages is shown
- **THEN** the first element is an alert « Budget du mois atteint » with « Plus aucune analyse jusqu'au 1er janvier. Les éléments restent dans la file. »

#### Scenario: No alert under the budget
- **GIVEN** statistics with `budget_reached` false
- **WHEN** Réglages is shown
- **THEN** no « Budget du mois atteint » is shown

#### Scenario: The next month follows Paris time
- **GIVEN** statistics with `budget_reached` true, on 31 January at 23:30 UTC (1 February in Paris)
- **WHEN** Réglages is shown
- **THEN** « jusqu'au 1er mars » is visible

#### Scenario: A budget of zero is alerted
- **GIVEN** statistics with `monthly_budget_usd` 0, `month_cost_usd` 0 and `budget_reached` true
- **WHEN** Réglages is shown
- **THEN** the alert is shown and the level of the cost reads 100 %

### Requirement: Réglages lists the failed items from the copy
Réglages SHALL list, under « Échecs · N », the items of the copy whose processing status is failed, most recently updated first, each with its category path or « À trier », its title and the reason of its last error; without one, « Aucun échec. ». It SHALL work offline (RG-35, RG-97).

#### Scenario: Failed items are listed with their reason
- **GIVEN** a copy with a failed item « Comprendre les generics en Go 1.24 » in « Dev › Go » with reason too long, a failed item without category with reason invalid response, updated later, and an analysed item
- **WHEN** Réglages is shown
- **THEN** « Échecs · 2 » is visible, the second item comes first with « À trier » and « Réponse de l'IA refusée », then the first with « Dev › Go » and « Fiche trop longue », and the analysed item is not listed

#### Scenario: Each reason has its words
- **GIVEN** failed items with the reasons request errored, storage failed and none
- **WHEN** Réglages is shown
- **THEN** « Erreur du service d'analyse », « Enregistrement impossible » and « Analyse en échec » are visible

#### Scenario: No failure is said
- **GIVEN** a copy without failed item
- **WHEN** Réglages is shown
- **THEN** « Aucun échec. » is visible

#### Scenario: A failed item opens
- **GIVEN** a failed item in the list
- **WHEN** its row is pressed
- **THEN** its fiche screen is shown

#### Scenario: Failures are listed offline
- **GIVEN** a copy with a failed item and a server that does not answer
- **WHEN** Réglages is shown
- **THEN** the failed item is listed

### Requirement: « Relancer » queues a failed item again
« Relancer » SHALL send `POST /api/items/{id}/retry` once, online only, never queued nor sent again, one network write at a time, show « Envoi… » while it waits, then request a sync; a refusal SHALL be said. Offline, it SHALL be replaced by « Disponible avec le réseau » (RG-35, RG-102).

#### Scenario: Relancer queues the item and syncs
- **GIVEN** a failed item listed, and a server that answers the retry with the item `extracted`
- **WHEN** « Relancer » is pressed
- **THEN** one retry request is sent for that item with the token, a sync is requested, and once the sync brings the item `extracted` it leaves the list

#### Scenario: Relancer waits for its answer
- **GIVEN** a server that has not answered a retry yet
- **WHEN** « Relancer » is pressed twice
- **THEN** « Envoi… » is visible and one request only is sent

#### Scenario: A refused retry is said
- **GIVEN** a server that answers the retry `409` with detail « This item cannot be queued again »
- **WHEN** « Relancer » is pressed
- **THEN** an alert holds the server's detail, and a sync is requested

#### Scenario: Offline, Relancer is not offered
- **GIVEN** a failed item and the sync state « Hors ligne »
- **WHEN** Réglages is shown
- **THEN** « Disponible avec le réseau » is visible in its row and no « Relancer » button is shown

### Requirement: A private failed item is never queued again
A failed item that is private SHALL be listed with « Privé · jamais relancé » and no « Relancer », and no retry request SHALL ever be sent for it (RG-12, RG-14).

#### Scenario: A private failed item offers no Relancer
- **GIVEN** a private failed item in the copy
- **WHEN** Réglages is shown and every button of its row is pressed
- **THEN** « Privé · jamais relancé » is visible, no « Relancer » is shown and no retry request is sent

### Requirement: The export asks first, then shares the archive
« Exporter en Markdown » SHALL first ask « Exporter toutes les fiches ? », saying the archive holds the private items and leaves the NAS if saved to iCloud Drive; on « Exporter » it SHALL download `GET /api/export` with the token into the app's caches, showing the megabytes received, then open the iOS share sheet with the file. Its icon SHALL stand before its words; while the archive is prepared, the sign of a wait SHALL take the place of the icon (RG-91, RG-92).

#### Scenario: The export asks for a confirmation
- **WHEN** « Exporter en Markdown » is pressed
- **THEN** an alert « Exporter toutes les fiches ? » says « L'archive contient aussi les éléments privés. Si tu l'enregistres dans iCloud Drive, elle quitte le NAS. » with « Annuler » and « Exporter », and nothing is downloaded

#### Scenario: Cancelling sends nothing
- **WHEN** « Exporter en Markdown » then « Annuler » are pressed
- **THEN** no export request is sent and no share sheet opens

#### Scenario: The archive is downloaded then shared
- **GIVEN** a server that answers the export with a zip named `hippo-export-2026-12-07.zip`
- **WHEN** « Exporter en Markdown » then « Exporter » are pressed
- **THEN** one download of `/api/export` with the token is made into the app's caches, and the share sheet opens with that file

#### Scenario: The download shows its progress
- **GIVEN** the export confirmed and its download running
- **WHEN** the download has received 2.4 MB
- **THEN** « Préparation de l'archive… 2,4 Mo » is visible and the export cannot be pressed again

#### Scenario: The wheel of the export takes the place of the icon
- **WHEN** Réglages is shown, the export confirmed, then the share sheet closed
- **THEN** the icon was before « Exporter en Markdown », then the sign of a wait alone in a place of the same width while the archive was prepared, then the icon again

### Requirement: An archive is shared only if it is complete
After the download, the app SHALL check that the saved file is a complete zip archive (its end-of-central-directory record present, and the central directory it points to inside the file) before opening the share sheet; an incomplete or unreadable file SHALL count as a failed export, since a connection cut may reach the app as a clean end (backlog E4-10, RG-91).

#### Scenario: A truncated archive is not shared
- **GIVEN** a server whose export ends cleanly after sending only the first part of a zip, without its central directory
- **WHEN** the export is confirmed
- **THEN** « L'export n'a pas abouti. » is shown, no share sheet opens and the export folder is empty

#### Scenario: An archive of no item is complete
- **GIVEN** a server whose export is an empty zip (no entry, only its end-of-central-directory record)
- **WHEN** the export is confirmed
- **THEN** the share sheet opens with the file

### Requirement: The app keeps no copy of the archive
The downloaded archive SHALL be deleted once the share sheet closes, whatever the user did in it, and any archive left by an interrupted export SHALL be deleted at the next launch (RG-92).

#### Scenario: The archive is deleted after the share sheet
- **GIVEN** an archive downloaded and shared
- **WHEN** the share sheet closes
- **THEN** no file is left in the export folder of the caches

#### Scenario: A leftover archive is deleted at launch
- **GIVEN** an archive left in the export folder of the caches
- **WHEN** the app is launched
- **THEN** the export folder is empty

### Requirement: A failed export is said and leaves nothing
A download that fails (an error status, a broken connection, no network) SHALL open no share sheet, leave no file, and say « L'export n'a pas abouti. » with « Réessayer », which asks for the confirmation again. Offline, the export SHALL be disabled with « Disponible avec le réseau ».

#### Scenario: A failed download is said
- **GIVEN** a server that answers the export `500`
- **WHEN** the export is confirmed
- **THEN** « L'export n'a pas abouti. » is shown with « Réessayer », no share sheet opens and the export folder is empty

#### Scenario: Offline, the export is disabled
- **GIVEN** the sync state « Hors ligne »
- **WHEN** Réglages is shown
- **THEN** « Exporter en Markdown » is disabled with « Disponible avec le réseau »

### Requirement: Réglages logs nothing
Réglages SHALL write no log line holding a title, a URL, a token, a file path or a statistic, on success or failure (ADR-0027).

#### Scenario: Réglages logs no content
- **GIVEN** a failed item « Tarte tatin », a refused retry and a failed export
- **WHEN** each is shown or tried in Réglages
- **THEN** no console output holds `tatin`, the token or `hippo-export`

### Requirement: Réglages sets the swipes of the edition
The section « Gestes de l'édition » SHALL show « Glisser vers la droite » and « Glisser vers la gauche », each with the name of its action, the one the copy holds, the defaults while it holds none, and the note « Vaut pour tes iPhone. Toutes les actions restent dans l'appui long et dans l'écran de chaque événement. ». Each SHALL open the choice of « Lue ou non lue », « Garder », « Suivre », « Pas pour moi » and « Aucune », the current one checked (RG-134).

#### Scenario: The defaults are shown
- **GIVEN** a copy that never received the setting
- **WHEN** Réglages is shown
- **THEN** « Glisser vers la droite » says « Lue ou non lue », « Glisser vers la gauche » says « Pas pour moi », and the note is under them

#### Scenario: The choice of a side checks the current one
- **GIVEN** a copy whose setting is `{"right":"follow","left":"dismiss"}`
- **WHEN** « Glisser vers la droite » is touched
- **THEN** the five actions are listed, « Suivre » checked

### Requirement: A swipe setting is changed online only
Choosing an action SHALL send both sides to the server; once it answers, the copy and both rows SHALL show it. Without an answer, or refused, it SHALL say « Réglage non enregistré : serveur injoignable. Réessaie avec le réseau. » and leave the setting as it was. Nothing SHALL be queued (RG-102, RG-134).

#### Scenario: A side is changed
- **GIVEN** the defaults, and a server that answers
- **WHEN** « Garder » is chosen for « Glisser vers la droite »
- **THEN** the server received `{"right":"keep","left":"dismiss"}`, and the row says « Garder »

#### Scenario: A setting is not changed without network
- **GIVEN** the defaults, and a server that does not answer
- **WHEN** « Suivre » is chosen for « Glisser vers la gauche »
- **THEN** « Réglage non enregistré : serveur injoignable. Réessaie avec le réseau. » is shown, the row still says « Pas pour moi », and the queue is empty

### Requirement: An unreadable copy does not change the swipe setting
When the copy cannot be read, the two rows of « Gestes de l'édition » SHALL be greyed out, without the name of an action, with « Réglage illisible : copie locale indisponible. Ferme puis rouvre l'appli. », and their sheet SHALL offer no choice: choosing a side would send the other one at an unknown value (RG-134).

#### Scenario: The setting cannot be changed from an unreadable copy
- **GIVEN** a copy that cannot be read
- **WHEN** Réglages is shown
- **THEN** both rows are disabled, show no action, and say « Réglage illisible : copie locale indisponible. Ferme puis rouvre l'appli. », and nothing is sent to the server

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

### Requirement: Réglages sets the swipes of « À lire »
The section « Gestes de « À lire » » SHALL show « Glisser vers la droite » and « Glisser vers la gauche », each with the name of its action, the one the copy holds, the defaults while it holds none, and the note « Les boutons sous le paquet font les mêmes actions. Vaut pour tes iPhone. Toutes les actions restent dans l'appui long et dans la fiche. ». Each SHALL open the choice of « Lu ou non lu », « Épingler », « Annoter… », « Corriger… » and « Aucune », in that order, the current one checked. Offline, both rows SHALL be greyed with « Disponible avec le réseau », still naming the setting held (RG-134, RG-137).

#### Scenario: The defaults of « À lire » are shown
- **GIVEN** a copy that never received the setting of « À lire »
- **WHEN** Réglages is shown
- **THEN** under « Gestes de « À lire » », « Glisser vers la droite » says « Lu ou non lu », « Glisser vers la gauche » says « Épingler », and the note is under them

#### Scenario: The choice of a side of « À lire » checks the current one
- **GIVEN** a copy whose setting of « À lire » is `{"right":"correct","left":"pin"}`
- **WHEN** « Glisser vers la droite » of « Gestes de « À lire » » is touched
- **THEN** « Lu ou non lu », « Épingler », « Annoter… », « Corriger… » and « Aucune » are listed in that order, « Corriger… » checked

#### Scenario: The rows of « À lire » are greyed offline
- **GIVEN** a copy whose setting of « À lire » is `{"right":"annotate","left":"none"}`, and the sync state « Hors ligne »
- **WHEN** Réglages is shown
- **THEN** both rows of « Gestes de « À lire » » are disabled, say « Annoter… » and « Aucune », and « Disponible avec le réseau » is shown under them

### Requirement: A swipe setting of « À lire » is changed online only
Choosing an action for a side of « À lire » SHALL send both sides of « À lire » to the server, and nothing of the setting of the edition; once it answers, the copy and both rows SHALL show it. Without an answer, or refused, it SHALL say « Réglage non enregistré : serveur injoignable. Réessaie avec le réseau. » and leave the setting as it was. Nothing SHALL be queued (RG-102, RG-137).

#### Scenario: A side of « À lire » is changed
- **GIVEN** both defaults, and a server that answers
- **WHEN** « Annoter… » is chosen for « Glisser vers la gauche » of « Gestes de « À lire » »
- **THEN** the server received `{"right":"read","left":"annotate"}` on the setting of « À lire » and no request on the setting of the edition, the row says « Annoter… », and « Gestes de l'édition » still says « Lue ou non lue » and « Pas pour moi »

#### Scenario: A setting of « À lire » is not changed without network
- **GIVEN** the defaults, and a server that does not answer
- **WHEN** « Corriger… » is chosen for « Glisser vers la droite » of « Gestes de « À lire » »
- **THEN** « Réglage non enregistré : serveur injoignable. Réessaie avec le réseau. » is shown, the row still says « Lu ou non lu », and the queue is empty

### Requirement: An unreadable copy does not change the swipe setting of « À lire »
When the copy cannot be read, the two rows of « Gestes de « À lire » » SHALL be greyed out, without the name of an action, with « Réglage illisible : copie locale indisponible. Ferme puis rouvre l'appli. », and their sheet SHALL offer no choice (RG-137).

#### Scenario: The setting of « À lire » cannot be changed from an unreadable copy
- **GIVEN** a copy that cannot be read
- **WHEN** Réglages is shown, then the sheet of the right side of « À lire » is opened by its address
- **THEN** both rows were disabled, showed no action, and said « Réglage illisible : copie locale indisponible. Ferme puis rouvre l'appli. », the sheet lists no choice, and nothing is sent to the server
