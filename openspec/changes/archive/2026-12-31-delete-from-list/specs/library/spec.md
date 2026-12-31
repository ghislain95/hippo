## ADDED Requirements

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

## MODIFIED Requirements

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
