# Delta for item-analysis

## ADDED Requirements

### Requirement: The item message of a reel carries what was read on its screen
The request of a reel whose screen was read SHALL carry, after its content and its transcript, what is written on screen in a block `<ecran_ecrit>` and what is shown in a block `<ecran_montre>`, each only when it holds a text, in the analysis and in the second pass; never a picture. The request of any other item SHALL keep its bytes (RG-107).

#### Scenario: A reel with its screen text
- **GIVEN** an `extracted` public reel with a caption, a transcript, a written screen text and a shown screen text
- **WHEN** its request is built
- **THEN** the message holds `<contenu>`, then `<transcription>`, then `<ecran_ecrit>`, then `<ecran_montre>`, and no image

#### Scenario: A reel whose screen shows nothing written
- **GIVEN** a reel whose screen is `read` with a shown text and no written text
- **WHEN** its request is built
- **THEN** the message holds `<ecran_montre>` and no `<ecran_ecrit>`

#### Scenario: A reel without screen text keeps its request
- **GIVEN** reels whose screens are null, `blank` and `unavailable`, and a web page
- **WHEN** their requests are built
- **THEN** none holds a screen block, and each is byte for byte the request built without this change

#### Scenario: The second pass carries the screen text
- **GIVEN** an analysed reel whose fiche lacks a figure written on screen
- **WHEN** its second pass is built
- **THEN** its message holds the same `<ecran_ecrit>` as the analysis, and the missing passage

### Requirement: A fiche is checked against what is written on screen
The check of the fiche of a reel SHALL count the figures, versions, options and commands written on its screen as facts the fiche may hold and should not lose, like its transcript; what is shown SHALL be neither. An address that is only written on screen SHALL never stay a link of the fiche, and SHALL be a missing fact when no text nor code block of the fiche writes it, with or without its scheme (RG-37, RG-39, RG-107).

#### Scenario: A figure only written on screen is missing
- **GIVEN** an analysed reel whose screen text alone holds `--keep-originals`, and whose fiche lacks it
- **WHEN** its fiche is checked
- **THEN** a missing passage holds `--keep-originals`

#### Scenario: A figure written on screen is not invented
- **GIVEN** a second pass whose fiche adds `180 °C`, written on screen and nowhere else
- **WHEN** it is checked
- **THEN** the completed fiche is not refused as inventing it

#### Scenario: What is shown is not a source
- **GIVEN** a reel whose shown text alone holds `12` and `bol rouge`, and a second pass whose fiche adds `12 minutes`
- **WHEN** they are checked
- **THEN** no missing passage comes from the shown text, and the completed fiche is refused as inventing `12`

#### Scenario: An address read on screen is not a link
- **GIVEN** a reel whose screen text alone holds `depot.example/grivelle`, and an answer whose fiche links it
- **WHEN** the fiche is written
- **THEN** the link is removed, and its address is a missing passage

#### Scenario: An address read on screen comes back as a text
- **GIVEN** a reel whose screen text alone holds `https://depot.example/grivelle`, an answer whose fiche holds it in a link only, and a second pass that writes it in a text
- **WHEN** the reel is analysed
- **THEN** the address is a missing passage of the second pass, and the fiche kept holds it in its text and in no link

#### Scenario: An address of the caption stays a link when the screen shows it too
- **GIVEN** a reel whose caption and screen text both hold `https://depot.example/grivelle`, and an answer whose fiche links it
- **WHEN** the fiche is written
- **THEN** the link is kept

### Requirement: The screen calls count in the budget guards
The month's spend that the nightly guard and the immediate analysis compare to `MONTHLY_BUDGET_USD` SHALL include the screen calls of the user's reels sent in the month, at their highest cost until they are answered (RG-80, RG-81, RG-107).

#### Scenario: The screen calls count in the nightly guard
- **GIVEN** `MONTHLY_BUDGET_USD` 5, ended batches of the user created this Paris month costing 4.50, screen calls of the user this Paris month costing 0.50, and one `extracted` public item
- **WHEN** the pass runs
- **THEN** no batch is sent and a log line gives the reason `budget_reached`

#### Scenario: The screen calls count for an immediate analysis
- **GIVEN** `MONTHLY_BUDGET_USD` 5, batches of the user this Paris month costing 4.50, screen calls of the user this Paris month costing 0.50, and an `extracted` public item
- **WHEN** the user analyses it now
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:budget-exceeded`, and the AI service receives nothing

#### Scenario: A screen call its item refuses still counts in the month
- **GIVEN** a public reel deleted while its reading answers
- **WHEN** the user reads the statistics
- **THEN** `month_cost_usd` holds the cost of both screen calls
