# Delta for item-reading

## ADDED Requirements

### Requirement: The detail of an item carries its cost
The complete `Item` SHALL carry `analysis_cost_micro_usd`, the cost of the item as a whole number of millionths of a US dollar, at least 1, or null when nothing was counted (RG-105, ADR-0017).

#### Scenario: The detail carries the cost
- **GIVEN** an analysed item of the user with a cost of 1 400 millionths
- **WHEN** the user sends `GET /api/items/{item_id}`
- **THEN** the answer is `200` with `analysis_cost_micro_usd` `1400`

#### Scenario: An item without cost answers null
- **GIVEN** a link just captured
- **WHEN** the user asks for its detail
- **THEN** the answer is `200` with `analysis_cost_micro_usd` null
