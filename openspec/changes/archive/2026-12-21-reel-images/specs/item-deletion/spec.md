# Delta for item-deletion

## ADDED Requirements

### Requirement: The screen text goes with its reel
Deleting a reel SHALL remove its screen outcome and its written and shown texts with the rest of the item; the cost of its screen calls SHALL stay in the month's spend (RG-79, RG-81, RG-107).

#### Scenario: The screen text goes with its reel
- **GIVEN** an analysed reel with its transcript and its screen text, whose screen calls cost 0.003
- **WHEN** the user deletes it, then sends a sync and reads the statistics
- **THEN** the sync answers its tombstone without any screen text, the database holds no part of it, and `month_cost_usd` still holds the 0.003
