# Delta for today

## REMOVED Requirements

### Requirement: « Revue de la nuit » shows what the AI filed since the last review
**Reason**: the block becomes what the scene at the top says first.
**Migration**: replaced by « The scene tells what the AI filed since the last review », which keeps its ten scenarios in the words of the scene.

### Requirement: The block opens the review
**Reason**: the block is no longer one button: the scene has a button of its own.
**Migration**: replaced by « « Faire la revue » opens the review ».

### Requirement: The review of the night holds on one line
**Reason**: the review is no longer a row of the page.
**Migration**: replaced by « What the scene says is never cut ».

### Requirement: Aujourd'hui shows the captures to send first
**Reason**: the scene, which says the review, is above everything.
**Migration**: replaced by « The captures to send come right under the scene », which keeps its two scenarios.

### Requirement: The edition comes between the review and what there is to read
**Reason**: the order of the whole screen is now said in one place.
**Migration**: replaced by « Aujourd'hui keeps one order ».

## ADDED Requirements

### Requirement: The scene says the date and one thing to do
The scene of Aujourd'hui (`today-scene`) SHALL say the date of the day and one thing to do at most, whatever the hour: the review of the night when one waits; else, when an item is in progress, « Tu en étais à N % de « <title> ». » with « Reprendre », which opens it, for the item of « Reprendre la lecture »; else nothing, the date being then its title. While the share read rounds to 0 % it SHALL say « Tu as commencé « <title> ». », without a share. A private item SHALL have its lock beside the sentence, and « privé » in the label of « Reprendre ». It SHALL be read from the copy only, and say the date alone while there is no copy; until the copy answers, the date SHALL be where it is with something to do, over the room of a sentence and its button (RG-70, RG-97, RG-100, RG-101).

#### Scenario: A review that waits comes first
- **GIVEN** a copy with an item analysed since the review, and an item in progress
- **WHEN** Aujourd'hui is shown at 09:00, then at 15:00
- **THEN** the scene offers « Faire la revue » both times and not « Reprendre », and the item in progress is in « Reprendre la lecture » below

#### Scenario: Without a review the reading is offered
- **GIVEN** a copy without any review to do, and « Spring Boot » in progress at 42 %
- **WHEN** « Reprendre » is pressed in the scene
- **THEN** it said « Tu en étais à 42 % de « Spring Boot ». », and the fiche of that item is shown in the tab Aujourd'hui

#### Scenario: An item just begun is said without a share
- **GIVEN** a copy without any review to do, and « Spring Boot » opened, then left at its first lines
- **WHEN** Aujourd'hui is shown
- **THEN** the scene says « Tu as commencé « Spring Boot ». », and its button is read « Reprendre, Spring Boot, en cours »

#### Scenario: A private item in progress has its lock
- **GIVEN** a copy without any review to do, and a private item in progress at 42 %
- **WHEN** Aujourd'hui is shown
- **THEN** a lock is beside the sentence, hidden from VoiceOver, and the button is read « Reprendre, Spring Boot, privé, en cours, 42 % »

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
Pressing « Faire la revue » in the scene SHALL open the review screen in the Aujourd'hui tab; its accessibility label SHALL say its counts (RG-70).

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
« Reprendre la lecture » and the first card of « À lire » SHALL be large: the cover of their item, or its pattern (`item-covers`), with its title written on it. The other cards of « À lire » and the item that comes back up SHALL show it beside their title. A title on a picture SHALL have a contrast of 4.5:1 at least whatever the picture, a white one included. At the accessibility text sizes the cards SHALL have no picture (RG-100, RG-101, RG-147).

#### Scenario: A title is readable on a white picture
- **WHEN** the colour of a title and what is laid under it are checked over a white picture, then over a black one
- **THEN** the contrast is 4.5:1 at least on both

#### Scenario: The cards leave their pictures at the largest texts
- **GIVEN** an item in progress and two items to read, all with a cover
- **WHEN** Aujourd'hui is shown at an accessibility text size
- **THEN** no picture is shown, and the titles of the three cards have no limit of lines

### Requirement: The first card of « À lire » leads
At the standard text sizes the first card of « À lire » SHALL be large, and the others SHALL not. When the first one leaves the block, the next SHALL take its place and be large in the same change, its title and its buttons there at once and its picture alone fading in, at once with reduced motion; when it comes back by « Annuler », it SHALL lead again. At the accessibility text sizes no card SHALL lead (RG-100, RG-137).

#### Scenario: The first card is large, the others are not
- **GIVEN** the default setting, and six items to read, all with a cover
- **WHEN** Aujourd'hui is shown
- **THEN** the card of the newest shows its image over the whole width with its title on it, the four others show theirs beside their title, and each of the five has its two buttons under it

#### Scenario: The next card leads once the first is read
- **GIVEN** the same items, and a server that does not answer
- **WHEN** the first is marked read, and « Annuler » is still offered
- **THEN** the second is the first card and the only large one, and the sixth item came up last, its cover beside its title

#### Scenario: « Annuler » gives its place back to the first card
- **GIVEN** the first card just marked read, the second one large
- **WHEN** « Annuler » is pressed
- **THEN** the first card is back, the only large one, and the second shows its cover beside its title

#### Scenario: Only the picture of the new first card fades in
- **GIVEN** three items to read with a cover
- **WHEN** the first is marked read, then the next one with reduced motion
- **THEN** both times the title and the buttons of the new first card were there at once, and its picture faded in the first time and was there at once the second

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
- **THEN** the other one is shown, and the first is in « Reprendre la lecture »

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

## MODIFIED Requirements

### Requirement: « Reprendre la lecture » shows the item read last
Aujourd'hui SHALL show the item to resume with its title, category path, type, remaining time when known (reading time of the original times what is left, rounded up, 1 at least) and progress, on one large card absent when there is none; pressing it SHALL open the item (RG-25, RG-101).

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
