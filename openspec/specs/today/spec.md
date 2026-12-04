# today Specification

## Purpose
The screen the app opens on: what there is to read today, from the local copy only. Each block is independent and absent when it has nothing to show.

Terms used below: **the copy** is the app's local copy (`offline-cache`); an item **has a fiche** once analysed, its fiche kept while a new analysis is queued. Every scenario runs in jest on a real SQLite copy filled by fake sync pages.

## Requirements

### Requirement: Aujourd'hui is dated
Aujourd'hui SHALL show the local date in French, its first letter capital, recomputed when the app comes back to the foreground and when the day changes.

#### Scenario: The date of the day is shown
- **GIVEN** now Thursday 3 December 2026 in Paris
- **WHEN** Aujourd'hui is shown
- **THEN** « Jeudi 3 décembre » is visible

#### Scenario: The date follows midnight and the foreground
- **GIVEN** Aujourd'hui shown on 3 December at 23:59
- **WHEN** one minute passes, then the app goes to the background and comes back on 5 December
- **THEN** « Vendredi 4 décembre », then « Samedi 5 décembre », are visible

### Requirement: « Reprendre la lecture » shows the item read last
Aujourd'hui SHALL show the item to resume with its title, category path, type, remaining time when known (reading time of the original times what is left, rounded up, 1 at least) and progress, in a block absent when there is none; pressing it SHALL open the item (RG-25, RG-101).

#### Scenario: The item to resume is shown with what is left
- **GIVEN** an item in progress at 45 % with a reading time of 11 minutes
- **WHEN** Aujourd'hui is shown
- **THEN** « Reprendre la lecture », its title and « encore ~7 min » are visible

#### Scenario: An unknown reading time shows no remaining time
- **GIVEN** an item in progress without reading time
- **WHEN** Aujourd'hui is shown
- **THEN** the block shows its title and no remaining time

#### Scenario: Nothing in progress shows no resume block
- **GIVEN** no item in progress
- **WHEN** Aujourd'hui is shown
- **THEN** « Reprendre la lecture » is absent

### Requirement: « À lire » shows the newest items ready to read
Aujourd'hui SHALL show the items to read that have a fiche, newest capture first, five at most, in a block absent when there is none, with « Tout voir (n) », n being the number of items to read of the library, pending items included (RG-100).

#### Scenario: À lire shows five items at most, newest first
- **GIVEN** seven analysed items to read, two pending items, one item in progress and one read
- **WHEN** Aujourd'hui is shown
- **THEN** the five newest analysed items to read are shown in order, and « Tout voir (9) »

#### Scenario: An item analysed again keeps its place
- **GIVEN** an item to read with a fiche, queued again for analysis
- **WHEN** Aujourd'hui is shown
- **THEN** it is in « À lire », with « En attente »

#### Scenario: Pending items alone show no À lire block
- **GIVEN** twelve pending items only
- **WHEN** Aujourd'hui is shown
- **THEN** the « À lire » block is absent and « Rien à lire » is visible

### Requirement: « Tout voir » opens the library on what is to read
« Tout voir » SHALL show the library's list itself with the filter « À lire » only, replacing any filter and search in place, whatever the library tab was showing (RG-96, RG-100).

#### Scenario: Tout voir replaces the filters and the search
- **GIVEN** the library filtered on Épinglés and searched for `kube`
- **WHEN** « Tout voir » is pressed
- **THEN** the library shows the items to read, with « À lire » as its only filter and an empty search

#### Scenario: Tout voir leaves an opened item
- **GIVEN** an item opened in the library tab
- **WHEN** « Tout voir » is pressed in Aujourd'hui
- **THEN** the library's list is shown, and going back does not show the item

### Requirement: Nothing to read is said without filling
With a copy and neither block, Aujourd'hui SHALL show « Rien à lire » and « Partage un lien, un texte ou une image depuis n'importe quelle appli. Hippo le range dans la nuit. » (RG-01).

#### Scenario: Nothing to read
- **GIVEN** a copy synced without any item
- **WHEN** Aujourd'hui is shown
- **THEN** « Rien à lire » and the capture explanation are visible

### Requirement: Aujourd'hui works offline
Aujourd'hui SHALL read the copy only; with the server unreachable, its blocks SHALL be shown as they are (RG-97).

#### Scenario: Aujourd'hui offline shows the copy
- **GIVEN** a copy with an item in progress and an item to read, and a server that does not answer
- **WHEN** Aujourd'hui is shown
- **THEN** both blocks are visible and the line starts with « Hors ligne »
