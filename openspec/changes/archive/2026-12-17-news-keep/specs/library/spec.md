## MODIFIED Requirements

### Requirement: A row tells where the item stands
A row SHALL show the states of a card (`today`) under the same conditions: « En attente », « Échec », « À trier », on a line of their own, absent without any. An item whose category is not in the copy SHALL show neither a category nor « À trier ». A link-only item waits for nothing: without a category it SHALL show « À trier », and never « En attente » (RG-12, RG-13, RG-36, RG-125).

#### Scenario: Each state has its badge on a row
- **GIVEN** items without category: a pending link, a private note at `extracted`, a failed link, an analysed link; and items of Dev: an analysed link, a link queued again for analysis, a link whose new analysis failed
- **WHEN** their rows are shown
- **THEN** they show « En attente »; « À trier »; « Échec » and « À trier »; « À trier »; no badge; « En attente »; « Échec »

#### Scenario: An item whose category was removed is not À trier on a row
- **GIVEN** an analysed item whose category the copy no longer holds
- **WHEN** its row is shown
- **THEN** it shows the icon of its kind, and neither « À trier » nor a category

#### Scenario: A link-only item is À trier until it is filed
- **GIVEN** two link-only items at `extracted`, one without category and one of Dev
- **WHEN** their rows are shown
- **THEN** the first shows « À trier », the second no badge
