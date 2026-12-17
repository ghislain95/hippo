## MODIFIED Requirements

### Requirement: A card tells where the item stands
A card of Aujourd'hui SHALL show « En attente » for a pending item; « Échec » for a failed one; « À trier » for an item without category that is private, failed or analysed. An item whose category is not in the copy SHALL show neither path, icon of a category nor « À trier » A link-only item waits for nothing: it SHALL never show « En attente », and « À trier » without a category (RG-12, RG-13, RG-36, RG-125).

#### Scenario: Each state has its badge
- **GIVEN** items without category: a pending link, a private note at `extracted`, a failed link, an analysed link; and items of Dev: an analysed link, a link queued again for analysis, a link whose new analysis failed
- **WHEN** their cards are shown
- **THEN** they show « En attente »; « À trier »; « Échec » and « À trier »; « À trier »; « Dev »; « Dev » and « En attente »; « Dev » and « Échec »

#### Scenario: An item whose category was removed is not À trier
- **GIVEN** an analysed item whose category the copy no longer holds
- **WHEN** its card is shown
- **THEN** it shows neither « À trier » nor a path

#### Scenario: The card of a link-only item is À trier until it is filed
- **GIVEN** two link-only items at `extracted`, one without category and one of Dev
- **WHEN** their cards are shown
- **THEN** the first shows « À trier », the second « Dev » only
