# Delta for settings-screen

## MODIFIED Requirements

### Requirement: Réglages sets the swipes of « À lire »
The section « Gestes de « À lire » » SHALL show « Glisser vers la droite » and « Glisser vers la gauche », each with the name of its action, the one the copy holds, the defaults while it holds none, and the note « Les boutons sous chaque carte font les mêmes actions. Vaut pour tes iPhone. Toutes les actions restent dans l'appui long et dans la fiche. ». Each SHALL open the choice of « Lu ou non lu », « Épingler », « Annoter… », « Corriger… » and « Aucune », in that order, the current one checked. Offline, both rows SHALL be greyed with « Disponible avec le réseau », still naming the setting held (RG-134, RG-137).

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
