## MODIFIED Requirements

### Requirement: The sync line says what the copy is worth
Each tab SHALL show one line, only when something is sent, waits or fails: « Synchronisation… », with the items received when there are some, once it has lasted two seconds, or at once while the copy was never synced; « Resynchronisation complète… »; « Hors ligne » with the date of the copy; « Accès refusé : reconstruis l'appli »; « Synchronisation en échec »; « Copie locale indisponible ». Up to date, and before the copy is opened, there SHALL be nothing, and no room kept for it: Réglages says when the last sync was. While a sync has not lasted two seconds, the line SHALL stay what it was. Dates follow the local calendar day (RG-97).

#### Scenario: Each state has its line
- **WHEN** the state is in turn up to date, syncing for two seconds without item, syncing with 1 then 150 items, full resync, token refused, failed, unavailable, and never synced
- **THEN** the line is absent, « Synchronisation… », « Synchronisation… 1 élément », « Synchronisation… 150 éléments », « Resynchronisation complète… », « Accès refusé : reconstruis l'appli », « Synchronisation en échec », « Copie locale indisponible », and absent

#### Scenario: The offline line dates the copy by calendar day
- **GIVEN** now 2026-12-03 00:30 in Paris
- **WHEN** the state is offline with a last success at 00:10 the same day, at 23:50 the day before, on 28 November at 18:04, and on 28 November 2025 at 18:04
- **THEN** the line is « Hors ligne · copie de 00:10 », « Hors ligne · copie d'hier, 23:50 », « Hors ligne · copie du 28 novembre, 18:04 », « Hors ligne · copie du 28 novembre 2025, 18:04 »

#### Scenario: Offline without any copy has no date
- **WHEN** the state is offline without any success
- **THEN** the line is « Hors ligne »

#### Scenario: A short sync says nothing
- **GIVEN** a copy up to date, then one whose line is « Hors ligne »
- **WHEN** a sync runs for less than two seconds and succeeds
- **THEN** no line was shown the first time, and « Hors ligne » stayed until the end the second, then went

#### Scenario: The first sync is said at once
- **GIVEN** a copy never synced
- **WHEN** a sync starts
- **THEN** « Synchronisation… » is shown at once
