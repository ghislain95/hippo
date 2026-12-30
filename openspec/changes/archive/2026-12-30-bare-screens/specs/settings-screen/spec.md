# Spec delta: settings-screen

## MODIFIED Requirements

### Requirement: Réglages shows its sections in order
Réglages SHALL show, top to bottom: the budget alert when the budget is reached; the state of the copy (`app-shell`); the cost of the month and the queue of the night; then « Le matin » (the notification of the edition, its hour under it while it is on, « Thèmes et sources »), « Gestes » (those of the edition, those of « À lire », each unfolding its two sides), « Échecs », « Apparence » (the theme, the text size) and « Application » (the export, « Le serveur », the version). Each row that sets or opens something SHALL have its icon, silent to VoiceOver. What a row unfolds SHALL be folded when Réglages opens (RG-81, RG-82, RG-126, RG-134, RG-135, RG-137).

#### Scenario: Sections are shown in order
- **GIVEN** statistics with the budget not reached
- **WHEN** Réglages is shown
- **THEN** the state of the copy, the cost of the month and the queue of the night come first, then the section titles read « Le matin », « Gestes », « Échecs », « Apparence », « Application », in that order

#### Scenario: Réglages opens the page of the watch
- **GIVEN** Réglages opened from the Bibliothèque
- **WHEN** « Thèmes et sources » is pressed under « Le matin »
- **THEN** Réglages is closed, and the page « Ta veille » is open in Aujourd'hui, with Aujourd'hui behind it

#### Scenario: No line of Réglages is lost
- **WHEN** Réglages is shown, then « Gestes de l'édition », « Gestes de « À lire » » and « Le serveur » are unfolded
- **THEN** the four sides of the gestures with their actions, the state of the server, the last sync, the number of items, the theme, the text size, the export and the version are all there

### Requirement: Réglages shows the nightly queue and the cost of the month
Each time Réglages opens it SHALL read the statistics, then show two tanks of water: the cost of the month rounded to the cent, « sur » the budget, its level being their ratio, at most full; and `queue_size`, « à ranger cette nuit », its level higher when there are more. Each SHALL be read by VoiceOver as one element, « Coût du mois » and « File de la nuit » with their values (RG-82).

#### Scenario: Queue and cost are shown
- **GIVEN** statistics with `queue_size` 7, `month_cost_usd` 1.2391 and `monthly_budget_usd` 5
- **WHEN** Réglages is shown
- **THEN** « 1,24 $ », « sur 5 $ ce mois-ci », « 7 » and « à ranger cette nuit » are visible, and the level of the cost reads 25 %

#### Scenario: One item in the queue
- **GIVEN** statistics with `queue_size` 1
- **WHEN** Réglages is shown
- **THEN** the tank reads « File de la nuit : 1 élément »

#### Scenario: The statistics are read at each opening
- **GIVEN** the app started, its statistics read once by Aujourd'hui
- **WHEN** Réglages is shown, closed, then shown again
- **THEN** one more statistics request is sent at each opening, each with the token

#### Scenario: A cost over the budget fills the gauge
- **GIVEN** statistics with `month_cost_usd` 5.02 and `monthly_budget_usd` 5
- **WHEN** Réglages is shown
- **THEN** « 5,02 $ » and « sur 5 $ ce mois-ci » are visible and the level reads 100 %

### Requirement: The export asks first, then shares the archive
« Exporter en Markdown » SHALL first ask « Exporter toutes les fiches ? », saying the archive holds the private items and leaves the NAS if saved to iCloud Drive; on « Exporter » it SHALL download `GET /api/export` with the token into the app's caches, showing the megabytes received, then open the iOS share sheet with the file. Its icon SHALL stand before its words; while the archive is prepared, the sign of a wait SHALL take the place of the icon (RG-91, RG-92).

#### Scenario: The export asks for a confirmation
- **WHEN** « Exporter en Markdown » is pressed
- **THEN** an alert « Exporter toutes les fiches ? » says « L'archive contient aussi les éléments privés. Si tu l'enregistres dans iCloud Drive, elle quitte le NAS. » with « Annuler » and « Exporter », and nothing is downloaded

#### Scenario: Cancelling sends nothing
- **WHEN** « Exporter en Markdown » then « Annuler » are pressed
- **THEN** no export request is sent and no share sheet opens

#### Scenario: The archive is downloaded then shared
- **GIVEN** a server that answers the export with a zip named `hippo-export-2026-12-07.zip`
- **WHEN** « Exporter en Markdown » then « Exporter » are pressed
- **THEN** one download of `/api/export` with the token is made into the app's caches, and the share sheet opens with that file

#### Scenario: The download shows its progress
- **GIVEN** the export confirmed and its download running
- **WHEN** the download has received 2.4 MB
- **THEN** « Préparation de l'archive… 2,4 Mo » is visible and the export cannot be pressed again

#### Scenario: The wheel of the export takes the place of the icon
- **WHEN** Réglages is shown, the export confirmed, then the share sheet closed
- **THEN** the icon was before « Exporter en Markdown », then the sign of a wait alone in a place of the same width while the archive was prepared, then the icon again

### Requirement: Réglages alerts when the budget is reached
When the last statistics say `budget_reached`, Réglages SHALL head with an alert « Budget du mois atteint » saying « Plus aucune analyse jusqu'au 1er <next month>. Les éléments restent dans la file. », the next month taken in Paris time (RG-81).

#### Scenario: The budget reached is alerted
- **GIVEN** statistics with `budget_reached` true, on 7 December in Paris
- **WHEN** Réglages is shown
- **THEN** the first element is an alert « Budget du mois atteint » with « Plus aucune analyse jusqu'au 1er janvier. Les éléments restent dans la file. »

#### Scenario: No alert under the budget
- **GIVEN** statistics with `budget_reached` false
- **WHEN** Réglages is shown
- **THEN** no « Budget du mois atteint » is shown

#### Scenario: The next month follows Paris time
- **GIVEN** statistics with `budget_reached` true, on 31 January at 23:30 UTC (1 February in Paris)
- **WHEN** Réglages is shown
- **THEN** « jusqu'au 1er mars » is visible

#### Scenario: A budget of zero is alerted
- **GIVEN** statistics with `monthly_budget_usd` 0, `month_cost_usd` 0 and `budget_reached` true
- **WHEN** Réglages is shown
- **THEN** the alert is shown and the level of the cost reads 100 %
