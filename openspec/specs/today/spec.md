# today Specification

## Purpose
The screen the app opens on: the captures still to send, the night's review to go over, the morning edition (`edition-screen`) and what there is to read today, from the local copy, headed by the budget alert while the monthly budget is reached. Each block is independent and absent when it has nothing to show, but for the edition, whose absence may be told (RG-122).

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
« Tout voir » SHALL show the library's list « À lire », without any other filter nor search, whatever the library tab was showing; going back from it SHALL show the shelves (RG-96, RG-100, RG-131).

#### Scenario: Tout voir replaces the filters and the search
- **GIVEN** the shelves searched for `kube` with the filter Épinglés, then the page of Dev filtered on Épinglés and searched for `kube`
- **WHEN** « Tout voir » is pressed from each
- **THEN** the list « À lire » shows every item to read, without any active filter and with an empty search, and going back shows the shelves, not results

#### Scenario: Tout voir leaves an opened item
- **GIVEN** an item opened in the library tab
- **WHEN** « Tout voir » is pressed in Aujourd'hui
- **THEN** the list « À lire » is shown, and going back shows the shelves, not the item

### Requirement: Nothing to read is said without filling
With a copy and neither « Reprendre la lecture », « À lire » nor an edition to read, Aujourd'hui SHALL show « Rien à lire » and « Partage un lien, un texte ou une image depuis n'importe quelle appli. Hippo le range dans la nuit. », below the « Revue de la nuit » and edition blocks when they are shown (RG-01, RG-100, RG-122).

#### Scenario: Nothing to read
- **GIVEN** a copy synced without any item
- **WHEN** Aujourd'hui is shown
- **THEN** « Rien à lire » and the capture explanation are visible

#### Scenario: Nothing to read under the review block
- **GIVEN** a copy whose only item is read and was analysed since the review date
- **WHEN** Aujourd'hui is shown
- **THEN** the « Revue de la nuit » block is visible, then « Rien à lire »

#### Scenario: An edition to read is something to read
- **GIVEN** a copy without any item, and the edition of the day with one event
- **WHEN** Aujourd'hui is shown, then « J'ai terminé » is pressed
- **THEN** « Rien à lire » was absent, then is visible under the folded edition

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

### Requirement: A card tells what the item is
A card of Aujourd'hui SHALL show the title, the kind, the site, the type name and the reading time when known, without an orphan separator; the icon of its category (`app-shell`) and the whole path of its category, from the root down (« Racine › Sous-catégorie »), never cut, when the copy holds the category; a pin when pinned, a lock when private, « Lu » when read, and the progress in percent when in progress (RG-11, RG-59, RG-75, RG-77, RG-130).

#### Scenario: A card shows its category, type and time
- **GIVEN** a link of spring.io in Dev › Java & Spring, of type Article technique, 8 minutes
- **WHEN** its card is shown
- **THEN** « Dev › Java & Spring » and « spring.io · Article technique · 8 min » are visible

#### Scenario: A card without site, type nor time has no orphan separator
- **GIVEN** an image without site, with a type the copy does not hold and no reading time
- **WHEN** its card is shown
- **THEN** its line reads « Image »

#### Scenario: A card shows pin, lock, read and progress
- **GIVEN** a pinned item, a private item, a read item and an item in progress at 45 %
- **WHEN** their cards are shown
- **THEN** they tell « Épinglé », « Privé », « Lu » and « 45 % »

#### Scenario: An invalid category colour falls back to the theme
- **GIVEN** a category whose `display_color` is not a colour
- **WHEN** the card of one of its items is shown
- **THEN** its icon has the theme's accent colour

#### Scenario: A card shows the whole path of a category at any level
- **GIVEN** an item in Spring Boot, under Java & Spring, under Dev, under Tech
- **WHEN** its card is shown
- **THEN** « Tech › Dev › Java & Spring › Spring Boot » is visible and read in its label

### Requirement: A card tells where the item stands
A card of Aujourd'hui SHALL show « En attente » for a pending item; « Échec » for a failed one; « À trier » for an item without category that is private, failed or analysed. An item whose category is not in the copy SHALL show neither path, icon of a category nor « À trier » A link-only item waits for nothing: it SHALL never show « En attente », and « À trier » without a category (RG-12, RG-13, RG-36, RG-125).

#### Scenario: Each state has its badge
- **GIVEN** items without category: a pending link, a private note at `extracted`, a failed link, an analysed link; and items of Dev: an analysed link, a link queued again for analysis, a link whose new analysis failed
- **WHEN** their cards are shown
- **THEN** they show « En attente »; « À trier »; « Échec » and « À trier »; « À trier »; « Dev »; « Dev » and « En attente »; « Dev » and « Échec »

#### Scenario: An item whose category was removed is not À trier
- **GIVEN** an analysed item whose category the copy no longer holds
- **WHEN** its card is shown
- **THEN** it shows neither « À trier » nor a path

#### Scenario: The card of a link-only item is À trier until it is filed
- **GIVEN** two link-only items at `extracted`, one without category and one of Dev
- **WHEN** their cards are shown
- **THEN** the first shows « À trier », the second « Dev » only

### Requirement: A card is one accessible button
A card of Aujourd'hui SHALL be one button whose label holds the whole title, the category path, the type, and every state it shows; the title SHALL be cut after three lines at the standard text sizes only, never at the accessibility sizes. A card of « À lire » SHALL also offer, as custom actions, the actions of its long-press menu but « Ouvrir » (`item-gestures`) (RG-77, RG-11, RG-137).

#### Scenario: A card is read as one button
- **GIVEN** a pinned private item in progress
- **WHEN** its card is shown
- **THEN** it is one button whose label holds its title, path, type, « épinglé », « privé » and « en cours, 45 % »

#### Scenario: A title is never cut at accessibility sizes
- **WHEN** a card is shown at the standard text size, then at an accessibility size
- **THEN** its title is limited to three lines, then not limited

#### Scenario: A card of À lire keeps its label with its actions
- **GIVEN** a pinned item to read of Dev, of type Article technique
- **WHEN** Aujourd'hui is shown
- **THEN** its card is one button whose label holds its title, « Dev », « Article technique » and « épinglé », and whose custom actions are « Ne plus épingler », « Annoter », « Marquer comme lu » and « Corriger… »

### Requirement: A card opens the item's fiche
Pressing a card of Aujourd'hui SHALL open the fiche of its item (`item-fiche`) in the same tab, and going back SHALL show Aujourd'hui (RG-45, RG-75).

#### Scenario: A card opens the fiche of its item in Aujourd'hui
- **GIVEN** « À lire » showing a link with the `tech_article` example fiche
- **WHEN** its card is pressed, then the back button
- **THEN** the TL;DR of its fiche was visible in the tab Aujourd'hui, and Aujourd'hui is shown

### Requirement: The review of the night holds on one line
The « Revue de la nuit » block SHALL show its title and its counts side by side, on one line when they fit, the counts passing under the title otherwise; none SHALL ever be cut: at the accessibility sizes, the moon of the block SHALL give them its width (RG-70).

#### Scenario: The review is one row with its whole text
- **GIVEN** a copy with six items analysed since the review date, a proposed category and a proposed type
- **WHEN** Aujourd'hui is shown at the standard text size, then at an accessibility size
- **THEN** the title and « 6 éléments rangés · 1 catégorie et 1 type proposés » are in one row that may wrap, both visible and without a limit of lines, the moon beside them at the standard size only

### Requirement: The edition comes between the review and what there is to read
The edition block SHALL be under « Revue de la nuit » and above « Reprendre la lecture » and « À lire », whatever its state; it SHALL never hide nor change the other blocks (RG-100, RG-101, RG-122).

#### Scenario: Aujourd'hui is in order
- **GIVEN** a copy with a link to send, an item analysed since the review, an edition to read, an item in progress and an item to read
- **WHEN** Aujourd'hui is shown
- **THEN** « À envoyer », « Revue de la nuit », « L'édition du matin », « Reprendre la lecture » and « À lire » are shown in this order
