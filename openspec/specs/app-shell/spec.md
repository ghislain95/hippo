# app-shell Specification

## Purpose

Gives the iPhone app its frame: the build-time configuration shared with the share extension, the theme (light and dark, following iOS unless Réglages forces it, category colours drawn in the theme's shade, text sizes following iOS), the tabs and the screen it opens on, the sync line and the states every tab shows, and Réglages. Every scenario runs in jest; what only a device can show is in the QA checklist of the change's design.

## Requirements

### Requirement: The build refuses a configuration without a token or with an insecure URL
At `prebuild`, the build SHALL fail, naming the variable at fault and never printing the token, when `HIPPO_API_TOKEN` is missing, shorter than 32 characters or holds a character outside letters, digits and `-._~+/=`, and when `HIPPO_API_URL` is neither an `https` URL nor an `http` URL on `127.0.0.1` or `localhost` (ADR-0014, ADR-0015, ADR-0016, ADR-0027).

#### Scenario: Missing token
- **WHEN** the build configuration is checked with `HIPPO_API_URL=https://hippo.example.ts.net` and no `HIPPO_API_TOKEN`
- **THEN** it fails with a message naming `HIPPO_API_TOKEN`

#### Scenario: Token too short, not echoed
- **WHEN** the build configuration is checked with the token `abc"def`
- **THEN** it fails with a message naming `HIPPO_API_TOKEN` that does not contain `abc"def`

#### Scenario: Plain HTTP to a tailnet address
- **WHEN** the build configuration is checked with `HIPPO_API_URL=http://hippo.example.ts.net` and a valid token
- **THEN** it fails with a message naming `HIPPO_API_URL`

#### Scenario: Local backend on the simulator
- **WHEN** the build configuration is checked with `HIPPO_API_URL=http://127.0.0.1:8080` and a valid token
- **THEN** it passes

#### Scenario: Default URL
- **WHEN** the build configuration is checked with a valid token and no `HIPPO_API_URL`
- **THEN** it passes with the URL `http://127.0.0.1:8080`

### Requirement: The extension receives the same URL and token as the app
At `prebuild`, the build SHALL write, for the share extension, the server URL without a trailing slash and the token, from the same variables as the app's configuration, into a git-ignored generated source file (ADR-0014, ADR-0027).

#### Scenario: Generated configuration of the extension
- **WHEN** the configuration is generated with `HIPPO_API_URL=https://hippo.example.ts.net/` and a valid token
- **THEN** the generated source holds the URL `https://hippo.example.ts.net` and the token, as string literals, with a header saying it is generated and never committed

#### Scenario: The generated file is ignored by git
- **WHEN** git is asked whether the generated configuration file of the extension is ignored
- **THEN** it is

### Requirement: Every call of the app carries the build-time token
Every request of the app to `/api` SHALL carry `Authorization: Bearer <token>` with the token injected at build time, and go to the server URL injected at build time (ADR-0014, ADR-0016).

#### Scenario: Health check sent to the configured server
- **WHEN** Réglages checks the server configured as `http://hippo.test`
- **THEN** the request goes to `http://hippo.test/healthz` with the configured bearer token

### Requirement: The theme follows the iOS appearance
Unless Réglages forces « Clair » or « Sombre » (`settings-screen`), the app SHALL use the light theme when iOS is in light appearance or reports none, and the dark theme when iOS is in dark appearance, for its screens and its bars; every colour SHALL come from the theme tokens, except the colour of a category, which the server sends (RG-59).

#### Scenario: Dark appearance
- **WHEN** iOS reports the dark appearance and Aujourd'hui is shown
- **THEN** its background and text use the dark tokens

#### Scenario: Light appearance
- **WHEN** iOS reports the light appearance and Aujourd'hui is shown
- **THEN** its background and text use the light tokens

#### Scenario: No appearance reported
- **WHEN** iOS reports no appearance and Aujourd'hui is shown
- **THEN** it uses the light tokens

#### Scenario: A forced theme wins over iOS
- **GIVEN** « Sombre » chosen in Réglages
- **WHEN** iOS reports the light appearance and Aujourd'hui is shown
- **THEN** its background and text use the dark tokens

### Requirement: Text sizes follow the iOS text size setting
Every text the app draws SHALL take its size from the theme's text sizes and SHALL keep font scaling enabled, so that the iOS text size setting (Dynamic Type) enlarges or reduces it. The texts of the native bars (tabs, titles, search) are drawn by iOS; a button the app draws in a native bar may be reduced to fit it.

#### Scenario: Texts of the home screen scale
- **WHEN** Aujourd'hui (the screen the app opens on), the shelves of the library with their categories, types and tags unfolded, a list, the sheet « Filtrer », an item, the sheet « Nouvelle catégorie » and Réglages are shown
- **THEN** every text has a font size from the theme's text sizes and none disables font scaling

### Requirement: The extension's colours come from the app's theme tokens
The colours of the share extension SHALL be generated from the same token file as the app's theme, with a light and a dark value for each (ADR-0036).

#### Scenario: Same tokens in the app and the extension
- **WHEN** the extension's target configuration is evaluated
- **THEN** each of its colours has the light and dark values of the token of the same name in the app's theme

### Requirement: The app opens on Aujourd'hui, with its tabs at the bottom
The app SHALL open on Aujourd'hui and show a native tab bar with the tabs Aujourd'hui and Bibliothèque, in that order; a tab or a button whose content does not exist yet MUST NOT be shown (decided on 2026-12-03; the library took Explorer in on 2026-12-16, RG-131).

#### Scenario: The app opens on Aujourd'hui
- **WHEN** the app starts
- **THEN** Aujourd'hui is shown, and the tab bar holds Aujourd'hui and Bibliothèque, in that order

#### Scenario: A tab keeps its place
- **GIVEN** an item opened from the page of Cuisine in the library
- **WHEN** the user goes to Aujourd'hui, then back to Bibliothèque by its tab
- **THEN** the item is still shown, and going back shows the page of Cuisine, then the shelves

#### Scenario: An item link opened from a cold start can go back
- **WHEN** the app starts on the link of an item
- **THEN** the item is shown, and going back shows Aujourd'hui

### Requirement: An unknown link is said in French
A link to no screen of the app SHALL show « Page introuvable. » and « Aller à Aujourd'hui », which shows Aujourd'hui.

#### Scenario: An unknown link offers to go to Aujourd'hui
- **WHEN** the app is opened on an unknown link and « Aller à Aujourd'hui » is pressed
- **THEN** « Page introuvable. » was visible, and Aujourd'hui is shown, with one set of tabs only

### Requirement: Réglages opens from every tab
The first screen of each tab SHALL show a button labelled « Réglages » that opens Réglages above the tabs, and, before it, a button labelled « Capturer » that opens the Capture sheet above the tabs (`capture-screen`, RG-01); a list of the library SHALL show « Capturer » too.

#### Scenario: Réglages opens from a tab
- **WHEN** the « Réglages » button of Aujourd'hui, then of Bibliothèque, is pressed
- **THEN** Réglages is shown each time

#### Scenario: The capture opens from a tab
- **WHEN** the « Capturer » button of Aujourd'hui, then of Bibliothèque, then of the list « Tous les éléments », is pressed
- **THEN** the Capture sheet is shown each time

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
- **WHEN** each tab is shown
- **THEN** « Première synchronisation » and « Hippo copie ta bibliothèque sur l'iPhone pour la lire hors ligne. » are visible, and no empty library is announced

#### Scenario: Nothing copied and no server
- **GIVEN** no copy, and the state offline
- **WHEN** each tab is shown and « Réessayer » is pressed
- **THEN** « Serveur injoignable » and « Rien n'est encore copié sur l'iPhone. Vérifie que Tailscale est actif, puis réessaie. » were visible, and one sync is requested

#### Scenario: Nothing copied and a refused token or a failed sync
- **GIVEN** no copy
- **WHEN** each tab is shown in the state token refused, then failed
- **THEN** « Accès refusé » with « Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli. », then « Synchronisation en échec » with « Hippo n'a pas pu copier ta bibliothèque. », are visible, each with « Réessayer »

#### Scenario: An unavailable copy offers no retry
- **WHEN** each tab is shown with the copy unavailable, then with a read of the copy that fails
- **THEN** « Copie locale indisponible » and « Ferme puis rouvre l'appli. » are visible each time, without « Réessayer »

#### Scenario: An error with a copy keeps the content
- **GIVEN** a copy holding an item, then the states offline, token refused and failed
- **WHEN** the shelves, then « Tous les éléments », are shown
- **THEN** the shelves count the item and the list holds it, in the three states

### Requirement: A full resync is explained
While a full resync runs over a copy, each tab SHALL keep its content and show « La copie locale ne correspond plus au serveur (sauvegarde restaurée ou plus de 30 jours sans synchro). Hippo la recopie en entier. » (RG-98).

#### Scenario: A full resync keeps the content and says why
- **GIVEN** a copy holding an item in the category Cuisine, and the state full resync
- **WHEN** the shelves, then « Tous les éléments », then Aujourd'hui, are shown
- **THEN** the explanation is visible each time, the shelves still show Cuisine, and the list still holds the item

### Requirement: The screens log nothing
No log line SHALL hold a title, a URL, a note, a search or any item content, on success or failure (ADR-0027).

#### Scenario: Screens log no content
- **GIVEN** an item titled « Tarte tatin » with a URL that cannot be opened
- **WHEN** it is searched for, opened, and its original fails to open
- **THEN** no console output holds `tatin` nor the URL

### Requirement: A category colour is drawn in the shade of the theme
In the light theme, a category colour SHALL be drawn as the server sends it. In the dark theme, a colour of the category palette SHALL be drawn as the dark colour of its pair, case ignored, and any other colour SHALL be lightened towards white until it reaches a contrast of 4.5:1 at least on the dark surface. A value that is not a colour SHALL be drawn as the theme's accent (RG-59).

#### Scenario: A palette colour keeps its light shade in the light theme
- **GIVEN** iOS in light appearance and an item of Dev coloured `#3F71D3`
- **WHEN** its row is shown in a list of the library
- **THEN** its icon is drawn `#3F71D3`

#### Scenario: A palette colour takes its dark pair in the dark theme
- **GIVEN** iOS in dark appearance and an item of Dev coloured `#3F71D3`
- **WHEN** its row is shown in a list of the library
- **THEN** its icon is drawn `#7BA7F8`

#### Scenario: A colour outside the palette is lightened in the dark theme
- **GIVEN** iOS in dark appearance and an item of a category coloured `#3A5BC7`, outside the palette
- **WHEN** its row is shown in a list of the library
- **THEN** its icon is drawn lighter than `#3A5BC7` and has a contrast of 4.5:1 at least on the dark surface

#### Scenario: A colour already readable in the dark theme is kept
- **GIVEN** iOS in dark appearance and a category coloured `#FFFF00`, outside the palette
- **WHEN** its colour is drawn
- **THEN** it is `#FFFF00`

#### Scenario: Every pair is readable in its theme
- **WHEN** the nine pairs of the category palette are checked
- **THEN** each light colour has a contrast of 4.5:1 at least on the light surface, and each dark colour one of 4.5:1 at least on the dark surface

### Requirement: The icon of a category is shown wherever the category is
Wherever the app lists categories (the shelves of the library, « Ranger » and the category step of « Corriger », the filter « Catégorie », the targets of a merge, the places of « Déplacer vers… », « Organiser ») and wherever it shows the main category of an item (its row in a list of the library, its card, its fiche, the review, « Échecs » of Réglages), it SHALL draw the icon the category displays, in the colour the category displays, in place of a coloured dot (RG-59, RG-130).

#### Scenario: The shelves show the icon of each category
- **GIVEN** a copy holding Tech with the icon `computer`, Dev under it with `code`, Go under Dev without icon, and a root Photo without icon
- **WHEN** Tech and Dev are unfolded on the shelves
- **THEN** Tech has the computer in a tinted square, Dev and Go the code icon, bare and smaller, and Photo the folder in a tinted square, each in the colour of its category

#### Scenario: Every list of categories shows the same icons
- **GIVEN** the same copy, with an item in Photo
- **WHEN** « Ranger » and the category step of « Corriger », Tech unfolded in each, the filter « Catégorie », the targets of the merge of Photo, the places where Photo can be moved, and « Organiser » with Tech unfolded, are shown
- **THEN** Tech and Dev have in each the icon, the square or its absence, and the colour they have on the shelves

#### Scenario: The category of an item is shown with its icon
- **GIVEN** an item in Dev, with the icon `code`, shown by Aujourd'hui, a list of the library and the review, and a failed item in Dev
- **WHEN** its card, its row, its fiche, the review and Réglages are shown
- **THEN** the code icon is beside « Tech › Dev » in each but the row, bare, it is in a tinted square at the left of the row, and an item without category has none

### Requirement: The icon of a category has one form by place
In a list of categories, a root's icon SHALL be in a rounded square tinted with that colour, and a subcategory's bare and smaller; beside the category of an item it SHALL be bare, at the size of the path, except at the left of a row of a list, where it is in the tinted square at any level. An icon the app does not know SHALL be drawn as the folder. The icon SHALL follow the text size, without the square at the accessibility text sizes, and MUST NOT be read by VoiceOver: the name of the category is always written beside it (RG-59, RG-130).

#### Scenario: An icon the app does not know is drawn as the folder
- **GIVEN** a copy holding a category whose icon is `hologram`, a key a newer server added, and one named after a member every object has, `constructor`
- **WHEN** the shelves are shown
- **THEN** both have the folder, and nothing fails

#### Scenario: The icon follows the text size
- **GIVEN** a copy holding Tech and Dev under it
- **WHEN** Tech is unfolded on the shelves at a standard text size, at a larger standard one, then at the largest accessibility size
- **THEN** both icons grow each time, and at the accessibility size no icon is in a square

#### Scenario: VoiceOver reads no icon
- **GIVEN** a copy holding Tech with the icon `computer`, and an item in it
- **WHEN** the shelves, the card and the row of the item are shown
- **THEN** each row is one button with the same label as without an icon, and no icon is an accessible element

#### Scenario: Every palette colour is readable in its tinted square
- **WHEN** the nine pairs of the category palette are checked on their own tint
- **THEN** each colour has a contrast of 3:1 at least on it, in the light and the dark theme
