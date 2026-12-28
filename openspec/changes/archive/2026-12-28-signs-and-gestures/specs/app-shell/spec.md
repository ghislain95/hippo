## MODIFIED Requirements

### Requirement: Réglages shows the state of the server and of the copy
Réglages SHALL show the server state (« Serveur joignable » when `GET /healthz` answers `200`, « Serveur injoignable » as an alert otherwise or after 10 seconds without answer), the last sync, the number of items on the iPhone, the version, and « Synchroniser maintenant », disabled while a sync runs. Its icon SHALL stand before its words; while the sync runs, a wheel SHALL take the place of the icon, and the words MUST NOT move.

#### Scenario: Server reachable
- **WHEN** Réglages is shown and `GET /healthz` answers `200`
- **THEN** « Serveur joignable » is visible

#### Scenario: Server unreachable
- **WHEN** Réglages is shown and `GET /healthz` answers `503`
- **THEN** « Serveur injoignable » is visible, announced as an alert

#### Scenario: A server that does not answer is unreachable
- **WHEN** Réglages is shown and `GET /healthz` has not answered for 10 seconds
- **THEN** the request is cancelled and « Serveur injoignable » is visible

#### Scenario: Réglages tells what the copy holds
- **GIVEN** a copy of 142 items last synced 2 minutes ago, and version 0.1.0
- **WHEN** Réglages is shown
- **THEN** « il y a 2 min », « 142 » and « 0.1.0 » are visible

#### Scenario: Réglages asks for a sync
- **WHEN** « Synchroniser maintenant » is pressed
- **THEN** one sync is requested, and the button is disabled until it ends

#### Scenario: The wheel of a sync takes the place of the icon
- **GIVEN** Réglages, and a server that does not answer yet
- **WHEN** « Synchroniser maintenant » is pressed, then the sync ends
- **THEN** the icon was before the words, then the wheel alone in a place of the same width, then the icon again, and the button was read « Synchroniser maintenant » all along

## ADDED Requirements

### Requirement: A clock says what waits, a half-filled circle what is being read
The clock SHALL be the icon of what waits only: « Plus tard » and « En attente ». What is being read, a fiche whose place is kept, SHALL have a circle filled by half, on the shortcut « En cours » and on the card « Reprendre la lecture ». « Ne plus reprendre » SHALL have a circle with a cross, beside the empty circle of « Marquer comme non lu » and the checked one of « Marquer comme lu ». « Garder à lire » SHALL have the book of the shortcut « À lire », filled once it is done. None of these icons SHALL be read by VoiceOver: its words always stand beside it (RG-75, RG-101, RG-131, RG-148, RG-162).

#### Scenario: What is being read has the half-filled circle
- **GIVEN** an item in progress at 45 %, with a fiche
- **WHEN** Aujourd'hui, then the shelves, are shown
- **THEN** « Reprendre la lecture » and « En cours » each have the circle filled by half, and neither has a clock

#### Scenario: The clock stays on what waits
- **GIVEN** a pending item, and a review with the card of an item
- **WHEN** the row of the first in the library, then the card of the review, are shown
- **THEN** « En attente » and « Plus tard » each have the clock

#### Scenario: Ne plus reprendre has no clock
- **GIVEN** an item in progress at 45 %, with a fiche
- **WHEN** the menu of its fiche is opened, then its card in « Reprendre la lecture » is swiped to the side
- **THEN** « Ne plus reprendre » has the circle with a cross both times

#### Scenario: Garder à lire has the book of À lire
- **GIVEN** a fiche read to its end
- **WHEN** « Garder à lire » is pressed under « Et maintenant ? », then pressed again
- **THEN** its icon was the book of the shortcut « À lire », then the same filled, then the first again
