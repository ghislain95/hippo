# today Specification

## Purpose
The screen the app opens on: the captures still to send, the night's review to go over, the morning edition (`edition-screen`) and what there is to read today, as a pile of cards gone through one at a time (RG-100), down to one item forgotten (RG-151), and, some Sundays, the item a bottle gives back (RG-167), from the local copy, headed by the budget alert while the monthly budget is reached. Each block is independent and absent when it has nothing to show, but for the edition, whose absence may be told (RG-122). A fast scroll stretches the page under its scene. The sea that « Faire la revue » makes rise is in `rising-sea`.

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
Aujourd'hui SHALL show the item to resume with its title, category path, type, remaining time when known (reading time of the original times what is left, rounded up, 1 at least) and progress, on one large card absent when there is none; pressing it SHALL open the item. Only an item whose place is kept SHALL be there: opened, its end not reached, and read up to a percentage that rounds to 1 % or more (RG-25, RG-75, RG-101).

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

#### Scenario: The card to resume is a large cover
- **GIVEN** an item in progress with the cover C1, and one item to read
- **WHEN** Aujourd'hui is shown
- **THEN** the card of « Reprendre la lecture » shows the image C1 over the whole width, its title on it, and its progress under it

#### Scenario: A fiche left at its very top is not to resume
- **GIVEN** an item in progress at 0 % read last, and another in progress at 20 % read the day before
- **WHEN** Aujourd'hui is shown, then the second one is finished
- **THEN** « Reprendre la lecture » shows the second, then is absent

### Requirement: « À lire » shows the newest items ready to read
Aujourd'hui SHALL show the items to read that have a fiche as one pile of cards, the newest capture on top, five at most, in a block absent when there is none: one card is whole, the others are behind it. With two or more, the block SHALL say the place of the card in front, « 1 sur 5 ». It SHALL have « Tout voir (n) », n being the number of items to read of the library, pending items included (RG-100).

#### Scenario: À lire shows five items at most, newest first
- **GIVEN** seven analysed items to read, two pending items, one item in progress and one read
- **WHEN** Aujourd'hui is shown, then « Suivante » pressed until the first card is back
- **THEN** the five newest analysed items to read were in front in order, one at a time, with « 1 sur 5 » to « 5 sur 5 », and « Tout voir (9) » was there all along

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

### Requirement: Aujourd'hui alerts when the budget is reached
When Aujourd'hui is shown it SHALL read `GET /api/stats` and, while the last answer says `budget_reached`, show the alert of Réglages, « Budget du mois atteint », right under the scene and its sync line, above everything else; without an answer since launch it SHALL show no alert. Pressing the alert SHALL open Réglages (RG-81).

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

### Requirement: A card tells what the item is
A card of Aujourd'hui SHALL show the title, the kind, the site, the type name and the reading time when known, without an orphan separator; the icon of its category (`app-shell`) and the whole path of its category, from the root down (« Racine › Sous-catégorie »), never cut, when the copy holds the category; a pin when pinned, a lock when private, « Lu » when read, which an item is once opened, and beside it the progress in percent when its place is kept (RG-11, RG-59, RG-75, RG-77, RG-130).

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
- **THEN** they tell « Épinglé », « Privé », « Lu », and « Lu » with « 45 % »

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
A card of Aujourd'hui SHALL be one button whose label holds the whole title, the category path, the type, and every state it shows; the title SHALL be cut after three lines at the standard text sizes only, never at the accessibility sizes. The card in front of « À lire » SHALL also say its place, and offer, as custom actions, the actions of its long-press menu but « Ouvrir », then « Suivante » (`item-gestures`) (RG-77, RG-11, RG-100, RG-137).

#### Scenario: A card is read as one button
- **GIVEN** a pinned private item in progress
- **WHEN** its card is shown
- **THEN** it is one button whose label holds its title, path, type, « épinglé », « privé » and « lu, laissé à 45 % »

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

### Requirement: The scene tells what the AI filed since the last review
The scene SHALL say « Revue de la nuit », « J'ai rangé N éléments. » and, when there are some, the proposed categories and types, read from the copy only, when at least one item of the copy was analysed after the review date of the copy, or any item was analysed when that date is null. It SHALL count those items and the proposed categories and types of the copy; it MUST say none of it when no such item exists, even with proposals left, and while the copy does not know the review date (RG-70, RG-73, RG-97, RG-100).

#### Scenario: The scene counts the items filed and the proposals
- **GIVEN** a copy whose review date is 4 December 2026 at 08:12, six items analysed after it, one item analysed before it, a proposed category and a proposed content type
- **WHEN** Aujourd'hui is shown
- **THEN** « Revue de la nuit », « J'ai rangé 6 éléments. » and « 1 catégorie et 1 type proposés » are visible in the scene

#### Scenario: The counts agree in number
- **GIVEN** copies holding, in turn: one item analysed since the review and no proposal; two items and two proposed categories; one item and one proposed type; three items, one proposed category and two proposed types
- **WHEN** Aujourd'hui is shown on each
- **THEN** the scene says « J'ai rangé 1 élément. » alone, « J'ai rangé 2 éléments. » with « 2 catégories proposées », « J'ai rangé 1 élément. » with « 1 type proposé », « J'ai rangé 3 éléments. » with « 1 catégorie et 2 types proposés »

#### Scenario: Before any review every analysed item counts
- **GIVEN** a copy whose last page answered `last_review_at` null, with two analysed items and one item never analysed
- **WHEN** Aujourd'hui is shown
- **THEN** the scene says « J'ai rangé 2 éléments. »

#### Scenario: Proposals alone say nothing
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
- **THEN** the scene says « J'ai rangé 1 élément. »

#### Scenario: A copy that does not know the review date says nothing of a review
- **GIVEN** a copy filled by a server whose last page has no `last_review_at` member, with analysed items
- **WHEN** Aujourd'hui is shown
- **THEN** « Revue de la nuit » is absent

#### Scenario: The review that waits is said offline
- **GIVEN** a copy with an item analysed since the review date, and a server that does not answer
- **WHEN** Aujourd'hui is shown
- **THEN** « Revue de la nuit » is visible and the line starts with « Hors ligne »

#### Scenario: A sync that brings only a later review date takes the review away
- **GIVEN** Aujourd'hui showing « Revue de la nuit » for two items analysed at 02:00 and 02:01
- **WHEN** a sync answers one empty last page with `last_review_at` 02:01
- **THEN** « Revue de la nuit » is absent

#### Scenario: A sync that brings an earlier review date says the review again
- **GIVEN** a copy whose review date is 02:01 and an item analysed at 02:00, without « Revue de la nuit »
- **WHEN** a sync answers one empty last page with `last_review_at` 01:00
- **THEN** the scene says « J'ai rangé 1 élément. »

### Requirement: « Faire la revue » opens the review
Pressing « Faire la revue » in the scene SHALL open the review screen in the Aujourd'hui tab, under the sea that rises (`rising-sea`); its accessibility label SHALL say its counts (RG-70).

#### Scenario: The button of the scene opens the review
- **GIVEN** a copy with six items analysed since the review date, one proposed category and one proposed type
- **WHEN** « Faire la revue » is read by its role and pressed
- **THEN** it is a button labelled « Faire la revue, 6 éléments rangés, 1 catégorie et 1 type proposés », and the review screen is shown in the Aujourd'hui tab

### Requirement: What the scene says is never cut
The counts, the proposals and the button of the scene SHALL never be cut. The title of an item to resume SHALL be cut after four lines at the standard text sizes only, its label being always whole (RG-70, RG-101).

#### Scenario: The counts are whole at any text size
- **GIVEN** a copy with six items analysed since the review date, a proposed category and a proposed type
- **WHEN** Aujourd'hui is shown at the standard text size, then at the largest accessibility one
- **THEN** the sentence, the proposals and the button have no limit of lines

#### Scenario: A long title to resume is whole at an accessibility size
- **GIVEN** an item in progress with a title of 300 characters, and no review to do
- **WHEN** Aujourd'hui is shown at the standard text size, then at an accessibility one
- **THEN** the sentence is limited to four lines, then not limited, and its label holds the whole title both times

### Requirement: The captures to send come right under the scene
While captures wait to be sent, Aujourd'hui SHALL show the « À envoyer » block (`capture-screen`) under the scene, the sync line and the budget alert, above the edition and the reading blocks, even before the first sync; « Rien à lire » SHALL NOT depend on it (RG-06).

#### Scenario: The captures come before the edition
- **GIVEN** a copy whose review has items to show, an edition to read, and a link captured without network
- **WHEN** Aujourd'hui is shown
- **THEN** « À envoyer · 1 » is visible under « Revue de la nuit » and above « L'édition du matin »

#### Scenario: A capture made before the first sync is shown
- **GIVEN** an app never synced and a server that does not answer
- **WHEN** a note is captured
- **THEN** Aujourd'hui shows « À envoyer · 1 » above the reason why it is empty

### Requirement: Aujourd'hui keeps one order
Aujourd'hui SHALL show, each only when it has something to show: the scene, the sync line, the budget alert, « À envoyer », the edition block, « Reprendre la lecture », « À lire », then the item that comes back up. The edition block, whatever its state, SHALL never hide nor change the other blocks (RG-100, RG-101, RG-122, RG-151).

#### Scenario: Aujourd'hui is in order
- **GIVEN** a copy with a link to send, an item analysed since the review, an edition to read, an item in progress, and seven items to read, the two oldest captured 40 days ago
- **WHEN** Aujourd'hui is shown
- **THEN** « Revue de la nuit », « À envoyer », « L'édition du matin », « Reprendre la lecture », « À lire » and « Remonté à la surface » are shown in this order

### Requirement: The large cards of Aujourd'hui carry their title on their cover
« Reprendre la lecture » and the cards of « À lire » SHALL be large: the cover of their item, or its pattern (`item-covers`), with its title written on it. The item that comes back up SHALL show it beside its title. A title on a picture SHALL have a contrast of 4.5:1 at least whatever the picture, a white one included. At the accessibility text sizes the cards SHALL have no picture (RG-100, RG-101, RG-147).

#### Scenario: A title is readable on a white picture
- **WHEN** the colour of a title and what is laid under it are checked over a white picture, then over a black one
- **THEN** the contrast is 4.5:1 at least on both

#### Scenario: The cards leave their pictures at the largest texts
- **GIVEN** an item in progress and two items to read, all with a cover
- **WHEN** Aujourd'hui is shown at an accessibility text size
- **THEN** no picture is shown, and the titles of the cards have no limit of lines, that of the second item to read once it is in front too

### Requirement: An item forgotten comes back up
Aujourd'hui SHALL show last, under « Remonté à la surface », one item to read that has a fiche, was captured more than 30 days ago, and is not among those of « À lire »: drawn from the copy, without the network nor the AI, the same all day by the date of the phone unless an item enters the draw or leaves it, and the same on every iPhone whose copy holds the same items. An item that enters SHALL take its place or change nothing, and one that leaves SHALL change nothing unless it is the one shown. The 30 days SHALL be counted in days of the phone, so that no item becomes old enough in the middle of one. Once it is no longer to read, which opening it is enough for, another SHALL take its place; without any, the block SHALL be absent. It SHALL say how long ago the item was captured, and open its fiche; it has neither swipe, button nor menu (RG-75, RG-100, RG-151).

#### Scenario: An old item comes back up
- **GIVEN** five items to read captured this week and one captured 61 days ago, all with a fiche, and a server that does not answer
- **WHEN** Aujourd'hui is shown, and the card under « Remonté à la surface » pressed
- **THEN** it was the item of 61 days ago, with « Capturé il y a 2 mois, toujours à lire », and its fiche is shown in the tab Aujourd'hui

#### Scenario: The same item stays all day
- **GIVEN** five recent items to read and twenty captured more than 30 days ago
- **WHEN** Aujourd'hui is shown at 08:00, then at 22:00 after a restart, then on a second iPhone whose copy holds the same items
- **THEN** the same item is shown the three times

#### Scenario: The item shown stays while others come and go
- **GIVEN** five recent items to read and twenty captured more than 30 days ago, one of them shown
- **WHEN** the nineteen others are deleted one by one
- **THEN** the same item is shown after each

#### Scenario: Another day draws again
- **GIVEN** the same twenty-five items
- **WHEN** Aujourd'hui is shown on ten days in a row
- **THEN** more than one item was shown

#### Scenario: An item opened gives its place
- **GIVEN** two items captured more than 30 days ago, one of them shown
- **WHEN** the one shown is opened, then closed
- **THEN** the other one is shown, and the first, read, is in neither « À lire » nor « Reprendre la lecture »

#### Scenario: What À lire shows does not come back up
- **GIVEN** three items to read, all captured more than 30 days ago
- **WHEN** Aujourd'hui is shown
- **THEN** the three are in « À lire », and « Remonté à la surface » is absent

#### Scenario: Neither recent, pending nor read items come back up
- **GIVEN** five recent items to read, one captured 30 days ago to the minute, and three older ones: one without a fiche, one read, one in progress
- **WHEN** Aujourd'hui is shown
- **THEN** « Remonté à la surface » is absent

#### Scenario: An item becomes old enough at midnight
- **GIVEN** five recent items to read, and one captured on 16 November at 00:00
- **WHEN** Aujourd'hui is shown on 16 December at 23:59, then on 17 December at 00:00
- **THEN** « Remonté à la surface » is absent, then shows it

#### Scenario: A private item may come back up
- **GIVEN** five recent items to read, and a private one with a fiche captured 40 days ago
- **WHEN** Aujourd'hui is shown
- **THEN** it is shown with its lock, and the server received no request about it but the one for its cover, when it has one

### Requirement: The scene says the date and at most one thing to do
The scene of Aujourd'hui (`today-scene`) SHALL say the date of the day and one thing to do at most, whatever the hour: the review of the night when one waits; else, when a fiche is to resume, « Tu en étais à N % de « <title> ». » with « Reprendre », which opens it, for the item of « Reprendre la lecture »; else nothing, the date being then its title. A private item SHALL have its lock beside the sentence, and « privé » in the label of « Reprendre ». It SHALL be read from the copy only, and say the date alone while there is no copy; until the copy answers, the date SHALL be where it is with something to do, over the room of a sentence and its button (RG-70, RG-97, RG-100, RG-101).

#### Scenario: A review that waits comes first
- **GIVEN** a copy with an item analysed since the review, and an item in progress
- **WHEN** Aujourd'hui is shown at 09:00, then at 15:00
- **THEN** the scene offers « Faire la revue » both times and not « Reprendre », and the item in progress is in « Reprendre la lecture » below

#### Scenario: Without a review the reading is offered
- **GIVEN** a copy without any review to do, and « Spring Boot » in progress at 42 %
- **WHEN** « Reprendre » is pressed in the scene
- **THEN** it said « Tu en étais à 42 % de « Spring Boot ». », and the fiche of that item is shown in the tab Aujourd'hui

#### Scenario: A private item in progress has its lock
- **GIVEN** a copy without any review to do, and a private item in progress at 42 %
- **WHEN** Aujourd'hui is shown
- **THEN** a lock is beside the sentence, hidden from VoiceOver, and the button is read « Reprendre, Spring Boot, privé, laissé à 42 % »

#### Scenario: The scene does not move as the copy opens
- **GIVEN** a copy with a review to do, which takes a moment to open
- **WHEN** the app is launched
- **THEN** the date is in the sky from the first drawing, and still there once the review is said

#### Scenario: With nothing to do the date is the title
- **GIVEN** a copy without any review to do nor item in progress, on Thursday 3 December 2026
- **WHEN** Aujourd'hui is shown
- **THEN** « Jeudi 3 décembre » is the header of the scene, once, and the scene has no button

#### Scenario: Before the first sync the scene says the date only
- **GIVEN** an app never synced and a server that does not answer
- **WHEN** Aujourd'hui is shown
- **THEN** the scene says the date without a button, above the reason why the screen is empty

#### Scenario: A fiche left at its very top is not offered
- **GIVEN** a copy without any review to do, and « Spring Boot » opened, then left without a scroll
- **WHEN** Aujourd'hui is shown
- **THEN** the date is the header of the scene, which has no button

### Requirement: The pile of « À lire » is gone through without an action
« Suivante », beside the place of the card in front, SHALL bring the next card in front and put the one passed behind the last: after the last card comes the first. It MUST NOT write nor change anything. With one item there SHALL be neither a place nor « Suivante ». The card in front SHALL stay in front while other cards leave the pile or come behind it, and when Aujourd'hui is left and shown again; an item newer than all those of the pile SHALL come in front, unless a finger is on the card there: it then waits for its turn. When the item of the card in front leaves, opened or no longer to read, the one that followed it SHALL be in front (RG-75, RG-100).

#### Scenario: « Suivante » passes a card and writes nothing
- **GIVEN** three items to read, and a server that does not answer
- **WHEN** « Suivante » is pressed
- **THEN** the second item is in front with « 2 sur 3 », the three are still to read, no message is shown, and nothing was queued

#### Scenario: After the last card comes the first
- **GIVEN** two items to read
- **WHEN** « Suivante » is pressed twice
- **THEN** the second item was in front, then the first is again, with « 1 sur 2 »

#### Scenario: One item alone has neither a place nor « Suivante »
- **GIVEN** one item to read
- **WHEN** Aujourd'hui is shown
- **THEN** its card has its two buttons, and neither « 1 sur 1 » nor « Suivante » is there

#### Scenario: The card in front stays while another leaves the pile
- **GIVEN** three items to read, the second in front
- **WHEN** a sync brings the first read
- **THEN** the second is still in front, with « 1 sur 2 »

#### Scenario: A newer item comes in front
- **GIVEN** three items to read, the second in front
- **WHEN** a sync brings a newer item with a fiche
- **THEN** it is in front, with « 1 sur 4 »

#### Scenario: A newer item waits while a finger is on the card in front
- **GIVEN** three items to read, and a finger that rests on the card in front
- **WHEN** a sync brings a newer item with a fiche, then the finger is lifted
- **THEN** the first card is still in front, with « 2 sur 4 »

#### Scenario: The next card is in front once a fiche is closed
- **GIVEN** three items to read
- **WHEN** the card in front is touched, and its fiche closed
- **THEN** the second item is in front, with « 1 sur 2 »

### Requirement: The next card of « À lire » is there at once
The card after the one in front SHALL be drawn whole behind it. When the one in front leaves, by an action or by « Suivante », the next SHALL take its place at once, its title, its picture and the buttons under it usable before the other is out of sight. An item that comes back, by « Annuler » or because the iPhone could not keep the action, SHALL be in front again (RG-100, RG-137).

#### Scenario: The next card is in front once the first is read
- **GIVEN** the default setting, six items to read, all with a cover, and a server that does not answer
- **WHEN** the first is marked read, and « Annuler » is still offered
- **THEN** the second is in front with « 1 sur 5 », its cover, which was drawn already, over the whole width, « Lu » under it reads it, and the sixth item came last in the pile

#### Scenario: « Annuler » puts the card back in front
- **GIVEN** the first card just marked read, the second in front
- **WHEN** « Annuler » is pressed
- **THEN** the first is in front again, with « 1 sur 5 », and the second is the next one

#### Scenario: A card that could not be marked read comes back
- **GIVEN** two items to read, and a copy that cannot be written
- **WHEN** the card in front is swiped to the right beyond a third
- **THEN** it is in front again, at its place, and the iPhone says that nothing was kept

### Requirement: The pile fans out as it comes up the screen
At the standard text sizes, as the pile comes up the screen, the cards behind the one in front SHALL show above it, turned a little to one side, then to the other: the next one by the top of its picture, the one after by a sheet of the colour of its category. They SHALL be hidden behind it while the pile is at the bottom of the screen, and MUST NOT go over the title of the block. With reduced motion and at the accessibility text sizes the pile SHALL NOT fan out (RG-100, ADR-0051).

#### Scenario: The cards behind come out as the pile comes up
- **GIVEN** three items to read, each in a category of its own
- **WHEN** Aujourd'hui is scrolled until the pile, which was at the bottom of the screen, is in its middle
- **THEN** the two behind were hidden, then show above the first by some points, turned each to its side, the third by a sheet of the colour of its category, and neither reaches « À lire »

#### Scenario: The pile does not fan out with reduced motion
- **GIVEN** iOS set to reduce motion, and three items to read
- **WHEN** Aujourd'hui is scrolled to the pile
- **THEN** no card is turned nor shows above the one in front

### Requirement: Aujourd'hui is stretched by a fast scroll
While Aujourd'hui is scrolled fast, its blocks, from the first room of the ink thread on, SHALL spread by a part of the speed, 34 points at most for each, so that the room between two of them grows and none ever goes over another, and be at their place again within half a second once the scroll stops. The scene and what is above that room SHALL NOT move. Nothing SHALL move at rest, out of sight, when the page is pulled below its top, at the accessibility text sizes, nor with reduced motion; the previous mornings SHALL NOT be stretched (ADR-0051).

#### Scenario: The blocks of Aujourd'hui spread and never overlap
- **GIVEN** Aujourd'hui with an edition of two sections, an item in progress, items to read and an item that comes back up
- **WHEN** it is thrown down, then up, at 3 000 points a second
- **THEN** at each image each block in sight is moved by 34 points at most, and by no less than the one above it

#### Scenario: The blocks of Aujourd'hui are back once the scroll stops
- **GIVEN** Aujourd'hui thrown at 3 000 points a second
- **WHEN** the finger stops it, and half a second goes by
- **THEN** every block is at its place, and nothing is written any more

#### Scenario: The scene keeps its place under a fast scroll
- **GIVEN** a server that does not answer, and a link to send
- **WHEN** Aujourd'hui is thrown up at 3 000 points a second
- **THEN** neither the scene, « Hors ligne » nor « À envoyer » is moved, and no block goes over them

#### Scenario: Aujourd'hui is one block with reduced motion and with large texts
- **WHEN** Aujourd'hui is thrown at 3 000 points a second with reduced motion, then at an accessibility text size
- **THEN** no block leaves its place

#### Scenario: A previous morning is not stretched
- **WHEN** an edition opened from « Matins précédents » is thrown at 3 000 points a second
- **THEN** none of its sections leaves its place

### Requirement: A Sunday may bring a bottle
On a Sunday, by the clock of the iPhone, Aujourd'hui SHALL hold a bottle when the copy has an item for it: an item « Lu » with a fiche, other than the one of « Reprendre la lecture », whose last reading is more than 30 days old, and whose own Sunday it is. Each reading SHALL give an item one Sunday, among the eight that follow these 30 days, the same on every iPhone; among the items of a Sunday, one SHALL be drawn. Ignored, an item MUST NOT come back in a bottle until it is read again. Nothing SHALL be stored nor sent for it (RG-97, RG-167).

#### Scenario: A bottle comes on the Sunday of an item only
- **GIVEN** an item read 40 days ago and not since
- **WHEN** the bottle of each day of the next twelve weeks is asked for
- **THEN** it holds this item on one day, a Sunday, and is absent on all the others

#### Scenario: What was read lately, or never, is in no bottle
- **GIVEN** an item read 20 days ago, an item to read captured 100 days ago, and an item read 40 days ago without a fiche
- **WHEN** the bottle of each Sunday of the next three weeks is asked for
- **THEN** none holds the first before its 30 days, and none ever holds the two others

#### Scenario: Read again, an item waits for another Sunday
- **GIVEN** an item in the bottle of a Sunday
- **WHEN** it is read again that day, and the bottle is asked for on the four next Sundays
- **THEN** it is in none of them

#### Scenario: What is to be resumed is not in the bottle too
- **GIVEN** a Sunday, and two items whose Sunday it is, one of them in « Reprendre la lecture »
- **WHEN** the bottle is asked for
- **THEN** it holds the other one

### Requirement: The bottle gives back what it holds
The bottle SHALL be a button, « Une bouteille à la mer ». Touched, a card SHALL unfold under the scene, with the title of the item, its lock when it is private, and when it was last read, « Lu le 14 mars, et gardé depuis »; touched again, it SHALL fold back. The card SHALL open the fiche, which grows from it. No count, badge nor notification SHALL speak of the bottle (RG-167).

#### Scenario: The bottle is opened, then its fiche
- **GIVEN** a Sunday with a bottle, its item read on 14 March
- **WHEN** the bottle is touched, then the card
- **THEN** nothing of the item was shown before, the card said its title and « Lu le 14 mars, et gardé depuis », and its fiche is open

#### Scenario: The bottle is closed again
- **GIVEN** a bottle whose card is unfolded
- **WHEN** the bottle is touched again
- **THEN** the card is gone, and VoiceOver reads the bottle as folded

#### Scenario: Without a bottle nothing changes
- **GIVEN** a Sunday without any item for it, then a Monday
- **WHEN** Aujourd'hui is shown
- **THEN** there is neither a bottle on the sea nor an empty place in the page
