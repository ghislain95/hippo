# library Specification

## Purpose
The library screen: every item of the local copy as a card, with its search, filters and states; a card opens the item's fiche (`item-fiche`).

Terms used below: **the copy** is the app's local copy (`offline-cache`), the only thing the library reads; a **pending** item is in the analysis queue (`queued`, `extracted`, `submitted`) and not private. Every scenario runs in jest on a real SQLite copy filled by fake sync pages.

## Requirements

### Requirement: The library lists every item as a card, newest first
The library SHALL list the copy's items, newest capture first, private ones included, the next ones as the user scrolls, and SHALL follow every sync without losing nor repeating a card (RG-11, RG-96, RG-97).

#### Scenario: Cards are listed newest first
- **GIVEN** three items stored out of order
- **WHEN** the library is shown
- **THEN** their titles are listed newest capture first

#### Scenario: Scrolling lists the next items
- **GIVEN** 120 items
- **WHEN** the library is shown and scrolled to its end until nothing more comes
- **THEN** the 120 items are listed once each

#### Scenario: A sync updates the list without repeating a card
- **GIVEN** the library scrolled to 100 items
- **WHEN** a sync adds an item and removes another
- **THEN** the new item comes first, the removed one is gone, and no item is listed twice

### Requirement: A card tells what the item is
A card SHALL show the title, the kind, the site, the type name and the reading time when known, without an orphan separator; the icon of its category (`app-shell`) and the whole path of its category, from the root down (« Racine › Sous-catégorie »), never cut, when the copy holds the category; a pin when pinned, a lock when private, « Lu » when read, and the progress in percent when in progress (RG-11, RG-59, RG-75, RG-77, RG-130).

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
A card SHALL show « En attente » for a pending item; « Échec » for a failed one; « À trier » for an item without category that is private, failed or analysed. An item whose category is not in the copy SHALL show neither path, icon of a category nor « À trier » (RG-12, RG-13, RG-36).

#### Scenario: Each state has its badge
- **GIVEN** items without category: a pending link, a private note at `extracted`, a failed link, an analysed link; and items of Dev: an analysed link, a link queued again for analysis, a link whose new analysis failed
- **WHEN** their cards are shown
- **THEN** they show « En attente »; « À trier »; « Échec » and « À trier »; « À trier »; « Dev »; « Dev » and « En attente »; « Dev » and « Échec »

#### Scenario: An item whose category was removed is not À trier
- **GIVEN** an analysed item whose category the copy no longer holds
- **WHEN** its card is shown
- **THEN** it shows neither « À trier » nor a path

### Requirement: A card is one accessible button
A card SHALL be one button whose label holds the whole title, the category path, the type, and every state it shows; the title SHALL be cut after three lines at the standard text sizes only, never at the accessibility sizes.

#### Scenario: A card is read as one button
- **GIVEN** a pinned private item in progress
- **WHEN** its card is shown
- **THEN** it is one button whose label holds its title, path, type, « épinglé », « privé » and « en cours, 45 % »

#### Scenario: A title is never cut at accessibility sizes
- **WHEN** a card is shown at the standard text size, then at an accessibility size
- **THEN** its title is limited to three lines, then not limited

### Requirement: The search is local and follows the typing
The library SHALL search the copy as the user types, offline included, with its filters; the words found SHALL be marked in the titles at the start of their words, accents and case ignored, the text of the title unchanged; a blank search lists everything (RG-95, RG-97).

#### Scenario: Typing searches the copy
- **GIVEN** items titled « Kubernetes en production » and « Tarte tatin »
- **WHEN** `kube` is typed
- **THEN** only the first is listed, « 1 résultat » is visible, and no request was sent

#### Scenario: Found words are marked without changing the title
- **GIVEN** titles « Crème brûlée » written with composed then decomposed accents, « Cœur de C++ », « Microservices » and « 👩‍🍳 Cuisine »
- **WHEN** they are marked for `creme`, `c++`, `service` and `cui`
- **THEN** the marked parts are « Crème » twice, « C » at the start of « Cœur » and « C », nothing, and « Cui », and each title reads as before

#### Scenario: Clearing the search lists everything
- **GIVEN** the library searched for `kube`
- **WHEN** the search is cleared, then two spaces are typed
- **THEN** every item is listed both times

#### Scenario: The previous list stays while a search is read
- **GIVEN** the library listing items
- **WHEN** a search that matches some of them is typed and not read yet
- **THEN** « Aucun résultat » is not shown

### Requirement: Filters are chips that combine and can be removed
The library SHALL filter by Épinglés, À lire, En cours, Lu, À trier, type, category and tags; À lire, En cours and Lu replace each other, type and category hold one choice, tags are all required; an active filter SHALL be removed by its chip, even when what it names is no longer in the copy (RG-13, RG-96).

#### Scenario: Filters combine
- **GIVEN** items that Épinglés and the type Recette tell apart
- **WHEN** both filters are chosen
- **THEN** only the pinned recipes are listed, and both chips are selected

#### Scenario: Reading statuses replace each other
- **GIVEN** the filter « À lire »
- **WHEN** « En cours » is chosen
- **THEN** only « En cours » is selected

#### Scenario: A category includes its subcategories
- **GIVEN** items in Dev, in Dev › Java & Spring and in Cuisine
- **WHEN** Dev is chosen in the category sheet
- **THEN** the first two items are listed, and the chip reads « Dev »

#### Scenario: Several tags are all required
- **WHEN** two tags are chosen in the tag sheet
- **THEN** only the items carrying both are listed

#### Scenario: A filter whose target disappeared is removable
- **GIVEN** the filter on tag `helm`
- **WHEN** a sync removes the tag
- **THEN** the list is empty, the chip still reads « helm », and pressing it lists everything

#### Scenario: A sheet clears its filter
- **GIVEN** a category chosen
- **WHEN** « Effacer » is pressed in the category sheet
- **THEN** no category filter remains

#### Scenario: Filters stay when the tab changes
- **GIVEN** the filter « Épinglés »
- **WHEN** the user goes to Aujourd'hui and back by the tab
- **THEN** « Épinglés » is still selected

#### Scenario: A sheet without choice says so
- **GIVEN** a copy without any tag
- **WHEN** the tag sheet is opened
- **THEN** « Aucun tag » is visible

### Requirement: A change of what is listed shows its beginning
A change of the filters or of the search, and « Tout voir », SHALL bring the list back to its top and the row of chips back to the active filters, which come first; a change of the copy MUST NOT move the list (RG-95, RG-96).

#### Scenario: A change of the filters or of the search goes back to the top
- **GIVEN** the library scrolled down
- **WHEN** a search is typed, then changed, then a filter is chosen
- **THEN** the list is brought back to its top each time it is not there

#### Scenario: The active filters are shown when they change
- **GIVEN** the row of chips scrolled to its end
- **WHEN** a tag is chosen in its sheet, then a category, then another category
- **THEN** the row of chips is brought back to its start each time

### Requirement: The sheets list the choices with their counts
The sheets SHALL list the categories as a tree, the types and the tags, each with its number of items of the copy, the proposed ones included; VoiceOver SHALL read where a subcategory is after its name, as Explorer does (RG-51, RG-57, RG-58, RG-73).

#### Scenario: The category sheet lists the tree with counts
- **GIVEN** one item in Dev and two in Dev › Java & Spring
- **WHEN** the category sheet is opened
- **THEN** Dev shows 3 and, under it, Java & Spring shows 2

#### Scenario: The category sheet tells apart two categories of the same name
- **GIVEN** a copy holding Tech, Dev under it and Outils under Dev, and Maison, with its own subcategory Outils
- **WHEN** the category sheet is opened
- **THEN** one is read « Outils, dans Tech › Dev » and the other « Outils, dans Maison », both show « Outils » only, and Maison is read without a place

### Requirement: The results are counted
With a search or a filter, the library SHALL show the number of items found (« 1 résultat », « 2 résultats »), and none without (RG-96).

#### Scenario: The count follows the filters
- **GIVEN** three items, two of them pinned
- **WHEN** the library is shown, then filtered on Épinglés
- **THEN** no count, then « 2 résultats », is visible

### Requirement: An empty list says why
With a copy, an empty list SHALL say « Aucun résultat » with the reason (the words, the filters, or both) and « Retirer les filtres », which clears the filters and the search, when a search or a filter is active; « Bibliothèque vide » with the capture explanation otherwise (RG-96).

#### Scenario: No result says why
- **WHEN** a search alone, a filter alone, then both find nothing
- **THEN** « Aucun résultat » comes with « Aucun élément ne contient tous ces mots. », « Aucun élément ne correspond à ces filtres. », « Aucun élément ne contient tous ces mots avec ces filtres. »

#### Scenario: Retirer les filtres clears everything
- **GIVEN** a search and a filter that find nothing
- **WHEN** « Retirer les filtres » is pressed
- **THEN** every item is listed, the search is empty and no filter is selected

#### Scenario: An empty library explains how to capture
- **GIVEN** a copy synced without any item, and no search nor filter
- **WHEN** the library is shown
- **THEN** « Bibliothèque vide » and the capture explanation are visible

### Requirement: An offline search says what it reads
With a search and the server unreachable, the library SHALL show « Hors ligne · résultats depuis la copie locale » with the date of the copy (RG-97).

#### Scenario: An offline search dates its results
- **GIVEN** a copy last synced yesterday at 18:04, and the state offline
- **WHEN** a search is typed
- **THEN** « Hors ligne · résultats depuis la copie locale, synchronisée hier à 18:04 » is visible

### Requirement: Pulling the list syncs
Pulling the list SHALL request one sync and release its indicator after a second at most; the sync line says the rest (ADR-0018).

#### Scenario: Pulling requests a sync and lets go
- **GIVEN** a server that does not answer
- **WHEN** the list is pulled
- **THEN** one sync is requested, and the indicator is gone after one second

### Requirement: The original opens outside the app
« Ouvrir l'original » of the fiche SHALL open the item's URL when it is `http` or `https`, be absent otherwise (a note shows its text, an image its image), and say « Impossible d'ouvrir l'original. » when it fails (RG-02, RG-45).

#### Scenario: The original opens in the browser
- **GIVEN** a link `https://example.com/a`
- **WHEN** « Ouvrir l'original » is pressed
- **THEN** that URL is opened

#### Scenario: Another scheme is never opened
- **GIVEN** items whose URL is null, `javascript:alert(1)` and `file:///etc/hosts`
- **WHEN** each is opened
- **THEN** « Ouvrir l'original » is absent

#### Scenario: An original that does not open is said
- **GIVEN** a link that cannot be opened
- **WHEN** « Ouvrir l'original » is pressed
- **THEN** « Impossible d'ouvrir l'original. » is visible

### Requirement: A card opens the item's fiche
Pressing a card SHALL open the fiche of its item (`item-fiche`) in the same tab; opening an item to read that has a fiche records its reading, so that its card reads « En cours » when the list is shown again (RG-45, RG-75, RG-76).

#### Scenario: A card opens the fiche of its item
- **GIVEN** a link to read with the `tech_article` example fiche
- **WHEN** its card is pressed, then the back button
- **THEN** the TL;DR of its fiche was visible, and the library shows its card « En cours »

### Requirement: The library shows the captures to send above its cards
While captures wait to be sent, the library SHALL show the « À envoyer » block (`capture-screen`) above its cards, only without search nor filter; a capture to send MUST NOT be in a result nor in a count (RG-06, RG-96).

#### Scenario: The block is above the cards
- **GIVEN** a copy with two items and a link captured without network
- **WHEN** the library is shown
- **THEN** « À envoyer · 1 » is visible above the two cards

#### Scenario: A search hides the block and does not find the capture
- **GIVEN** a note `levain` captured without network
- **WHEN** `levain` is searched
- **THEN** « À envoyer » is not visible and no result is listed

#### Scenario: A filter hides the block
- **GIVEN** a link captured without network
- **WHEN** the filter « À lire » is chosen
- **THEN** « À envoyer » is not visible
