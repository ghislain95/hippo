# Spec Delta

## ADDED Requirements

### Requirement: Réglages sets the swipes of the edition
The section « Gestes de l'édition » SHALL show « Glisser vers la droite » and « Glisser vers la gauche », each with the name of its action, the one the copy holds, the defaults while it holds none, and the note « Vaut pour tes iPhone. Toutes les actions restent dans l'appui long et dans l'écran de chaque événement. ». Each SHALL open the choice of « Lue ou non lue », « Garder », « Suivre », « Pas pour moi » and « Aucune », the current one checked (RG-134).

#### Scenario: The defaults are shown
- **GIVEN** a copy that never received the setting
- **WHEN** Réglages is shown
- **THEN** « Glisser vers la droite » says « Lue ou non lue », « Glisser vers la gauche » says « Pas pour moi », and the note is under them

#### Scenario: The choice of a side checks the current one
- **GIVEN** a copy whose setting is `{"right":"follow","left":"dismiss"}`
- **WHEN** « Glisser vers la droite » is touched
- **THEN** the five actions are listed, « Suivre » checked

### Requirement: A swipe setting is changed online only
Choosing an action SHALL send both sides to the server; once it answers, the copy and both rows SHALL show it. Without an answer, or refused, it SHALL say « Réglage non enregistré : serveur injoignable. Réessaie avec le réseau. » and leave the setting as it was. Nothing SHALL be queued (RG-102, RG-134).

#### Scenario: A side is changed
- **GIVEN** the defaults, and a server that answers
- **WHEN** « Garder » is chosen for « Glisser vers la droite »
- **THEN** the server received `{"right":"keep","left":"dismiss"}`, and the row says « Garder »

#### Scenario: A setting is not changed without network
- **GIVEN** the defaults, and a server that does not answer
- **WHEN** « Suivre » is chosen for « Glisser vers la gauche »
- **THEN** « Réglage non enregistré : serveur injoignable. Réessaie avec le réseau. » is shown, the row still says « Pas pour moi », and the queue is empty

### Requirement: An unreadable copy does not change the swipe setting
When the copy cannot be read, the two rows of « Gestes de l'édition » SHALL be greyed out, without the name of an action, with « Réglage illisible : copie locale indisponible. Ferme puis rouvre l'appli. », and their sheet SHALL offer no choice: choosing a side would send the other one at an unknown value (RG-134).

#### Scenario: The setting cannot be changed from an unreadable copy
- **GIVEN** a copy that cannot be read
- **WHEN** Réglages is shown
- **THEN** both rows are disabled, show no action, and say « Réglage illisible : copie locale indisponible. Ferme puis rouvre l'appli. », and nothing is sent to the server

## MODIFIED Requirements

### Requirement: Réglages shows its sections in order
Réglages SHALL show, top to bottom: the budget alert when the budget is reached, then the sections « Serveur », « Analyse », « Ta veille », « Gestes de l'édition », « Échecs », « Apparence », « Export » and « Application » (the version) (RG-81, RG-82, RG-126, RG-134).

#### Scenario: Sections are shown in order
- **GIVEN** statistics with the budget not reached
- **WHEN** Réglages is shown
- **THEN** the section titles read « Serveur », « Analyse », « Ta veille », « Gestes de l'édition », « Échecs », « Apparence », « Export », « Application », in that order

#### Scenario: Réglages opens the page of the watch
- **GIVEN** Réglages opened from the Bibliothèque
- **WHEN** « Thèmes et sources » is pressed under « Ta veille »
- **THEN** Réglages is closed, and the page « Ta veille » is open in Aujourd'hui, with Aujourd'hui behind it
