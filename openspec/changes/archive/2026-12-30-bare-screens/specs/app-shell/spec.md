# Spec delta: app-shell

## MODIFIED Requirements

### Requirement: Réglages shows the state of the server and of the copy
Réglages SHALL open on one surface that says what the copy is worth: « Tout est à jour », « Synchronisation en cours », « Hors ligne », « Accès refusé », « Synchronisation en échec », « Copie locale indisponible », or « Jamais synchronisé »; under it, the number of items on the iPhone and the last sync; and « Synchroniser », read « Synchroniser maintenant », disabled while a sync runs. While it runs, the sign of a wait SHALL take the place of its icon, and its words MUST NOT move. The row « Le serveur » SHALL say « Joignable » when `GET /healthz` answers `200`, « Injoignable » as an alert otherwise or after 10 seconds without answer; touched, it SHALL unfold « Serveur joignable » or « Serveur injoignable », the last sync and the number of items. The version SHALL be shown.

#### Scenario: Server reachable
- **WHEN** Réglages is shown and `GET /healthz` answers `200`
- **THEN** « Joignable » is visible, and « Serveur joignable » once « Le serveur » is unfolded

#### Scenario: Server unreachable
- **WHEN** Réglages is shown and `GET /healthz` answers `503`
- **THEN** « Injoignable » is visible, announced as an alert, without unfolding anything

#### Scenario: A server that does not answer is unreachable
- **WHEN** Réglages is shown and `GET /healthz` has not answered for 10 seconds
- **THEN** the request is cancelled and « Injoignable » is visible

#### Scenario: Réglages tells what the copy holds
- **GIVEN** a copy of 142 items last synced 2 minutes ago, and version 0.1.0
- **WHEN** Réglages is shown
- **THEN** « Tout est à jour », « 142 éléments sur l'iPhone, il y a 2 min » and « 0.1.0 » are visible

#### Scenario: Réglages asks for a sync
- **WHEN** « Synchroniser maintenant » is pressed
- **THEN** one sync is requested, and the button is disabled until it ends

#### Scenario: The wheel of a sync takes the place of the icon
- **GIVEN** Réglages, and a server that does not answer yet
- **WHEN** « Synchroniser maintenant » is pressed, then the sync ends
- **THEN** the icon was before the words, then the sign of a wait alone in a place of the same width, then the icon again, and the button was read « Synchroniser maintenant » all along

#### Scenario: What is wrong with the copy is said first
- **GIVEN** a copy of 142 items and a server that does not answer
- **WHEN** Réglages is shown after a sync that failed for want of network
- **THEN** the surface says « Hors ligne », still with the 142 items and the date of the last sync
