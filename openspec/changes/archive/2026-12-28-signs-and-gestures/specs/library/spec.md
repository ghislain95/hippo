## ADDED Requirements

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
In any list of the library, and in the results of the shelves, a long press on the row of an item SHALL open the native menu a card of Aujourd'hui has (`item-gestures`): « Ouvrir », then « Épingler » or « Ne plus épingler », « Annoter », « Marquer comme lu » or « Marquer comme non lu », « Ne plus reprendre » while the place of its fiche is kept, and « Corriger… », with or without network. VoiceOver SHALL offer the same as actions of the row, but « Ouvrir », which activating the row does. Each SHALL do what it does there and say it with the same message and « Annuler », which gives back what the action took, the place of a fiche included. Neither deleting, reanalysing nor retrying SHALL be offered, and a row MUST NOT be swiped. A touch still opens the fiche. A private item SHALL be dealt with like the others, nothing but its item write being sent for it (RG-12, RG-60, RG-75, RG-77, RG-78, RG-79, RG-101, RG-102, RG-131).

#### Scenario: The menu of a row names the current state
- **GIVEN** an item to read, a pinned one read to its end, and one in progress at 45 %, in « Tous les éléments », and a server that does not answer
- **WHEN** the menu of each is opened
- **THEN** the first holds « Ouvrir », « Épingler », « Annoter », « Marquer comme lu » and « Corriger… »; the second « Ne plus épingler » and « Marquer comme non lu » in their places; the third « Marquer comme non lu », then « Ne plus reprendre » before « Corriger… »; none is disabled, and nothing else is there

#### Scenario: VoiceOver has the actions of a row
- **GIVEN** an item to read, not pinned, in « Tous les éléments »
- **WHEN** its row is read by its role, and « Épingler » is activated
- **THEN** it is one button whose label is the one it had, whose actions are « Épingler », « Annoter », « Marquer comme lu » and « Corriger… », and the item is pinned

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
- **THEN** none offers « Relancer », « Réanalyser cette nuit », « Réanalyser maintenant » nor « Supprimer »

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

## REMOVED Requirements

### Requirement: The page of a category offers its gestures
**Reason**: it kept the menu « ⋯ » from the lists of a type and of a tag, whose gestures were then behind a long press alone (validated by Ghislain, 28 December 2026).
**Migration**: « The list of a category, a type or a tag offers its gestures » keeps every other scenario, for a category as for the two others.
