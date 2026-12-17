## ADDED Requirements

### Requirement: The library leads to the shopping list
Under « Tous les éléments », the library SHALL show one row « Liste de courses » with the number of rows left to buy, always there, opening the list; the number SHALL be absent while the list was never received (RG-109, RG-131).

#### Scenario: The row counts what is left to buy
- **GIVEN** a list with oignon of two recipes, lait de coco, and « café » ticked
- **WHEN** the library is shown, then the row pressed
- **THEN** it read « Liste de courses » 2, after « Tous les éléments » and before « Catégories », and the list is open

#### Scenario: The row is there for an empty list
- **GIVEN** an empty list
- **WHEN** the library is shown
- **THEN** the row reads « Liste de courses » 0

#### Scenario: A list never received has no number
- **GIVEN** a copy that never received the list
- **WHEN** the library is shown
- **THEN** the row reads « Liste de courses » without a number
