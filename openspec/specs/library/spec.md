# library Specification

## Purpose
The lists of the library, opened from its shelves (`library-shelves`) or from Aujourd'hui: the items of the local copy named by a shortcut, a category (the main one of the item or another of its own), a type or a tag, as compact rows under bands of date, with their search, filters and states, the page of a category, and the menu of the category, type or tag listed; a row opens the item's fiche (`item-fiche`), and its long press the actions of the item.

Terms used below: **the copy** is the app's local copy (`offline-cache`), the only thing the library reads; a **pending** item is in the analysis queue (`queued`, `extracted`, `submitted`) and not private. Every scenario runs in jest on a real SQLite copy filled by fake sync pages.

## Requirements

### Requirement: The search is local and follows the typing
A list SHALL search in what it holds as the user types, and the shelves in the whole copy (`library-shelves`), offline included, with its filters; the words found SHALL be marked in the titles at the start of their words, accents and case ignored, the text of the title unchanged; a blank search lists everything (RG-95, RG-97).

#### Scenario: Typing searches the copy
- **GIVEN** « Tous les éléments » with items titled « Kubernetes en production » and « Tarte tatin »
- **WHEN** `kube` is typed
- **THEN** only the first is listed, « 1 résultat » is visible, and no request was sent

#### Scenario: Found words are marked without changing the title
- **GIVEN** titles « Crème brûlée » written with composed then decomposed accents, « Cœur de C++ », « Microservices » and « 👩‍🍳 Cuisine »
- **WHEN** they are marked for `creme`, `c++`, `service` and `cui`
- **THEN** the marked parts are « Crème » twice, « C » at the start of « Cœur » and « C », nothing, and « Cui », and each title reads as before

#### Scenario: Clearing the search lists everything
- **GIVEN** the page of Dev searched for `kube`
- **WHEN** the search is cleared, then two spaces are typed
- **THEN** every item of Dev is listed in its bands both times

#### Scenario: The previous list stays while a search is read
- **GIVEN** « Tous les éléments » listing items
- **WHEN** a search that matches some of them is typed and not read yet
- **THEN** « Aucun résultat » is not shown

### Requirement: The sheets list the choices with their counts
The choices of the sheet SHALL list the categories as a tree, the types and the tags, each with its number of items of the copy, the proposed ones included; VoiceOver SHALL read where a subcategory is after its name, as the shelves do (RG-51, RG-57, RG-58, RG-73).

#### Scenario: The category sheet lists the tree with counts
- **GIVEN** one item in Dev and two in Dev › Java & Spring
- **WHEN** the choice of category is opened in the sheet
- **THEN** Dev shows 3 and, under it, Java & Spring shows 2

#### Scenario: The category sheet tells apart two categories of the same name
- **GIVEN** a copy holding Tech, Dev under it and Outils under Dev, and Maison, with its own subcategory Outils
- **WHEN** the choice of category is opened in the sheet
- **THEN** one is read « Outils, dans Tech › Dev » and the other « Outils, dans Maison », both show « Outils » only, and Maison is read without a place

### Requirement: The results are counted
With a search or a filter, a list SHALL show the number of items found (« 1 résultat », « 2 résultats »), and none without, the page of a category showing its own number then (RG-96, RG-131).

#### Scenario: The count follows the filters
- **GIVEN** three items, two of them pinned
- **WHEN** « Tous les éléments » is shown, then filtered on Épinglés, then the page of their root Dev, then the same filter
- **THEN** no count, « 2 résultats », « 3 éléments », then « 2 résultats », are visible

### Requirement: An empty list says why
With a copy, an empty list SHALL say « Aucun résultat » with the reason (the words, the filters, or both) when a search or a filter is active, with « Retirer les filtres », which clears the filters and the search, or « Effacer la recherche » when no filter is active; otherwise « Rien ici », « Aucun élément pour l'instant. », or, when the copy holds no item at all, « Encore rien à ranger » with how to capture and « Capturer » (RG-01, RG-96).

#### Scenario: No result says why
- **WHEN** a search alone, a filter alone, then both find nothing
- **THEN** « Aucun résultat » comes with « Aucun élément ne contient tous ces mots. », « Aucun élément ne correspond à ces filtres. », « Aucun élément ne contient tous ces mots avec ces filtres. »

#### Scenario: Retirer les filtres clears everything
- **GIVEN** the page of Dev, with one item, and a search and a filter that find nothing
- **WHEN** « Retirer les filtres » is pressed
- **THEN** the item is listed on the page of Dev, the search is empty and no filter is written

#### Scenario: An empty library explains how to capture
- **GIVEN** a copy synced without any item, and no search nor filter
- **WHEN** « Tous les éléments » is shown and « Capturer » pressed
- **THEN** « Encore rien à ranger » and « Partage un lien depuis Safari ou Instagram. Hippo le rangera cette nuit. » were visible, and the Capture sheet is shown

#### Scenario: A page without item says so
- **GIVEN** a copy with one item, in Dev, and an empty category Cuisine
- **WHEN** the page of Cuisine is shown
- **THEN** « Rien ici » and « Aucun élément pour l'instant. » are visible, without any button

#### Scenario: A search alone is cleared by its name
- **GIVEN** « Tous les éléments » with one item, and a search that finds nothing, without filter
- **WHEN** « Effacer la recherche » is pressed
- **THEN** « Retirer les filtres » was not visible, the search is empty and the item is listed

### Requirement: An offline search says what it reads
With a search and the server unreachable, a list, as the results of the shelves, SHALL show « Hors ligne · résultats depuis la copie locale » with the date of the copy (RG-97).

#### Scenario: An offline search dates its results
- **GIVEN** a copy last synced yesterday at 18:04, and the state offline
- **WHEN** a search is typed on the shelves, then in « Tous les éléments »
- **THEN** « Hors ligne · résultats depuis la copie locale, synchronisée hier à 18:04 » is visible each time

### Requirement: Pulling the list syncs
Pulling the list SHALL request one sync and release its indicator after a second at most; the sync line says the rest. A page that grew from its tile SHALL be pulled the same way: it closes by its back button or from its left edge, not by a pull (ADR-0018).

#### Scenario: Pulling requests a sync and lets go
- **GIVEN** a server that does not answer
- **WHEN** the list is pulled
- **THEN** one sync is requested, and the indicator is gone after one second

#### Scenario: A page opened from its tile is pulled to sync
- **GIVEN** the page of Cuisine, opened from its tile
- **WHEN** it is pulled from its middle
- **THEN** one sync is requested, and iOS is allowed to close the page from its left edge only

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

### Requirement: A list is a page named by what it was opened on
A list SHALL open over the shelves, or over « Plonger » for that of a period, in the same tab, titled by what it was opened on (a category, a type, a tag, « À lire », « En cours », « Épinglés », « À trier », « Tous les éléments », a period such as « Octobre 2025 »), and hold every item of the copy it names, private and pending ones included. Going back SHALL show the shelves, or « Plonger », as they were left (RG-11, RG-13, RG-96, RG-131, RG-152).

#### Scenario: A list holds what it names, and going back shows the shelves
- **GIVEN** items to read, in progress, read and pinned, private and pending ones among them, and Dev unfolded on the shelves
- **WHEN** « À lire », « En cours », « Épinglés », « À trier » and « Tous les éléments » are opened in turn, going back after each
- **THEN** each is titled by its name and holds exactly its items, and the shelves are shown each time with Dev still unfolded

#### Scenario: A list opened twice is stacked once
- **WHEN** « Tous les éléments » is pressed twice in a row
- **THEN** one list is shown, and going back once shows the shelves

#### Scenario: A link to the list starts afresh while the app runs
- **GIVEN** the page of Dev filtered on Épinglés and searched for `kube`, then left
- **WHEN** the link `/list` is opened
- **THEN** « Tous les éléments » holds every item, without any filter nor search

#### Scenario: A link to the list opens it over the shelves
- **WHEN** the app starts on the link `/list`
- **THEN** « Tous les éléments » is shown, and going back shows the shelves

#### Scenario: The filters narrow the list of a period
- **GIVEN** the list « Octobre 2025 » opened from « Plonger », with 34 items, 5 of them pinned, and other pinned items in other months
- **WHEN** it is filtered on Épinglés, then the filter is removed
- **THEN** it holds the 5 pinned ones, then the 34, and its title never appears among the active filters

### Requirement: The page of a category says what the category is
The page of a category SHALL open on a header filled with the colour the category displays, its large title included, with its ink pattern, ended by the ink line. It SHALL show its icon and its name as the copy holds them now, the path of the categories above it, none for a root, and the number of items listed, those of its subcategories included; a category the copy no longer holds keeps the last name and the last colour shown. Until it is read, it SHALL say no number, its room kept. The native bar SHALL have the colour of the header as long as some of it is in sight, then that of the page: wherever the page rests, the clock, the title and the buttons MUST have a contrast of 4.5:1 at least on what is under them, whatever the colour of the category and in both themes. Every other list keeps the colour of the page (RG-11, RG-51, RG-59, RG-130, RG-131).

#### Scenario: The page of a subcategory shows its path and its number
- **GIVEN** Tech, Dev under it, one item in Dev and two in Java & Spring, under Dev, one of them private
- **WHEN** the page of Dev is shown
- **THEN** it is titled « Dev » and shows the icon of Dev with « Tech · 3 éléments »

#### Scenario: The page says no number before it is read
- **GIVEN** the root Cuisine with one item, and a copy slow to answer
- **WHEN** its page is opened, then the copy answers
- **THEN** it is titled « Cuisine » without any number, then shows « 1 élément » at the same place

#### Scenario: The page of a root has no path
- **GIVEN** the root Cuisine with one item
- **WHEN** its page is shown
- **THEN** it shows « 1 élément », without a path nor an orphan separator

#### Scenario: The page follows its category
- **GIVEN** the page of Cuisine, with one item
- **WHEN** a sync renames it Recettes, then another removes it, its item moved to Dev
- **THEN** the page is titled « Recettes », then still « Recettes » with « Rien ici »

#### Scenario: The header has the colour of the category
- **GIVEN** Cuisine, orange, Maison, ochre, and « Tous les éléments »
- **WHEN** each is opened
- **THEN** the title, the icon, the path and the number are in white on the orange, in ink on the ochre, and the last one has no header of colour

#### Scenario: The header has its colour before the page is read
- **GIVEN** the root Cuisine, orange, and a copy slow to answer
- **WHEN** its tile is touched
- **THEN** the header is orange at once, and stays so when the copy answers

#### Scenario: The header follows the colour of its category
- **GIVEN** the page of Cuisine, orange
- **WHEN** a sync makes it green, then another removes it
- **THEN** the header is green, then still green

#### Scenario: The buttons of the bar are readable on the header and past it
- **GIVEN** the page of Cuisine, long enough to scroll
- **WHEN** it is scrolled past its header, then back to its top
- **THEN** the buttons of the bar and the status bar are in the colour written on the header, then in those of the theme, then as at first

#### Scenario: The bar is readable wherever the page rests
- **GIVEN** the page of a category in each colour of the palette, then in light, pale, black and white ones outside it
- **WHEN** it is pulled, scrolled down and back up, and stopped at any place, in the light and in the dark theme
- **THEN** the clock, the title, the back button and the icons have a contrast of 4.5:1 at least on what is under them, which is one plain colour: that of the header or that of the page, never between the two

### Requirement: The page of a category narrows to one of its subcategories
The page of a category that has subcategories SHALL show in its header a row with « Tout » and those directly under it, in the order of the shelves, each with its number; at the accessibility text sizes the row SHALL wrap, under the header. Choosing one lists it alone with everything below it, « Tout » the whole category again. One that is no longer directly under the category SHALL give way to « Tout » (RG-51, RG-131, RG-132).

#### Scenario: A subcategory narrows the page
- **GIVEN** Dev with one item, two in Java & Spring and one in Spring Boot, under Java & Spring
- **WHEN** Java & Spring is chosen on the page of Dev, then « Tout »
- **THEN** the row reads « Tout », « Java & Spring 3 », three items are listed with « 3 éléments », then four with « 4 éléments », and the page is titled « Dev » throughout

#### Scenario: A category without subcategory has no row
- **WHEN** the page of a category without subcategory is shown
- **THEN** « Tout » is not visible

#### Scenario: A subcategory moved away gives way to the whole category
- **GIVEN** the page of Dev narrowed to Java & Spring
- **WHEN** a sync moves Java & Spring under Tech
- **THEN** « Tout » is selected and the items left in Dev are listed

#### Scenario: The subcategories are readable on the header
- **GIVEN** the page of Dev narrowed to Java & Spring
- **WHEN** its header is shown in each colour of the palette, and in one outside it
- **THEN** the chip chosen is filled with the colour written on the header and written in the colour of the header, the others are outlined in it, each text with a contrast of 4.5:1 at least

#### Scenario: At the accessibility sizes the subcategories are under the header
- **GIVEN** the page of Dev, with twelve subcategories
- **WHEN** it is shown at an accessibility text size
- **THEN** its header has no curves and ends above the subcategories, which wrap on the page in the colours of the theme

### Requirement: A list is cut in bands by date
Without a search, a list SHALL be cut in titled bands, newest capture first in each: « Épinglés » with the pinned items; « Cette semaine », since Monday; « Plus tôt en <month> » for the rest of the current month; then one by month, with its year when it is not the current one. Dates SHALL follow the local calendar day, a band without item is absent, and each title shows how many items the band holds in all (RG-77, RG-131).

#### Scenario: The bands follow the calendar
- **GIVEN** now Wednesday 16 December 2026, a pinned item captured in October, and items captured on 14 December at 00:00, 13 December at 23:59, 30 November 2026 and 24 December 2025
- **WHEN** « Tous les éléments » is shown
- **THEN** the titles read, in order, « Épinglés », « Cette semaine », « Plus tôt en décembre », « Novembre » and « Décembre 2025 », each with 1 and its item

#### Scenario: A week that started in the month before takes its days
- **GIVEN** now Thursday 3 December 2026, and items captured on 2 December, 30 November and 29 November
- **WHEN** « Tous les éléments » is shown
- **THEN** « Cette semaine » holds the first two, « Novembre » the third, and there is no « Plus tôt en décembre »

#### Scenario: The bands follow midnight
- **GIVEN** a list shown on Sunday 20 December 2026 at 23:59, with one item captured that day
- **WHEN** one minute passes
- **THEN** the item goes from « Cette semaine » to « Plus tôt en décembre »

#### Scenario: A band counts the items not listed yet
- **GIVEN** 120 items captured in November 2026, now 16 December
- **WHEN** « Tous les éléments » is shown, before any scrolling
- **THEN** « Novembre » shows 120

#### Scenario: À trier does not put the pinned items first
- **GIVEN** two items without category captured this week, the older one pinned
- **WHEN** « À trier » is shown, then « Tous les éléments » filtered on À trier
- **THEN** both are in « Cette semaine », the newer first, each time, and there is no band « Épinglés »

#### Scenario: A search has no bands
- **GIVEN** two items found by `levain`, the less relevant one pinned
- **WHEN** `levain` is searched in « Tous les éléments »
- **THEN** they are listed by relevance, without any title of band

### Requirement: A list grows with the scrolling and follows the syncs
A list SHALL read the next items as the user scrolls and SHALL follow every sync without losing nor repeating an item, wherever its band is (RG-96, RG-97).

#### Scenario: Scrolling lists the next items
- **GIVEN** 120 items
- **WHEN** « Tous les éléments » is shown and scrolled to its end until nothing more comes
- **THEN** the 120 items are listed once each

#### Scenario: A sync updates the list without repeating an item
- **GIVEN** « Tous les éléments » scrolled to 100 items
- **WHEN** a sync adds an item, removes another and pins a third
- **THEN** the new item comes first of « Cette semaine », the removed one is gone, the third is in « Épinglés » only, and no item is listed twice

### Requirement: A row tells what the item is
A row SHALL show, at its left, the icon of its main category, or that of its kind without one; the title; the name of its main category, its site, or its kind without site, and its reading time when known, without an orphan separator; at its right a check when read, which an item is once opened, with the progress in percent before it when its place is kept, else the mark of an item to read; a pin when pinned and a lock when private (RG-11, RG-50, RG-59, RG-75, RG-77, RG-130).

#### Scenario: A row shows its category, its site and its time
- **GIVEN** a link of spring.io in Dev › Java & Spring, of 8 minutes
- **WHEN** its row is shown
- **THEN** the icon of Java & Spring and « Java & Spring · spring.io · 8 min » are visible

#### Scenario: A row without category, site nor time has no orphan separator
- **GIVEN** an image without category, site nor reading time
- **WHEN** its row is shown
- **THEN** it shows the icon of an image, and its line reads « Image »

#### Scenario: A row shows reading, pin and lock
- **GIVEN** an item to read, one in progress at 45 %, one read, one pinned, one private, and one in progress at 0 %
- **WHEN** their rows are shown
- **THEN** the first has the mark of an item to read, the second « 45 % », a check and a muted title, the third a check and a muted title, the fourth a pin, the fifth a lock, and the sixth what the third has

#### Scenario: An invalid category colour falls back to the theme in a row
- **GIVEN** a category whose `display_color` is not a colour
- **WHEN** the row of one of its items is shown
- **THEN** its icon has the theme's accent colour

#### Scenario: On the page of another category a row keeps its main one
- **GIVEN** a link of spring.io in IA, and in Infra as another category
- **WHEN** the page of Infra is opened
- **THEN** it says 1 item, and the row of the link shows the icon of IA and « IA · spring.io »

### Requirement: A row tells where the item stands
A row SHALL show the states of a card (`today`) under the same conditions: « En attente », « Échec », « À trier », on a line of their own, absent without any. An item whose category is not in the copy SHALL show neither a category nor « À trier ». A link-only item waits for nothing: without a category it SHALL show « À trier », and never « En attente » (RG-12, RG-13, RG-36, RG-125).

#### Scenario: Each state has its badge on a row
- **GIVEN** items without category: a pending link, a private note at `extracted`, a failed link, an analysed link; and items of Dev: an analysed link, a link queued again for analysis, a link whose new analysis failed
- **WHEN** their rows are shown
- **THEN** they show « En attente »; « À trier »; « Échec » and « À trier »; « À trier »; no badge; « En attente »; « Échec »

#### Scenario: An item whose category was removed is not À trier on a row
- **GIVEN** an analysed item whose category the copy no longer holds
- **WHEN** its row is shown
- **THEN** it shows the icon of its kind, and neither « À trier » nor a category

#### Scenario: A link-only item is À trier until it is filed
- **GIVEN** two link-only items at `extracted`, one without category and one of Dev
- **WHEN** their rows are shown
- **THEN** the first shows « À trier », the second no badge

### Requirement: A row is one accessible button
A row SHALL be one button of 44 points at least whose label holds what the label of a card holds, the whole title, the whole path of the category, the kind and the type included, and « à lire » for an item to read; its title SHALL be cut after two lines and its other line after one at the standard text sizes only, never at the accessibility sizes (RG-51, RG-57).

#### Scenario: A row is read as one button
- **GIVEN** a pinned private link in progress at 45 %, in Tech › Dev, of the type Article technique, and a pending note to read
- **WHEN** their rows are shown
- **THEN** each is one button; the label of the first holds its title, « Tech › Dev », « Article technique », « épinglé », « privé » and « lu, laissé à 45 % », and that of the second « en attente » and « à lire »

#### Scenario: A row is never cut at accessibility sizes
- **WHEN** a row is shown at the standard text size, then at an accessibility size
- **THEN** its title is limited to two lines and its other line to one, then neither is limited

### Requirement: A row opens the item's fiche
Pressing a row SHALL open the fiche of its item (`item-fiche`) in the same tab; opening an item to read that has a fiche records its reading, so that its row is that of a read item when the list is shown again (RG-45, RG-75, RG-76).

#### Scenario: A row opens the fiche of its item
- **GIVEN** « Tous les éléments » with a link to read with the `tech_article` example fiche
- **WHEN** its row is pressed, then the back button
- **THEN** the TL;DR of its fiche was visible, and the same list is shown, the row read « lu »

### Requirement: The filters are in one sheet and combine
From any list, and from the results of the shelves, one button « Filtrer » SHALL open a sheet with Épinglés, À lire, En cours, Lu, À trier, the category, the type and the tags; they combine with what the list names, with each other and with the search. À lire, En cours and Lu replace each other: Lu holds every item opened or marked as read, En cours those of them whose place is kept. Category and type hold one choice, tags are all required (RG-13, RG-75, RG-95, RG-96, RG-131).

#### Scenario: Filters combine
- **GIVEN** « Tous les éléments », and items that Épinglés and the type Recette tell apart
- **WHEN** both are chosen in the sheet
- **THEN** only the pinned recipes are listed

#### Scenario: A filter combines with the page and the search
- **GIVEN** the page of Dev, with items that the type Tuto and the word `kube` tell apart, and the same in Cuisine
- **WHEN** Tuto is chosen in the sheet and `kube` searched
- **THEN** only the tutorials of Dev holding `kube` are listed

#### Scenario: Reading statuses replace each other
- **GIVEN** « Tous les éléments » with the filter « À lire »
- **WHEN** « En cours » is chosen in the sheet
- **THEN** only « En cours » is selected, and choosing it again leaves no reading status

#### Scenario: A category includes its subcategories
- **GIVEN** items in Dev, in Dev › Java & Spring and in Cuisine
- **WHEN** Dev is chosen as the category of « Tous les éléments »
- **THEN** the first two items are listed, and « Dev » is written above them

#### Scenario: Several tags are all required
- **WHEN** two tags are chosen in the sheet
- **THEN** only the items carrying both are listed

#### Scenario: A sheet clears its filters
- **GIVEN** the page of Dev searched for `kube`, with a type and a tag chosen
- **WHEN** « Effacer » is pressed in the sheet
- **THEN** no filter remains, and the page is still that of Dev searched for `kube`

#### Scenario: A sheet without choice says so
- **GIVEN** a copy without any tag, type nor category
- **WHEN** the choices of tags, types and categories are opened
- **THEN** « Aucun tag », « Aucun type » and « Aucune catégorie » are visible

#### Scenario: Lu holds the fiches left in the middle too
- **GIVEN** « Tous les éléments » with an item to read, one in progress at 45 %, one at 0 % and one read to its end
- **WHEN** « Lu », then « En cours » is chosen in the sheet
- **THEN** the last three are listed, then the one at 45 % only

### Requirement: The sheet offers nothing the page already is
The sheet SHALL leave out what the page names: the category, with À trier, on the page of a category; the type on that of a type; the tag on that of a tag; the reading statuses on « À lire » and « En cours »; Épinglés on « Épinglés »; À trier, with the category, on « À trier » (RG-96, RG-131).

#### Scenario: Each page leaves out what it names
- **WHEN** the sheet is opened from the page of Dev, of Recette, of the tag `helm`, from « À lire », « En cours », « Épinglés », « À trier », « Tous les éléments » and the results of the shelves
- **THEN** the first seven leave out what the requirement says, `helm` being absent from the choice of tags, and the last two offer everything

### Requirement: What is active is written above the list and removed from there
Each active filter SHALL be written above the list by its name, all of them visible, and removed by a press on it, even when what it names is no longer in the copy; the name of the page MUST NOT be among them. The filters of a list SHALL last until another list is opened (RG-96, RG-131).

#### Scenario: An active filter is removed from above the list
- **GIVEN** the page of Dev filtered on Épinglés and on the tags `helm` and `nas`
- **WHEN** « helm » is pressed above the list
- **THEN** « Épinglés » and « nas » remain, « Dev » was never among them, and the list follows

#### Scenario: A filter whose target disappeared is removable
- **GIVEN** « Tous les éléments » with the filter on tag `helm`
- **WHEN** a sync removes the tag
- **THEN** the list is empty, « helm » is still written, and pressing it lists everything

#### Scenario: Filters stay when the tab changes
- **GIVEN** « Tous les éléments » with the filter « Épinglés »
- **WHEN** the user goes to Aujourd'hui and back by the tab
- **THEN** « Épinglés » is still written and the list still filtered

#### Scenario: Another list starts without filter
- **GIVEN** the page of Dev filtered on Épinglés and searched for `kube`
- **WHEN** the user goes back and opens Cuisine
- **THEN** the whole of Cuisine is listed, without any filter nor search

### Requirement: A change of what is listed goes back to the top
A change of the filters, of the search or of the subcategory SHALL bring the list back to its top, its large title and its search unfolded, even when it was scrolled far enough to fold them; while a search is typed, its top SHALL be under the bar iOS then shows, without a void above the results; a change of the copy MUST NOT move it (RG-95, RG-96).

#### Scenario: A change of the filters or of the search goes back to the top
- **GIVEN** the page of Dev scrolled down
- **WHEN** a search is typed, then changed, then a filter chosen, then a subcategory
- **THEN** the list is brought back to its top each time it is not there

#### Scenario: A sync does not move the list
- **GIVEN** « Tous les éléments » scrolled down
- **WHEN** a sync adds an item
- **THEN** the list is sent no scroll command

#### Scenario: The large title unfolds again after a change of the filters
- **GIVEN** the page of Dev, its large title unfolded, then scrolled down until the title folded
- **WHEN** a filter is chosen
- **THEN** the list is brought back to minus the height of the bar with its title unfolded, and once more when iOS has unfolded it, never to minus the folded height

#### Scenario: A search goes back to the top of the bar iOS shows while it is typed
- **GIVEN** the page of Dev scrolled down, a search typed, the bar shorter as iOS shows it during a search
- **WHEN** the search is changed at the top of the results, then changed again once scrolled down
- **THEN** nothing is sent the first time, and the second the list is brought back to minus the height of that shorter bar

### Requirement: The header of a category's page moves with the scroll
While the page of a category scrolls, the curves of its header SHALL leave slower than it, by three tenths of the scroll, always covering what is seen of it, and be at their place when the page is at its top or pulled below it. Its number SHALL roll from 0 when the page opens, and from its last value when what is listed changes. Neither SHALL move with reduced motion (RG-131, ADR-0051).

#### Scenario: The curves of the header leave slower than it
- **GIVEN** the page of a category at its top
- **WHEN** it is scrolled by 100 points, then past its header, then pulled below its top
- **THEN** its curves are 30 points below their place, then do not move any more, then are at their place

#### Scenario: The curves cover the header all along
- **GIVEN** the page of any category, on the narrowest and the widest iPhone
- **WHEN** it is scrolled until its header is out of sight
- **THEN** its curves cover all that is seen of it at each moment

#### Scenario: The number of a page rolls
- **GIVEN** Tech with 12 items, 3 of them in Dev
- **WHEN** its page is opened, then narrowed to Dev
- **THEN** its number rolls from 0 to 12, then to 3, and VoiceOver reads « 12 éléments », then the one of the page narrowed, at once

#### Scenario: The header is still with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** the page is opened, then scrolled by 100 points
- **THEN** its number is there from the first image, and its curves keep their place

### Requirement: The list of a category, a type or a tag offers its gestures
The bar of the page of a category, of the list of a type and of the list of a tag SHALL have, after « Capturer » and « Filtrer », a menu « ⋯ » read « Gérer la catégorie », « Gérer le type » or « Gérer le tag », with the gestures its row has on the shelves, in the same order (`classification-actions`), « Supprimer » included when the row has it, and under the reason of the AI for a proposal. It SHALL follow the copy, and be absent from any other list and once the copy no longer holds what the list names. The list of a type or of a tag SHALL be titled by the name the copy gives it now, and keep the last one once the copy no longer holds it. While a write waits, « Envoi au serveur… » SHALL be shown on the list and the gestures be disabled. Once what the list names is deleted or merged from there, the list SHALL close (RG-56, RG-57, RG-72, RG-74, RG-131).

#### Scenario: The menu of the page is the one of the row
- **GIVEN** a copy holding Cuisine, with an item, the empty Ménage, and Kubernetes, proposed with a reason
- **WHEN** the page of each is opened
- **THEN** the menu of each has the actions of its row on the shelves, in the same order, Ménage alone with « Supprimer », and the one of Kubernetes is titled « Proposée par l'IA : « <reason> » »

#### Scenario: The page follows what its menu changed
- **GIVEN** the page of Cuisine, orange
- **WHEN** « Modifier… » is chosen, the swatch « Vert » and « Enregistrer » pressed, and the next sync brings it
- **THEN** the page is there once the card is closed, « Enregistré. » is said, and its header is green after the sync

#### Scenario: A subcategory is created from the page
- **GIVEN** the page of Voyages
- **WHEN** « Nouvelle sous-catégorie » is chosen, « Lille » created, and the next sync brings it
- **THEN** the card had « Voyages › » over its name, « « Lille » est dans Voyages. » is said, and Lille is among the subcategories of the page

#### Scenario: The page of a category that is no more closes
- **GIVEN** the page of the empty Ménage, then the page of Photo
- **WHEN** « Supprimer » is chosen and confirmed on the first, Photo merged into Maison on the second, and the server accepts each
- **THEN** each time the shelves are shown

#### Scenario: A refused deletion leaves the page
- **GIVEN** the page of the empty Ménage
- **WHEN** « Supprimer » is confirmed and the server answers `409` `urn:hippo:problem:category-not-empty`
- **THEN** « Hippo a refusé » is shown, and the page is still there

#### Scenario: The menus of a type and of a tag are those of their rows
- **GIVEN** a copy holding Tuto, with its own template, the empty created type Podcast, Guide vidéo, proposed with a reason, and the tags `k8s` and `kubernetes`, each carried by an item
- **WHEN** the list of each type, then the one of `k8s`, is opened
- **THEN** the menu of each, read « Gérer le type », then « Gérer le tag », has the actions of its row on the shelves, in the same order, Podcast alone with « Supprimer », and the one of Guide vidéo is titled « Proposé par l'IA : « <reason> » »

#### Scenario: The list of a type or a tag takes its new name
- **GIVEN** the list of the type Tuto, then the one of the tag `k8s`
- **WHEN** « Modifier… » renames the first Pas à pas, « Renommer… » the second `kube`, and the next sync brings each
- **THEN** each list is still there with its items, titled « Pas à pas », then « kube »

#### Scenario: The list of a type or a tag that is no more closes
- **GIVEN** the list of the empty type Podcast, then those of the type Guide vidéo and of the tag `k8s`
- **WHEN** « Supprimer » is chosen and confirmed on the first, Guide vidéo merged into Tuto, `k8s` into `kubernetes`, and the server accepts each
- **THEN** each time the shelves are shown

#### Scenario: A merge made elsewhere leaves the list
- **GIVEN** the list of the tag `k8s`
- **WHEN** a sync takes `k8s` out of the copy, merged on the other iPhone
- **THEN** the list is still there, titled « k8s », without « Gérer le tag »

#### Scenario: A list that names nothing to manage has no menu
- **WHEN** « Tous les éléments », « À lire » and « En cours » are opened, then the page of Cuisine, that a sync then removes
- **THEN** no menu « ⋯ » is in the bar of the first three, « Gérer la catégorie » is then there, then absent

### Requirement: A long press on a row gives the actions of its item
In any list of the library, and in the results of the shelves, a long press on the row of an item SHALL open the native menu a card of Aujourd'hui has (`item-gestures`): « Ouvrir », then « Épingler » or « Ne plus épingler », « Annoter », « Marquer comme lu » or « Marquer comme non lu », « Ne plus reprendre » while the place of its fiche is kept, and « Corriger… », with or without network. « Supprimer », which a card does not have, SHALL be the last, in red (« A row deletes its item after a confirmation »). VoiceOver SHALL offer the same as actions of the row, but « Ouvrir », which activating the row does. Each action of a card SHALL do what it does there and say it with the same message and « Annuler », which gives back what the action took, the place of a fiche included. Neither reanalysing nor retrying SHALL be offered, and a row MUST NOT be swiped. A touch still opens the fiche. A private item SHALL be dealt with like the others, nothing but its item write being sent for it (RG-12, RG-60, RG-75, RG-77, RG-78, RG-79, RG-101, RG-102, RG-131).

#### Scenario: The menu of a row names the current state
- **GIVEN** an item to read, a pinned one read to its end, and one in progress at 45 %, in « Tous les éléments », and a server that does not answer
- **WHEN** the menu of each is opened
- **THEN** the first holds « Ouvrir », « Épingler », « Annoter », « Marquer comme lu » and « Corriger… »; the second « Ne plus épingler » and « Marquer comme non lu » in their places; the third « Marquer comme non lu », then « Ne plus reprendre » before « Corriger… »; each ends with « Supprimer », alone disabled since the server does not answer, and nothing else is there

#### Scenario: VoiceOver has the actions of a row
- **GIVEN** an item to read, not pinned, in « Tous les éléments »
- **WHEN** its row is read by its role, and « Épingler » is activated
- **THEN** it is one button whose label is the one it had, whose actions are « Épingler », « Annoter », « Marquer comme lu », « Corriger… » and « Supprimer », and the item is pinned

#### Scenario: Ouvrir and a touch open the fiche in the same tab
- **GIVEN** an item with a fiche in « Tous les éléments »
- **WHEN** « Ouvrir » is chosen in the menu of its row, then, once back, the row is touched
- **THEN** its fiche is shown each time in the tab Bibliothèque, and going back shows the list

#### Scenario: An action of a row is said and undone
- **GIVEN** « Tous les éléments » with an item to read, not pinned, and a server that answers
- **WHEN** « Marquer comme lu » is chosen in the menu of its row, then « Annuler », then « Épingler », then « Annuler »
- **THEN** « Lu. », then « Épinglé. », were said, each with « Annuler », and the item is to read, without a reading date, and not pinned

#### Scenario: Annuler gives a row its place back
- **GIVEN** « En cours » with an item at 45 %, and a server that does not answer
- **WHEN** « Ne plus reprendre » is chosen in the menu of its row, then « Annuler »
- **THEN** « Plus à reprendre. » was said, the row left the list, then is back with « 45 % »

#### Scenario: Annoter and Corriger open their sheets over the list
- **GIVEN** « À trier » with an item
- **WHEN** « Annoter », then « Corriger… », are chosen in the menu of its row, each sheet closed by « Annuler »
- **THEN** the annotations of the item, then the sheet titled « Corriger » (`filing-sheet`), were shown over the list, no message was, and nothing was written

#### Scenario: The rows of a search have the same menu
- **GIVEN** `levain` typed on the shelves, that finds an item, and a server that does not answer
- **WHEN** « Épingler » is chosen in the menu of its row
- **THEN** its row shows the pin, the search is still there, and one write waits in the queue

#### Scenario: A failed or pending item offers no analysis
- **GIVEN** a pending item, a failed one, and an analysed one, in « Tous les éléments »
- **WHEN** the menu of each row is opened
- **THEN** none offers « Relancer », « Réanalyser cette nuit » nor « Réanalyser maintenant », and each offers « Supprimer »

#### Scenario: A private item changed from its row sends only its write
- **GIVEN** a private item in « Tous les éléments », and a server that answers
- **WHEN** « Épingler » is chosen in the menu of its row, and the queue is replayed
- **THEN** the server received one `PATCH /api/items/{id}` with `{"is_pinned":true}` for it, and no other request naming it

#### Scenario: An action the iPhone cannot keep is said
- **GIVEN** a row, and an iPhone that cannot keep a write
- **WHEN** « Marquer comme lu » is chosen in its menu
- **THEN** « Enregistrement impossible » is said, and the row has not changed

### Requirement: A row changed by its menu leaves the reader where he is
An action MAY take the row out of its list (« À lire » once read, « Épinglés » once unpinned, « En cours », « À trier », or a list so filtered) or to another band (« Épinglés »). The list SHALL then show it so without going back to its top, the numbers of its bands following. VoiceOver's focus SHALL go to the row that took its place, else to the one before it; a list left empty says why (« An empty list says why »), and iOS places the focus. A row that keeps its band keeps the focus. After « Annuler », the focus SHALL go to the row of the item, if the list still shown has it. Only the rows that changed SHALL be drawn again (RG-77, RG-96, RG-102, RG-131).

#### Scenario: A row marked read leaves À lire
- **GIVEN** « À lire » with three items of the week
- **WHEN** « Marquer comme lu » is activated on the second by VoiceOver
- **THEN** the list holds the first and the third, « Cette semaine » shows 2, the focus is on the third, and the list was sent no scroll command

#### Scenario: The rows unpinned leave Épinglés empty
- **GIVEN** « Épinglés » with two items
- **WHEN** « Ne plus épingler » is activated on the second, then on the first
- **THEN** the focus is on the first, then « Rien ici » is shown and the app moved the focus nowhere

#### Scenario: A row pinned goes to its band
- **GIVEN** « Tous les éléments » with three items of the week, none pinned
- **WHEN** « Épingler » is activated on the second
- **THEN** it is in « Épinglés » only, « Cette semaine » shows 2, and the focus is on the third

#### Scenario: A row that stays keeps the focus
- **GIVEN** « Tous les éléments » with an item to read
- **WHEN** « Marquer comme lu » is activated on it
- **THEN** its row is at its place, read « lu », and the app moved the focus nowhere

#### Scenario: Annuler gives the focus back to the row
- **GIVEN** « À lire » with three items, the second just marked read
- **WHEN** « Annuler » is pressed
- **THEN** the three are listed in their first order, and the focus is on the second

#### Scenario: An item filed from À trier gives its place
- **GIVEN** « À trier » with three items
- **WHEN** « Corriger… » is activated on the second, Cuisine touched and the button of the sheet pressed
- **THEN** the list is shown again with the first and the third, and the focus is on the third

#### Scenario: One row changed draws no other
- **GIVEN** « Tous les éléments » with fifty items drawn
- **WHEN** « Marquer comme lu » is chosen on one of them
- **THEN** its row is the only one drawn again

#### Scenario: A row gone draws no other
- **GIVEN** « À lire » with fifty items drawn
- **WHEN** the second is marked read from its menu
- **THEN** it leaves the list and none of the forty-nine others is drawn again

### Requirement: A row deletes its item after a confirmation
« Supprimer », in the menu of a row and among its actions for VoiceOver, SHALL ask « Supprimer cet élément ? » with « La fiche, le contenu extrait et les images sont supprimés pour de bon. », as the fiche does (`item-fiche`). Confirmed, and once the server answered, the item SHALL leave the copy at once, its pending writes dropped, and its row the list, without going back to its top; « Supprimé. » SHALL be said, without « Annuler ». An item already gone from the server counts as deleted. VoiceOver's focus SHALL go where it does when an action takes a row out of its list. Without answer, nothing SHALL change and it SHALL be said. The deletion MUST NOT be queued nor sent again. While another network action waits for its answer, it SHALL NOT be sent, and this SHALL be said. With the sync state offline, « Supprimer » SHALL be disabled, with « Disponible avec le réseau » (RG-79, RG-102, RG-137).

#### Scenario: A confirmed deletion takes the row out
- **GIVEN** « Tous les éléments » with three items of the week, and a server that answers the deletion with `204`, then no sync
- **WHEN** « Supprimer » is activated on the second by VoiceOver, and « Supprimer » pressed
- **THEN** the question of the fiche was asked, the server received one `DELETE /api/items/{id}`, the list holds the first and the third, « Cette semaine » shows 2, the focus is on the third, « Supprimé. » is said without « Annuler », and the list was sent no scroll command

#### Scenario: A question given up keeps the row
- **GIVEN** « Tous les éléments » with an item
- **WHEN** « Supprimer » is chosen in the menu of its row, and « Annuler » pressed
- **THEN** nothing was sent, nothing is said, and the row is there

#### Scenario: A row whose deletion has no answer stays
- **GIVEN** « Tous les éléments » with an item, and no network
- **WHEN** its deletion is confirmed, then the network is back and the app synced
- **THEN** « Suppression impossible : serveur injoignable. Réessaie avec le réseau. » was said, the row is there, and the deletion was not sent again

#### Scenario: An item already deleted leaves the list
- **GIVEN** « Tous les éléments » with an item, and a server that answers its deletion with `404`
- **WHEN** its deletion is confirmed
- **THEN** its row left the list, and « Supprimé. » is said

#### Scenario: The writes of a row deleted are dropped
- **GIVEN** an item pinned from its row, whose write waits in the queue
- **WHEN** its deletion is confirmed, and the server answers `204`
- **THEN** nothing waits in the queue, and « Annuler » of « Épinglé. » is no more offered

#### Scenario: Offline a row cannot be deleted
- **GIVEN** a list whose sync state is offline
- **WHEN** the menu of a row is opened
- **THEN** « Supprimer » is disabled, with « Disponible avec le réseau », alone of the menu, and VoiceOver reads that reason with it

#### Scenario: A deletion asked while another waits is said
- **GIVEN** two items, and the deletion of the first waiting for its answer
- **WHEN** « Supprimer » is chosen in the menu of the second
- **THEN** « Une autre action est en cours. Réessaie dans un instant. » is said, nothing is asked, and the server received one deletion

#### Scenario: A row deleted from a search leaves its results
- **GIVEN** `levain` typed on the shelves, that finds two items, and a server that answers `204`
- **WHEN** the deletion of the first is confirmed
- **THEN** the results hold the other one, and the search is still there
