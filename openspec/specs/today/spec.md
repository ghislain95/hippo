# today Specification

## Purpose
The screen the app opens on: the captures still to send, the night's review to go over and what there is to read today, from the local copy, headed by the budget alert while the monthly budget is reached. Each block is independent and absent when it has nothing to show.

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
With a copy and neither « Reprendre la lecture » nor « À lire », Aujourd'hui SHALL show « Rien à lire » and « Partage un lien, un texte ou une image depuis n'importe quelle appli. Hippo le range dans la nuit. », below the « Revue de la nuit » block when it is shown (RG-01, RG-100).

#### Scenario: Nothing to read
- **GIVEN** a copy synced without any item
- **WHEN** Aujourd'hui is shown
- **THEN** « Rien à lire » and the capture explanation are visible

#### Scenario: Nothing to read under the review block
- **GIVEN** a copy whose only item is read and was analysed since the review date
- **WHEN** Aujourd'hui is shown
- **THEN** the « Revue de la nuit » block is visible, then « Rien à lire »

### Requirement: Aujourd'hui works offline
Aujourd'hui SHALL read the copy only, except the budget alert, which reads the statistics; with the server unreachable, its blocks SHALL be shown as they are (RG-97).

#### Scenario: Aujourd'hui offline shows the copy
- **GIVEN** a copy with an item in progress and an item to read, and a server that does not answer
- **WHEN** Aujourd'hui is shown
- **THEN** both blocks are visible and the line starts with « Hors ligne »

### Requirement: « Revue de la nuit » shows what the AI filed since the last review
Aujourd'hui SHALL show above « Reprendre la lecture », and under the captures to send when there are any, a block « Revue de la nuit » read from the copy only, when at least one item of the copy was analysed after the review date of the copy, or any item was analysed when that date is null. It SHALL count those items and the proposed categories and types of the copy; it MUST be absent when no such item exists, even with proposals left, and while the copy does not know the review date (RG-70, RG-73, RG-97, RG-100).

#### Scenario: The block counts the items filed and the proposals
- **GIVEN** a copy whose review date is 4 December 2026 at 08:12, six items analysed after it, one item analysed before it, a proposed category and a proposed content type
- **WHEN** Aujourd'hui is shown
- **THEN** « Revue de la nuit » and « 6 éléments rangés · 1 catégorie et 1 type proposés » are visible, above « Reprendre la lecture »

#### Scenario: The counts agree in number
- **GIVEN** copies holding, in turn: one item analysed since the review and no proposal; two items and two proposed categories; one item and one proposed type; three items, one proposed category and two proposed types
- **WHEN** Aujourd'hui is shown on each
- **THEN** the block says « 1 élément rangé », « 2 éléments rangés · 2 catégories proposées », « 1 élément rangé · 1 type proposé », « 3 éléments rangés · 1 catégorie et 2 types proposés »

#### Scenario: Before any review every analysed item counts
- **GIVEN** a copy whose last page answered `last_review_at` null, with two analysed items and one item never analysed
- **WHEN** Aujourd'hui is shown
- **THEN** the block says « 2 éléments rangés »

#### Scenario: Proposals alone show no block
- **GIVEN** a copy whose items were all analysed before its review date, and a proposed category
- **WHEN** Aujourd'hui is shown
- **THEN** « Revue de la nuit » is absent

#### Scenario: An item analysed at the very instant of the review date does not count
- **GIVEN** a copy whose last page answered `last_review_at` `2026-12-07T02:01:00.1Z`, and an item whose `analyzed_at` is `2026-12-07T02:01:00.100Z`
- **WHEN** Aujourd'hui is shown
- **THEN** « Revue de la nuit » is absent

#### Scenario: A private item that kept its result counts
- **GIVEN** a copy with one private item analysed since the review date
- **WHEN** Aujourd'hui is shown
- **THEN** the block says « 1 élément rangé »

#### Scenario: A copy that does not know the review date shows no block
- **GIVEN** a copy filled by a server whose last page has no `last_review_at` member, with analysed items
- **WHEN** Aujourd'hui is shown
- **THEN** « Revue de la nuit » is absent

#### Scenario: The block is shown offline
- **GIVEN** a copy with an item analysed since the review date, and a server that does not answer
- **WHEN** Aujourd'hui is shown
- **THEN** the block is visible and the line starts with « Hors ligne »

#### Scenario: A sync that brings only a later review date removes the block
- **GIVEN** Aujourd'hui showing the block for two items analysed at 02:00 and 02:01
- **WHEN** a sync answers one empty last page with `last_review_at` 02:01
- **THEN** « Revue de la nuit » is absent

#### Scenario: A sync that brings an earlier review date shows the block again
- **GIVEN** a copy whose review date is 02:01 and an item analysed at 02:00, without block
- **WHEN** a sync answers one empty last page with `last_review_at` 01:00
- **THEN** the block says « 1 élément rangé »

### Requirement: The block opens the review
Pressing the « Revue de la nuit » block SHALL open the review screen in the Aujourd'hui tab; the block SHALL be one button whose accessibility label says its title and counts (RG-70).

#### Scenario: The block is a button that opens the review
- **GIVEN** a copy with six items analysed since the review date, one proposed category and one proposed type
- **WHEN** the block is read by its role and pressed
- **THEN** it is a button labelled « Revue de la nuit, 6 éléments rangés, 1 catégorie et 1 type proposés », and the review screen is shown in the Aujourd'hui tab

### Requirement: Aujourd'hui alerts when the budget is reached
When Aujourd'hui is shown it SHALL read `GET /api/stats` and, while the last answer says `budget_reached`, head its content with the alert of Réglages, « Budget du mois atteint »; without an answer since launch it SHALL show no alert. Pressing the alert SHALL open Réglages (RG-81).

#### Scenario: The budget reached heads Aujourd'hui
- **GIVEN** statistics with `budget_reached` true, on 7 December in Paris, and a copy with an item to read
- **WHEN** Aujourd'hui is shown
- **THEN** the alert « Budget du mois atteint » with « Plus aucune analyse jusqu'au 1er janvier. Les éléments restent dans la file. » is shown above « À lire »

#### Scenario: No alert under the budget
- **GIVEN** statistics with `budget_reached` false
- **WHEN** Aujourd'hui is shown
- **THEN** no « Budget du mois atteint » is shown

#### Scenario: No alert without an answer
- **GIVEN** a server that does not answer since launch
- **WHEN** Aujourd'hui is shown
- **THEN** no « Budget du mois atteint » is shown and its blocks are visible

#### Scenario: The alert opens Réglages
- **GIVEN** the budget alert shown in Aujourd'hui
- **WHEN** it is pressed
- **THEN** Réglages is shown

### Requirement: Aujourd'hui shows the captures to send first
While captures wait to be sent, Aujourd'hui SHALL show the « À envoyer » block (`capture-screen`) above « Revue de la nuit » and the reading blocks, even before the first sync; « Rien à lire » SHALL NOT depend on it (RG-06, RG-70).

#### Scenario: The captures come before the review
- **GIVEN** a copy whose review has items to show, and a link captured without network
- **WHEN** Aujourd'hui is shown
- **THEN** « À envoyer · 1 » is visible above « Revue de la nuit »

#### Scenario: A capture made before the first sync is shown
- **GIVEN** an app never synced and a server that does not answer
- **WHEN** a note is captured
- **THEN** Aujourd'hui shows « À envoyer · 1 » above the reason why it is empty
