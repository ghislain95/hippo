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
Unless Réglages forces « Clair » or « Sombre » (`settings-screen`), the app SHALL use the light theme when iOS is in light appearance or reports none, and the dark theme when iOS is in dark appearance, for its screens and its bars; every colour SHALL come from the theme tokens, except those of a category, drawn from the colour the server sends (RG-59), of the code, and of the drawings.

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
Every text the app draws SHALL take its size from the theme's text sizes, those of the titles included, and SHALL keep font scaling enabled, so that the iOS text size setting (Dynamic Type) enlarges or reduces it. The texts of the native bars (tabs, titles, search) are drawn by iOS; the app SHALL give the large title the size iOS would have given it at each setting; a button the app draws in a native bar may be reduced to fit it.

#### Scenario: Texts of the home screen scale
- **WHEN** Aujourd'hui (the screen the app opens on), the shelves of the library with their categories, types and tags unfolded, a list, the sheet « Filtrer », an item, the sheet « Nouvelle catégorie » and Réglages are shown
- **THEN** every text has a font size from the theme's text sizes and none disables font scaling

### Requirement: The extension's colours come from the app's theme tokens
The colours of the share extension SHALL be generated from the same token file as the app's theme, with a light and a dark value for each (ADR-0036).

#### Scenario: Same tokens in the app and the extension
- **WHEN** the extension's target configuration is evaluated
- **THEN** each of its colours has the light and dark values of the token of the same name in the app's theme

### Requirement: The app opens on Aujourd'hui, with its tabs at the bottom
The app SHALL open on Aujourd'hui and show a native tab bar with the tabs Aujourd'hui and Bibliothèque, in that order, on every screen of the tabs where one navigates (`floating-bars`); a tab or a button whose content does not exist yet MUST NOT be shown (decided on 2026-12-03; the library took Explorer in on 2026-12-16, RG-131).

#### Scenario: The app opens on Aujourd'hui
- **WHEN** the app starts
- **THEN** Aujourd'hui is shown, and the tab bar holds Aujourd'hui and Bibliothèque, in that order

#### Scenario: A tab keeps its place
- **GIVEN** the page of Cuisine opened in the library
- **WHEN** the user goes to Aujourd'hui, then back to Bibliothèque by its tab
- **THEN** the page of Cuisine is still shown, and going back shows the shelves

#### Scenario: An item link opened from a cold start can go back
- **WHEN** the app starts on the link of an item
- **THEN** the item is shown, and going back shows Aujourd'hui

### Requirement: An unknown link is said in French
A link to no screen of the app SHALL show « Page introuvable », « Ce lien ne mène à aucune page de Hippo. » and « Aller à Aujourd'hui », which shows Aujourd'hui.

#### Scenario: An unknown link offers to go to Aujourd'hui
- **WHEN** the app is opened on an unknown link and « Aller à Aujourd'hui » is pressed
- **THEN** « Page introuvable » and « Ce lien ne mène à aucune page de Hippo. » were visible, and Aujourd'hui is shown, with one set of tabs only

### Requirement: Réglages opens from every tab
The first screen of each tab SHALL show a button labelled « Réglages » that opens Réglages above the tabs, and, before it, a button labelled « Capturer » that opens the Capture sheet above the tabs (`capture-screen`, RG-01); a list of the library SHALL show « Capturer » too.

#### Scenario: Réglages opens from a tab
- **WHEN** the « Réglages » button of Aujourd'hui, then of Bibliothèque, is pressed
- **THEN** Réglages is shown each time

#### Scenario: The capture opens from a tab
- **WHEN** the « Capturer » button of Aujourd'hui, then of Bibliothèque, then of the list « Tous les éléments », is pressed
- **THEN** the Capture sheet is shown each time

### Requirement: Réglages shows the state of the server and of the copy
Réglages SHALL open on one surface that says what the copy is worth: « Tout est à jour », « Synchronisation en cours », « Hors ligne », « Accès refusé », « Synchronisation en échec », « Copie locale indisponible », or « Jamais synchronisé »; under it, the number of items on the iPhone and the last sync; and « Synchroniser », read « Synchroniser maintenant », disabled while a sync runs. While it runs, the sign of a wait SHALL take the place of its icon, and its words MUST NOT move. The row « Le serveur » SHALL say « Joignable » when `GET /healthz` answers `200`, « Injoignable » as an alert otherwise or after 10 seconds without answer; touched, it SHALL unfold « Serveur joignable » or « Serveur injoignable », the last sync and the number of items. The version SHALL be shown.

#### Scenario: Server reachable
- **WHEN** Réglages is shown and `GET /healthz` answers `200`
- **THEN** « Joignable » is visible, and « Serveur joignable » once « Le serveur » is unfolded

#### Scenario: Server unreachable
- **WHEN** Réglages is shown and `GET /healthz` answers `503`
- **THEN** « Injoignable » is visible, announced as an alert, without unfolding anything

#### Scenario: A server that does not answer is unreachable
- **WHEN** Réglages is shown and `GET /healthz` has not answered for 10 seconds
- **THEN** the request is cancelled and « Injoignable » is visible

#### Scenario: Réglages tells what the copy holds
- **GIVEN** a copy of 142 items last synced 2 minutes ago, and version 0.1.0
- **WHEN** Réglages is shown
- **THEN** « Tout est à jour », « 142 éléments sur l'iPhone, il y a 2 min » and « 0.1.0 » are visible

#### Scenario: Réglages asks for a sync
- **WHEN** « Synchroniser maintenant » is pressed
- **THEN** one sync is requested, and the button is disabled until it ends

#### Scenario: The wheel of a sync takes the place of the icon
- **GIVEN** Réglages, and a server that does not answer yet
- **WHEN** « Synchroniser maintenant » is pressed, then the sync ends
- **THEN** the icon was before the words, then the sign of a wait alone in a place of the same width, then the icon again, and the button was read « Synchroniser maintenant » all along

#### Scenario: What is wrong with the copy is said first
- **GIVEN** a copy of 142 items and a server that does not answer
- **WHEN** Réglages is shown after a sync that failed for want of network
- **THEN** the surface says « Hors ligne », still with the 142 items and the date of the last sync

### Requirement: The sync line says what the copy is worth
Each tab SHALL show one line, only when something is sent, waits or fails: « Synchronisation… », with the items received when there are some, once it has lasted two seconds, or at once while the copy was never synced; « Resynchronisation complète… »; « Hors ligne » with the date of the copy; « Accès refusé : reconstruis l'appli »; « Synchronisation en échec »; « Copie locale indisponible ». Up to date, and before the copy is opened, there SHALL be nothing, and no room kept for it: Réglages says when the last sync was. While a sync has not lasted two seconds, the line SHALL stay what it was. Dates follow the local calendar day (RG-97).

#### Scenario: Each state has its line
- **WHEN** the state is in turn up to date, syncing for two seconds without item, syncing with 1 then 150 items, full resync, token refused, failed, unavailable, and never synced
- **THEN** the line is absent, « Synchronisation… », « Synchronisation… 1 élément », « Synchronisation… 150 éléments », « Resynchronisation complète… », « Accès refusé : reconstruis l'appli », « Synchronisation en échec », « Copie locale indisponible », and absent

#### Scenario: The offline line dates the copy by calendar day
- **GIVEN** now 2026-12-03 00:30 in Paris
- **WHEN** the state is offline with a last success at 00:10 the same day, at 23:50 the day before, on 28 November at 18:04, and on 28 November 2025 at 18:04
- **THEN** the line is « Hors ligne · copie de 00:10 », « Hors ligne · copie d'hier, 23:50 », « Hors ligne · copie du 28 novembre, 18:04 », « Hors ligne · copie du 28 novembre 2025, 18:04 »

#### Scenario: Offline without any copy has no date
- **WHEN** the state is offline without any success
- **THEN** the line is « Hors ligne »

#### Scenario: A short sync says nothing
- **GIVEN** a copy up to date, then one whose line is « Hors ligne »
- **WHEN** a sync runs for less than two seconds and succeeds
- **THEN** no line was shown the first time, and « Hors ligne » stayed until the end the second, then went

#### Scenario: The first sync is said at once
- **GIVEN** a copy never synced
- **WHEN** a sync starts
- **THEN** « Synchronisation… » is shown at once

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
The app SHALL draw a category colour in the tones of the art direction, without ever changing the colour stored (RG-59). A colour of the category palette, case ignored, SHALL have one shade for the light theme, one for the dark theme, and one for a filled surface, the same in both, with the colour written on it. Any other colour SHALL keep its hue: darkened in the light theme, lightened in the dark one, by the least that gives it a contrast of 4.5:1 on a card; a surface filled with it SHALL carry white. A value that is not a colour SHALL be drawn as the theme's accent.

#### Scenario: A palette colour keeps its light shade in the light theme
- **GIVEN** iOS in light appearance and an item of Dev coloured `#3F71D3`
- **WHEN** its row is shown in a list of the library
- **THEN** its icon is drawn `#34587C`

#### Scenario: A palette colour takes its dark pair in the dark theme
- **GIVEN** iOS in dark appearance and an item of Dev coloured `#3F71D3`
- **WHEN** its row is shown in a list of the library
- **THEN** its icon is drawn `#8FB3D6`

#### Scenario: A colour outside the palette is lightened in the dark theme
- **GIVEN** iOS in dark appearance and an item of a category coloured `#3A5BC7`, outside the palette
- **WHEN** its row is shown in a list of the library
- **THEN** its icon is drawn lighter than `#3A5BC7` and has a contrast of 4.5:1 at least on the dark surface

#### Scenario: A colour outside the palette is darkened in the light theme
- **GIVEN** iOS in light appearance and an item of a category coloured `#FFFF00`, outside the palette
- **WHEN** its row is shown in a list of the library
- **THEN** its icon is drawn darker than `#FFFF00` and has a contrast of 4.5:1 at least on the light surface

#### Scenario: A colour already readable in the dark theme is kept
- **GIVEN** iOS in dark appearance and a category coloured `#FFFF00`, outside the palette
- **WHEN** its colour is drawn
- **THEN** it is `#FFFF00`

#### Scenario: A colour already readable in the light theme is kept
- **GIVEN** iOS in light appearance and a category coloured `#3A5BC7`, outside the palette
- **WHEN** its colour is drawn
- **THEN** it is `#3A5BC7`

#### Scenario: Every pair is readable in its theme
- **WHEN** the nine colours of the category palette are checked
- **THEN** each light shade has a contrast of 4.5:1 at least on the light surface, and each dark shade one of 4.5:1 at least on the dark surface

#### Scenario: Every filled surface carries a readable text
- **WHEN** a surface is filled with each colour of the palette, with any other colour, and for an item without category
- **THEN** what is written on it has a contrast of 4.5:1 at least, in ink on the ochre and in white on every other

### Requirement: The icon of a category is shown wherever the category is
Wherever the app lists categories (the shelves of the library, « Ranger », in its tree and in what its field finds, the filter « Catégorie », the targets of a merge, the places of « Déplacer vers… », « Organiser ») and wherever it shows the main category of an item (its row in a list of the library, its card, its fiche, the review, « Échecs » of Réglages), it SHALL draw the icon the category displays, in the colour the category displays, or, on a surface filled with that colour (its tile, the header of its page), in the colour written on it, in place of a coloured dot (RG-59, RG-130).

#### Scenario: The shelves show the icon of each category
- **GIVEN** a copy holding Tech with the icon `computer`, Dev under it with `code`, Go under Dev without icon, and a root Photo without icon
- **WHEN** Tech and Dev are unfolded on the shelves
- **THEN** Tech has the computer and Photo the folder, bare, each on its tile in the colour written on it, and Dev and Go have the code icon, bare and smaller, in the colour of their category

#### Scenario: Every list of categories shows the same icons
- **GIVEN** the same copy, with an item in Photo
- **WHEN** « Ranger » with Tech unfolded, then with « dev » typed, the filter « Catégorie », the targets of the merge of Photo, the places where Photo can be moved, and « Organiser » with Tech unfolded, are shown
- **THEN** wherever each is, Tech has the computer in a tinted square and Dev the code icon, bare and smaller, both in the colour of their category

#### Scenario: The category of an item is shown with its icon
- **GIVEN** an item in Dev, with the icon `code`, shown by Aujourd'hui, a list of the library and the review, and a failed item in Dev
- **WHEN** its card, its row, its fiche, the review and Réglages are shown
- **THEN** the code icon is beside « Tech › Dev » in each but the row, bare, it is in a tinted square at the left of the row, and an item without category has none

### Requirement: The icon of a category has one form by place
In a list of categories, a root's icon SHALL be in a rounded square tinted with that colour, and a subcategory's bare and smaller; on a tile and on the header of a page it SHALL be bare, at the size of a root's; beside the category of an item it SHALL be bare, at the size of the path, except at the left of a row of a list, where it is in the tinted square at any level. An icon the app does not know SHALL be drawn as the folder. The icon SHALL follow the text size, without the square at the accessibility text sizes, and MUST NOT be read by VoiceOver: the name of the category is always written beside it (RG-59, RG-130).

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

### Requirement: The colours of the theme are readable
In both themes, every colour the app writes with SHALL have a contrast of 4.5:1 at least on the page, on a card and on a quiet surface; so SHALL what is written on a filled control. A colour that only marks SHALL have 3:1 at least on them, and MUST NOT write a text nor be the only bearer of an information.

#### Scenario: Every text colour is readable on every surface
- **WHEN** the colours of text, muted text, links, success, warning and danger are checked on the page, a card and a quiet surface, in both themes
- **THEN** each pair has a contrast of 4.5:1 at least

#### Scenario: What is written on a filled control is readable
- **WHEN** the texts written on the main button, on a selected control and on the four backgrounds of a swiped row are checked in both themes
- **THEN** each has a contrast of 4.5:1 at least

#### Scenario: Any tinted surface keeps its texts readable
- **WHEN** a card is tinted with any colour, in both themes
- **THEN** the text, the muted text and the links on it have a contrast of 4.5:1 at least

### Requirement: Ink acts, teal links, vermilion signals
The main button SHALL be filled with ink in the light theme and with ivory in the dark one; links and selection SHALL be teal; vermilion SHALL be kept for what waits to be read, in the app and in the widget, whose label, or the header of the widget, still says so.

#### Scenario: The main button is in ink
- **WHEN** « Réessayer » is shown in the light theme, then in the dark one
- **THEN** it is filled with ink, then with ivory, and its text has the colour of the page

#### Scenario: What is unread is marked in vermilion
- **GIVEN** an item to read, and an unread event of the edition
- **WHEN** the row of the first and the line of the second are shown in both themes
- **THEN** each has a vermilion dot, « À lire » is read for the first, and the label of the second still says it is not read

### Requirement: Titles are in the title font
The titles of the screens, of the fiches, of their sections, of the cards of the review and of the messages, the name of a category on its tile and the sentence of the sea of the library SHALL be in Instrument Serif, embedded in the app, never downloaded; every other text, the title of an item in a list, card or row, included, SHALL stay in the iPhone's font. Without that font a title SHALL still be written in full, in bold, in the iPhone's font.

#### Scenario: Titles and texts have each their font
- **WHEN** Aujourd'hui, the shelves of the library, a fiche with its sections, the review and an empty state are shown
- **THEN** their titles, the names on the tiles and the sentence of the sea are in Instrument Serif, and their other texts are not

#### Scenario: A title without its font is still a bold title
- **WHEN** a title is drawn
- **THEN** it asks for the bold weight, which iOS gives in its own font when Instrument Serif is missing

#### Scenario: The build embeds the title font with its licence
- **WHEN** the configuration of the app is evaluated
- **THEN** it embeds a font file that is in the repository, whose family is the one the titles ask for, with its licence beside it

#### Scenario: The large title of a tab follows the text size
- **WHEN** Aujourd'hui is shown at the standard text size, at the largest standard one, then at the largest accessibility one
- **THEN** its large title is in Instrument Serif, at 44, 52, then 78 points

### Requirement: The icon of the app follows the appearance of the home screen
The icon SHALL show the mascot, in one drawing for each appearance of the iOS home screen: light, dark and tinted.

#### Scenario: The icon has its three appearances
- **WHEN** the configuration of the app is evaluated
- **THEN** it gives a light, a dark and a tinted icon, three different images of 1024 × 1024 pixels without transparency

### Requirement: The launch screen shows the mascot until the first screen can be read
At its launch, the app SHALL show the mascot on its line, still, on the background colour of the theme iOS reports, in light and in dark; a theme forced in Réglages SHALL change its colours once, as soon as the choice is read. The launch screen SHALL leave as soon as the first screen, whichever it is, shows what the copy answered, or why it cannot; 4 seconds at most after the app started to run, the screen being then shown as it is. It MUST NOT wait for the network, nor come back while the app runs. It SHALL leave by a fade of 200 milliseconds, the same with reduced motion (RG-97, ADR-0051).

#### Scenario: The launch screen has the colours of the page
- **WHEN** the configuration of the app is evaluated
- **THEN** its launch screen has, in light and in dark, the background token of that theme and the mascot drawn for it, as wide as the widest iPhone

#### Scenario: The launch screen leaves with the first screen readable
- **GIVEN** a copy that holds an item to read, slow to answer
- **WHEN** the app is opened
- **THEN** the launch screen is there until the copy answers, then leaves once, by a fade of 200 milliseconds, the item being in « À lire »

#### Scenario: The launch screen does not wait for the server
- **GIVEN** a copy that holds an item to read, and a server that does not answer
- **WHEN** the app is opened
- **THEN** the launch screen leaves, and the item is in « À lire »

#### Scenario: The first sync is not hidden by the launch screen
- **GIVEN** no copy, and a server slow to answer
- **WHEN** the app is opened
- **THEN** the launch screen leaves before the server answers, and « Première synchronisation » is visible

#### Scenario: A copy that cannot be opened is said at once
- **GIVEN** a copy that cannot be opened
- **WHEN** the app is opened
- **THEN** the launch screen leaves without waiting for its limit, and « Copie locale indisponible » is visible

#### Scenario: The launch screen has a limit
- **GIVEN** a copy that never answers
- **WHEN** 4 seconds pass after the start of the app
- **THEN** the launch screen leaves, and Aujourd'hui shows its date and its buttons

#### Scenario: Opened on an event, the app waits for that event
- **GIVEN** a copy that holds the edition of the day, slow to answer
- **WHEN** the app is opened by the link of one of its events
- **THEN** the launch screen leaves once the title of that event is shown

#### Scenario: The launch screen fades with reduced motion too
- **GIVEN** iOS set to reduce motion
- **WHEN** the app is opened
- **THEN** the launch screen leaves by the same fade

### Requirement: A screen with nothing to show says so in one form
A screen that has nothing to show, or cannot show it, SHALL say it in one form: a drawing, a title read as a header, a short text when the title is not enough, and one button at most, when there is something to do. The drawing SHALL be silent to VoiceOver. The same cause SHALL have the same icon on every screen: a server that does not answer, a refused access, a failure. An error of the server SHALL always offer « Réessayer ». A part of a screen that shows something else SHALL keep its discreet line (RG-97).

#### Scenario: The same cause has the same icon everywhere
- **WHEN** the library without any copy, the review, a shopping list never received and « Ta veille » are shown with a server that does not answer, then with a refused access, then with an error `500`
- **THEN** the four have the same icon for each cause, and « Réessayer »

#### Scenario: What is no longer there is said in the same form
- **WHEN** an item, an event, an edition, a followed event, a source and a topic that the app no longer holds are opened
- **THEN** each screen shows a drawing over « Cet élément n'est plus dans ta bibliothèque. », « Cette édition n'est plus disponible. » twice, « Cette nouvelle suivie n'est plus disponible. », « Cette source n'existe plus. » and « Ce thème n'existe plus. », without any button

#### Scenario: VoiceOver reads the title then the text
- **WHEN** a screen with nothing to show is read by VoiceOver
- **THEN** its title is a header, then come its text and its button, and its drawing is not met

### Requirement: A clock says what waits, a half-filled circle what is being read
The clock SHALL be the icon of what waits only: « Plus tard » and « En attente ». What is being read, a fiche whose place is kept, SHALL have a circle filled by half, on the shortcut « En cours » and on the card « Reprendre la lecture ». « Ne plus reprendre » SHALL have a circle with a cross, beside the empty circle of « Marquer comme non lu » and the checked one of « Marquer comme lu ». « Garder à lire » SHALL have the book of the shortcut « À lire », filled once it is done. None of these icons SHALL be read by VoiceOver: its words always stand beside it (RG-75, RG-101, RG-131, RG-148, RG-162).

#### Scenario: What is being read has the half-filled circle
- **GIVEN** an item in progress at 45 %, with a fiche
- **WHEN** Aujourd'hui, then the shelves, are shown
- **THEN** « Reprendre la lecture » and « En cours » each have the circle filled by half, and neither has a clock

#### Scenario: The clock stays on what waits
- **GIVEN** a pending item, and a review with the card of an item
- **WHEN** the row of the first in the library, then the card of the review, are shown
- **THEN** « En attente » and « Plus tard » each have the clock

#### Scenario: Ne plus reprendre has no clock
- **GIVEN** an item in progress at 45 %, with a fiche
- **WHEN** the menu of its fiche is opened, then its card in « Reprendre la lecture » is swiped to the side
- **THEN** « Ne plus reprendre » has the circle with a cross both times

#### Scenario: Garder à lire has the book of À lire
- **GIVEN** a fiche read to its end
- **WHEN** « Garder à lire » is pressed under « Et maintenant ? », then pressed again
- **THEN** its icon was the book of the shortcut « À lire », then the same filled, then the first again
