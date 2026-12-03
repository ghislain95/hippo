## REMOVED Requirements

### Requirement: The home screen explains how to capture and shows the server's state
**Reason**: the temporary home screen is replaced by Aujourd'hui (decided on 2026-12-03).
**Migration**: the capture explanation is the empty state of Aujourd'hui and of the library; the server state moves to Réglages (« Réglages shows the state of the server and of the copy »).

## MODIFIED Requirements

### Requirement: Every call of the app carries the build-time token
Every request of the app to `/api` SHALL carry `Authorization: Bearer <token>` with the token injected at build time, and go to the server URL injected at build time (ADR-0014, ADR-0016).

#### Scenario: Health check sent to the configured server
- **WHEN** Réglages checks the server configured as `http://hippo.test`
- **THEN** the request goes to `http://hippo.test/healthz` with the configured bearer token

### Requirement: The theme follows the iOS appearance
The app SHALL use the light theme when iOS is in light appearance or reports none, and the dark theme when iOS is in dark appearance, for its screens and its bars; every colour SHALL come from the theme tokens, except the colour of a category, which the server sends (RG-59).

#### Scenario: Dark appearance
- **WHEN** iOS reports the dark appearance and Aujourd'hui is shown
- **THEN** its background and text use the dark tokens

#### Scenario: Light appearance
- **WHEN** iOS reports the light appearance and Aujourd'hui is shown
- **THEN** its background and text use the light tokens

#### Scenario: No appearance reported
- **WHEN** iOS reports no appearance and Aujourd'hui is shown
- **THEN** it uses the light tokens

### Requirement: Text sizes follow the iOS text size setting
Every text the app draws SHALL take its size from the theme's text sizes and SHALL keep font scaling enabled, so that the iOS text size setting (Dynamic Type) enlarges or reduces it. The texts of the native bars (tabs, titles, search) are drawn by iOS; a button the app draws in a native bar may be reduced to fit it.

#### Scenario: Texts of the home screen scale
- **WHEN** Aujourd'hui (the screen the app opens on), the library, an item and Réglages are shown
- **THEN** every text has a font size from the theme's text sizes and none disables font scaling

## ADDED Requirements

### Requirement: The app opens on Aujourd'hui, with its tabs at the bottom
The app SHALL open on Aujourd'hui and show a native tab bar with the tabs Aujourd'hui and Bibliothèque; a tab or a button whose content does not exist yet MUST NOT be shown (decided on 2026-12-03).

#### Scenario: The app opens on Aujourd'hui
- **WHEN** the app starts
- **THEN** Aujourd'hui is shown, and the tab bar holds Aujourd'hui and Bibliothèque only

#### Scenario: A tab keeps its place
- **GIVEN** an item opened in the library
- **WHEN** the user goes to Aujourd'hui, then back to Bibliothèque by its tab
- **THEN** the item is still shown

#### Scenario: An item link opened from a cold start can go back
- **WHEN** the app starts on the link of an item
- **THEN** the item is shown, and going back shows Aujourd'hui

### Requirement: An unknown link is said in French
A link to no screen of the app SHALL show « Page introuvable. » and « Aller à Aujourd'hui », which shows Aujourd'hui.

#### Scenario: An unknown link offers to go to Aujourd'hui
- **WHEN** the app is opened on an unknown link and « Aller à Aujourd'hui » is pressed
- **THEN** « Page introuvable. » was visible, and Aujourd'hui is shown, with one set of tabs only

### Requirement: Réglages opens from every tab
Each tab SHALL show a button labelled « Réglages » that opens Réglages above the tabs; there SHALL be no capture button yet (E5-05).

#### Scenario: Réglages opens from a tab
- **WHEN** the « Réglages » button of Aujourd'hui, then of Bibliothèque, is pressed
- **THEN** Réglages is shown each time, and no capture button is shown

### Requirement: Réglages shows the state of the server and of the copy
Réglages SHALL show the server state (« Serveur joignable » when `GET /healthz` answers `200`, « Serveur injoignable » as an alert otherwise or after 10 seconds without answer), the last sync, the number of items on the iPhone, the version, and « Synchroniser maintenant », disabled while a sync runs.

#### Scenario: Server reachable
- **WHEN** Réglages is shown and `GET /healthz` answers `200`
- **THEN** « Serveur joignable » is visible

#### Scenario: Server unreachable
- **WHEN** Réglages is shown and `GET /healthz` answers `503`
- **THEN** « Serveur injoignable » is visible, announced as an alert

#### Scenario: A server that does not answer is unreachable
- **WHEN** Réglages is shown and `GET /healthz` has not answered for 10 seconds
- **THEN** the request is cancelled and « Serveur injoignable » is visible

#### Scenario: Réglages tells what the copy holds
- **GIVEN** a copy of 142 items last synced 2 minutes ago, and version 0.1.0
- **WHEN** Réglages is shown
- **THEN** « il y a 2 min », « 142 » and « 0.1.0 » are visible

#### Scenario: Réglages asks for a sync
- **WHEN** « Synchroniser maintenant » is pressed
- **THEN** one sync is requested, and the button is disabled until it ends

### Requirement: The sync line says what the copy is worth
Each tab SHALL show one line: « À jour »; « Synchronisation… » with the items received when there are some; « Resynchronisation complète… »; « Hors ligne » with the date of the copy; « Accès refusé : reconstruis l'appli »; « Synchronisation en échec »; « Copie locale indisponible »; nothing before the copy is opened. Dates follow the local calendar day (RG-97).

#### Scenario: Each state has its line
- **WHEN** the state is in turn up to date, syncing without item, syncing with 1 then 150 items, full resync, token refused, failed, unavailable, and never synced
- **THEN** the line is « À jour », « Synchronisation… », « Synchronisation… 1 élément », « Synchronisation… 150 éléments », « Resynchronisation complète… », « Accès refusé : reconstruis l'appli », « Synchronisation en échec », « Copie locale indisponible », and absent

#### Scenario: The offline line dates the copy by calendar day
- **GIVEN** now 2026-12-03 00:30 in Paris
- **WHEN** the state is offline with a last success at 00:10 the same day, at 23:50 the day before, on 28 November at 18:04, and on 28 November 2025 at 18:04
- **THEN** the line is « Hors ligne · copie de 00:10 », « Hors ligne · copie d'hier, 23:50 », « Hors ligne · copie du 28 novembre, 18:04 », « Hors ligne · copie du 28 novembre 2025, 18:04 »

#### Scenario: Offline without any copy has no date
- **WHEN** the state is offline without any success
- **THEN** the line is « Hors ligne »

### Requirement: Without any copy, a tab says why it is empty
While nothing was ever copied, each tab SHALL show, instead of its content, the first sync, the unreachable server, the refused access or the failed sync, with « Réessayer » except during the first sync; an unavailable copy or a copy that cannot be read SHALL be said without « Réessayer ». With a copy, errors MUST keep the content shown (RG-97).

#### Scenario: The first sync is explained
- **GIVEN** no copy, and a sync running
- **WHEN** either tab is shown
- **THEN** « Première synchronisation » and « Hippo copie ta bibliothèque sur l'iPhone pour la lire hors ligne. » are visible, and no empty library is announced

#### Scenario: Nothing copied and no server
- **GIVEN** no copy, and the state offline
- **WHEN** either tab is shown and « Réessayer » is pressed
- **THEN** « Serveur injoignable » and « Rien n'est encore copié sur l'iPhone. Vérifie que Tailscale est actif, puis réessaie. » were visible, and one sync is requested

#### Scenario: Nothing copied and a refused token or a failed sync
- **GIVEN** no copy
- **WHEN** either tab is shown in the state token refused, then failed
- **THEN** « Accès refusé » with « Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli. », then « Synchronisation en échec » with « Hippo n'a pas pu copier ta bibliothèque. », are visible, each with « Réessayer »

#### Scenario: An unavailable copy offers no retry
- **WHEN** either tab is shown with the copy unavailable, then with a read of the copy that fails
- **THEN** « Copie locale indisponible » and « Ferme puis rouvre l'appli. » are visible each time, without « Réessayer »

#### Scenario: An error with a copy keeps the content
- **GIVEN** a copy holding an item, then the states offline, token refused and failed
- **WHEN** the library is shown
- **THEN** the item is listed in the three states

### Requirement: A full resync is explained
While a full resync runs over a copy, each tab SHALL keep its content and show « La copie locale ne correspond plus au serveur (sauvegarde restaurée ou plus de 30 jours sans synchro). Hippo la recopie en entier. » (RG-98).

#### Scenario: A full resync keeps the content and says why
- **GIVEN** a copy holding an item, and the state full resync
- **WHEN** the library, then Aujourd'hui, is shown
- **THEN** the explanation is visible each time, and the library still lists the item

### Requirement: The screens log nothing
No log line SHALL hold a title, a URL, a note, a search or any item content, on success or failure (ADR-0027).

#### Scenario: Screens log no content
- **GIVEN** an item titled « Tarte tatin » with a URL that cannot be opened
- **WHEN** it is searched for, opened, and its original fails to open
- **THEN** no console output holds `tatin` nor the URL
