# statistics

## MODIFIED Requirements

### Requirement: The cost of the month is the spend the budget guards read
`month_cost_usd` SHALL be the recorded cost of the user's batches, immediate analyses, transcriptions of reels, screen calls of reels, comparisons of items, web searches and calls of the editions created in the month, the sum the budget guards compare to the budget (RG-80, RG-81, RG-82, RG-106, RG-107, RG-143, RG-144). `monthly_budget_usd` SHALL be the budget, and `budget_reached` SHALL be true exactly when `month_cost_usd` is at least the budget.

#### Scenario: Batches and immediate analyses of the month are added
- **GIVEN** a batch that cost 0.40 $ and an immediate analysis that cost 0.05 $, both this month, and a batch of last month that cost 1 $
- **WHEN** the user reads the statistics
- **THEN** `month_cost_usd` is `0.45` and `budget_reached` is false with a budget of 5 $

#### Scenario: The month follows Paris time
- **GIVEN** an immediate analysis sent on 31 October at 23:30 UTC, which is 1 November at 0:30 in Paris
- **WHEN** the user reads the statistics on 15 November
- **THEN** its cost counts in `month_cost_usd`

#### Scenario: A batch counts in the month it was sent
- **GIVEN** a batch sent on 31 October in Paris time and ended on 1 November
- **WHEN** the user reads the statistics in November
- **THEN** its cost does not count in `month_cost_usd`

#### Scenario: The budget reached is flagged
- **GIVEN** a budget of 5 $ and batches of the month that cost 5 $ in all
- **WHEN** the user reads the statistics
- **THEN** `month_cost_usd` is `5`, `monthly_budget_usd` is `5` and `budget_reached` is true

#### Scenario: A budget of zero is reached at once
- **GIVEN** a budget of 0 $ and nothing spent this month
- **WHEN** the user reads the statistics
- **THEN** `budget_reached` is true, as no analysis may be sent

#### Scenario: The calls of the editions are added
- **GIVEN** a batch that cost 0.40 $ and the calls of an edition that cost 0.02 $, both this month, and calls of an edition of last month that cost 0.50 $
- **WHEN** the user reads the statistics
- **THEN** `month_cost_usd` is `0.42`

#### Scenario: The transcriptions are added
- **GIVEN** a batch that cost 0.40 $ and transcriptions that cost 0.02 $, both this month, and transcriptions of last month that cost 0.50 $
- **WHEN** the user reads the statistics
- **THEN** `month_cost_usd` is `0.42`

#### Scenario: The screen calls are added
- **GIVEN** a batch that cost 0.40 $ and screen calls that cost 0.02 $, both this month, and screen calls of last month that cost 0.50 $
- **WHEN** the user reads the statistics
- **THEN** `month_cost_usd` is `0.42`

#### Scenario: The comparisons are added
- **GIVEN** a batch that cost 0.40 $ and comparisons that cost 0.02 $, both this month, and comparisons of last month that cost 0.50 $
- **WHEN** the user reads the statistics
- **THEN** `month_cost_usd` is `0.42`

#### Scenario: The web searches are added
- **GIVEN** a batch that cost 0.40 $ and web searches that cost 0.02 $, both this month, and web searches of last month that cost 0.50 $
- **WHEN** the user reads the statistics
- **THEN** `month_cost_usd` is `0.42`
