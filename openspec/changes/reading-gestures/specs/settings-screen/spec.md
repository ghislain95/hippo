# Spec Delta

## MODIFIED Requirements

### Requirement: Réglages shows its sections in order
Réglages SHALL show, top to bottom: the budget alert when the budget is reached, then the sections « Serveur », « Analyse », « Ta veille », « Gestes de l'édition », « Gestes de « À lire » », « Notification du matin », « Échecs », « Apparence », « Export » and « Application » (the version) (RG-81, RG-82, RG-126, RG-134, RG-135, RG-137).

#### Scenario: Sections are shown in order
- **GIVEN** statistics with the budget not reached
- **WHEN** Réglages is shown
- **THEN** the section titles read « Serveur », « Analyse », « Ta veille », « Gestes de l'édition », « Gestes de « À lire » », « Notification du matin », « Échecs », « Apparence », « Export », « Application », in that order

#### Scenario: Réglages opens the page of the watch
- **GIVEN** Réglages opened from the Bibliothèque
- **WHEN** « Thèmes et sources » is pressed under « Ta veille »
- **THEN** Réglages is closed, and the page « Ta veille » is open in Aujourd'hui, with Aujourd'hui behind it

## ADDED Requirements

### Requirement: Réglages sets the swipes of « À lire »
The section « Gestes de « À lire » » SHALL show « Glisser vers la droite » and « Glisser vers la gauche », each with the name of its action, the one the copy holds, the defaults while it holds none, and the note « Vaut pour tes iPhone. Toutes les actions restent dans l'appui long et dans la fiche. ». Each SHALL open the choice of « Lu ou non lu », « Épingler », « Annoter… », « Corriger… » and « Aucune », in that order, the current one checked. Offline, both rows SHALL be greyed with « Disponible avec le réseau », still naming the setting held (RG-134, RG-137).

#### Scenario: The defaults of « À lire » are shown
- **GIVEN** a copy that never received the setting of « À lire »
- **WHEN** Réglages is shown
- **THEN** under « Gestes de « À lire » », « Glisser vers la droite » says « Lu ou non lu », « Glisser vers la gauche » says « Épingler », and the note is under them

#### Scenario: The choice of a side of « À lire » checks the current one
- **GIVEN** a copy whose setting of « À lire » is `{"right":"correct","left":"pin"}`
- **WHEN** « Glisser vers la droite » of « Gestes de « À lire » » is touched
- **THEN** « Lu ou non lu », « Épingler », « Annoter… », « Corriger… » and « Aucune » are listed in that order, « Corriger… » checked

#### Scenario: The rows of « À lire » are greyed offline
- **GIVEN** a copy whose setting of « À lire » is `{"right":"annotate","left":"none"}`, and the sync state « Hors ligne »
- **WHEN** Réglages is shown
- **THEN** both rows of « Gestes de « À lire » » are disabled, say « Annoter… » and « Aucune », and « Disponible avec le réseau » is shown under them

### Requirement: A swipe setting of « À lire » is changed online only
Choosing an action for a side of « À lire » SHALL send both sides of « À lire » to the server, and nothing of the setting of the edition; once it answers, the copy and both rows SHALL show it. Without an answer, or refused, it SHALL say « Réglage non enregistré : serveur injoignable. Réessaie avec le réseau. » and leave the setting as it was. Nothing SHALL be queued (RG-102, RG-137).

#### Scenario: A side of « À lire » is changed
- **GIVEN** both defaults, and a server that answers
- **WHEN** « Annoter… » is chosen for « Glisser vers la gauche » of « Gestes de « À lire » »
- **THEN** the server received `{"right":"read","left":"annotate"}` on the setting of « À lire » and no request on the setting of the edition, the row says « Annoter… », and « Gestes de l'édition » still says « Lue ou non lue » and « Pas pour moi »

#### Scenario: A setting of « À lire » is not changed without network
- **GIVEN** the defaults, and a server that does not answer
- **WHEN** « Corriger… » is chosen for « Glisser vers la droite » of « Gestes de « À lire » »
- **THEN** « Réglage non enregistré : serveur injoignable. Réessaie avec le réseau. » is shown, the row still says « Lu ou non lu », and the queue is empty

### Requirement: An unreadable copy does not change the swipe setting of « À lire »
When the copy cannot be read, the two rows of « Gestes de « À lire » » SHALL be greyed out, without the name of an action, with « Réglage illisible : copie locale indisponible. Ferme puis rouvre l'appli. », and their sheet SHALL offer no choice (RG-137).

#### Scenario: The setting of « À lire » cannot be changed from an unreadable copy
- **GIVEN** a copy that cannot be read
- **WHEN** Réglages is shown, then the sheet of the right side of « À lire » is opened by its address
- **THEN** both rows were disabled, showed no action, and said « Réglage illisible : copie locale indisponible. Ferme puis rouvre l'appli. », the sheet lists no choice, and nothing is sent to the server
