## MODIFIED Requirements

### Requirement: The app opens on Aujourd'hui, with its tabs at the bottom
The app SHALL open on Aujourd'hui and show a native tab bar with the tabs Aujourd'hui, Bibliothèque and Explorer, in that order; a tab or a button whose content does not exist yet MUST NOT be shown (decided on 2026-12-03; Explorer comes with its content, change `explore`).

#### Scenario: The app opens on Aujourd'hui
- **WHEN** the app starts
- **THEN** Aujourd'hui is shown, and the tab bar holds Aujourd'hui, Bibliothèque and Explorer, in that order

#### Scenario: A tab keeps its place
- **GIVEN** an item opened in the library
- **WHEN** the user goes to Aujourd'hui, then to Explorer, then back to Bibliothèque by its tab
- **THEN** the item is still shown

#### Scenario: An item link opened from a cold start can go back
- **WHEN** the app starts on the link of an item
- **THEN** the item is shown, and going back shows Aujourd'hui

### Requirement: Réglages opens from every tab
Each tab SHALL show a button labelled « Réglages » that opens Réglages above the tabs; there SHALL be no capture button yet (E5-05).

#### Scenario: Réglages opens from a tab
- **WHEN** the « Réglages » button of Aujourd'hui, then of Bibliothèque, then of Explorer, is pressed
- **THEN** Réglages is shown each time, and no capture button is shown

### Requirement: Text sizes follow the iOS text size setting
Every text the app draws SHALL take its size from the theme's text sizes and SHALL keep font scaling enabled, so that the iOS text size setting (Dynamic Type) enlarges or reduces it. The texts of the native bars (tabs, titles, search) are drawn by iOS; a button the app draws in a native bar may be reduced to fit it.

#### Scenario: Texts of the home screen scale
- **WHEN** Aujourd'hui (the screen the app opens on), the library, an item, Explorer with its tag cloud, the sheet « Nouvelle catégorie » and Réglages are shown
- **THEN** every text has a font size from the theme's text sizes and none disables font scaling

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
- **WHEN** the library is shown
- **THEN** the item is listed in the three states

### Requirement: A full resync is explained
While a full resync runs over a copy, each tab SHALL keep its content and show « La copie locale ne correspond plus au serveur (sauvegarde restaurée ou plus de 30 jours sans synchro). Hippo la recopie en entier. » (RG-98).

#### Scenario: A full resync keeps the content and says why
- **GIVEN** a copy holding an item in the category Cuisine, and the state full resync
- **WHEN** the library, then Aujourd'hui, then Explorer, is shown
- **THEN** the explanation is visible each time, the library still lists the item, and Explorer still lists Cuisine
