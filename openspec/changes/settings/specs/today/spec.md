# Spec Delta

## MODIFIED Requirements

### Requirement: Aujourd'hui works offline
Aujourd'hui SHALL read the copy only, except the budget alert, which reads the statistics; with the server unreachable, its blocks SHALL be shown as they are (RG-97).

#### Scenario: Aujourd'hui offline shows the copy
- **GIVEN** a copy with an item in progress and an item to read, and a server that does not answer
- **WHEN** Aujourd'hui is shown
- **THEN** both blocks are visible and the line starts with « Hors ligne »

## ADDED Requirements

### Requirement: Aujourd'hui alerts when the budget is reached
When Aujourd'hui is shown it SHALL read `GET /api/stats` and, while the last answer says `budget_reached`, head its content with the alert of Réglages, « Budget du mois atteint »; without an answer since launch it SHALL show no alert. Pressing the alert SHALL open Réglages (RG-81).

#### Scenario: The budget reached heads Aujourd'hui
- **GIVEN** statistics with `budget_reached` true, on 7 December in Paris, and a copy with an item to read
- **WHEN** Aujourd'hui is shown
- **THEN** the alert « Budget du mois atteint » with « Plus aucune analyse jusqu'au 1er janvier. Les éléments restent dans la file. » is shown above « À lire »

#### Scenario: No alert under the budget
- **GIVEN** statistics with `budget_reached` false
- **WHEN** Aujourd'hui is shown
- **THEN** no « Budget du mois atteint » is shown

#### Scenario: No alert without an answer
- **GIVEN** a server that does not answer since launch
- **WHEN** Aujourd'hui is shown
- **THEN** no « Budget du mois atteint » is shown and its blocks are visible

#### Scenario: The alert opens Réglages
- **GIVEN** the budget alert shown in Aujourd'hui
- **WHEN** it is pressed
- **THEN** Réglages is shown
