# Delta for settings-screen

## REMOVED Requirements

### Requirement: Réglages sets the swipes of « À lire »
**Reason**: the two actions are buttons (RG-137).
**Migration**: replaced by « Réglages sets the buttons of « À lire » », with the same scenarios.

### Requirement: A swipe setting of « À lire » is changed online only
**Reason**: the two actions are buttons (RG-137).
**Migration**: replaced by « A button of « À lire » is changed online only », with the same scenarios.

## ADDED Requirements

### Requirement: Réglages sets the buttons of « À lire »
The section « Gestes de « À lire » » SHALL show « Premier bouton » and « Second bouton », each with the name of its action, the one the copy holds, the defaults while it holds none, and the note « Vaut pour tes iPhone. Toutes les actions restent dans l'appui long et dans la fiche. ». Each SHALL open the choice of « Lu ou non lu », « Épingler », « Annoter… », « Corriger… » and « Aucune », in that order, the current one checked. Offline, both rows SHALL be greyed with « Disponible avec le réseau », still naming the setting held (RG-134, RG-137).

#### Scenario: The defaults of « À lire » are shown
- **GIVEN** a copy that never received the setting of « À lire »
- **WHEN** Réglages is shown
- **THEN** under « Gestes de « À lire » », « Premier bouton » says « Lu ou non lu », « Second bouton » says « Épingler », and the note is under them

#### Scenario: The choice of a side of « À lire » checks the current one
- **GIVEN** a copy whose setting of « À lire » is `{"right":"correct","left":"pin"}`
- **WHEN** « Premier bouton » of « Gestes de « À lire » » is touched
- **THEN** « Lu ou non lu », « Épingler », « Annoter… », « Corriger… » and « Aucune » are listed in that order, « Corriger… » checked

#### Scenario: The rows of « À lire » are greyed offline
- **GIVEN** a copy whose setting of « À lire » is `{"right":"annotate","left":"none"}`, and the sync state « Hors ligne »
- **WHEN** Réglages is shown
- **THEN** both rows of « Gestes de « À lire » » are disabled, say « Annoter… » and « Aucune », and « Disponible avec le réseau » is shown under them

### Requirement: A button of « À lire » is changed online only
Choosing an action for a side of « À lire » SHALL send both sides of « À lire » to the server, and nothing of the setting of the edition; once it answers, the copy and both rows SHALL show it. Without an answer, or refused, it SHALL say « Réglage non enregistré : serveur injoignable. Réessaie avec le réseau. » and leave the setting as it was. Nothing SHALL be queued (RG-102, RG-137).

#### Scenario: A side of « À lire » is changed
- **GIVEN** both defaults, and a server that answers
- **WHEN** « Annoter… » is chosen for « Second bouton » of « Gestes de « À lire » »
- **THEN** the server received `{"right":"read","left":"annotate"}` on the setting of « À lire » and no request on the setting of the edition, the row says « Annoter… », and « Gestes de l'édition » still says « Lue ou non lue » and « Pas pour moi »

#### Scenario: A setting of « À lire » is not changed without network
- **GIVEN** the defaults, and a server that does not answer
- **WHEN** « Corriger… » is chosen for « Premier bouton » of « Gestes de « À lire » »
- **THEN** « Réglage non enregistré : serveur injoignable. Réessaie avec le réseau. » is shown, the row still says « Lu ou non lu », and the queue is empty
