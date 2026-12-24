# statistics Specification

## Purpose
Describes the statistics of `GET /api/stats`: the user's items by processing status, the queue of the next nightly batch, the failures, and the AI cost of the current month, the comparisons of fiches included, against the monthly budget, which the Settings screen shows (RG-81, RG-82).

Terms used below: **the user** is the authenticated user, **another user** a second user of the same database; **the month** is the current calendar month in Paris time; **the budget** is `MONTHLY_BUDGET_USD`. Every scenario runs on a real SQLite database with every migration applied; dates come from a clock the test sets; recorded costs, deleted items and the other user's data are written by test fixtures.

## Requirements

### Requirement: Items are counted by processing status
`GET /api/stats` SHALL answer in `items_by_status` the number of the user's live items at each processing status (`queued`, `extracted`, `submitted`, `analyzed`, `failed`), private items included, and `failed_count` equal to the number in `failed` (RG-35, RG-90). A deleted item SHALL count nowhere. A status without items SHALL be answered as `0`.

#### Scenario: Items are counted at each status
- **GIVEN** a user with items at every processing status, two of them `analyzed`
- **WHEN** the user reads the statistics
- **THEN** the answer is `200`, each status holds its number of items, `analyzed` is `2`, and `failed_count` equals `items_by_status.failed`

#### Scenario: Private items are counted by status
- **GIVEN** a private item waiting at `extracted` and a private item `analyzed` before it was made private
- **WHEN** the user reads the statistics
- **THEN** both are counted, one in `extracted` and one in `analyzed`

#### Scenario: A deleted item is not counted
- **GIVEN** an item `failed`, then deleted by the user
- **WHEN** the user reads the statistics
- **THEN** `items_by_status.failed` and `failed_count` are `0`

#### Scenario: A user without items reads zeros
- **GIVEN** a user who never captured anything and spent nothing
- **WHEN** the user reads the statistics
- **THEN** every count is `0`, `queue_size` is `0`, `month_cost_usd` is `0` and `budget_reached` is false

### Requirement: The queue is what the next nightly batch would select
`queue_size` SHALL be the number of the user's live items that the nightly batch would select, without its cap of 200 items: `extracted` and not private (RG-12, RG-32). A queued reanalysis SHALL count; an item still waiting for its extraction SHALL not.

#### Scenario: Only extracted public items are in the queue
- **GIVEN** one item `queued`, two public items `extracted`, one private item `extracted` and one item `submitted`
- **WHEN** the user reads the statistics
- **THEN** `queue_size` is `2`

#### Scenario: A queued reanalysis is in the queue
- **GIVEN** an analysed item queued again with « Relancer »
- **WHEN** the user reads the statistics
- **THEN** it is counted in `queue_size` and in `items_by_status.extracted`

#### Scenario: The queue is not capped at the size of a batch
- **GIVEN** 201 public items `extracted`
- **WHEN** the user reads the statistics
- **THEN** `queue_size` is `201`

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

### Requirement: Statistics belong to the user and send nothing
The statistics SHALL count only the user's items and spend (RG-90). Reading them SHALL send nothing to the AI, write nothing, and log no item content.

#### Scenario: Another user's items and spend are not counted
- **GIVEN** another user with items at every status and a batch of the month that cost 3 $
- **WHEN** the user, who has none, reads the statistics
- **THEN** every count is `0` and `month_cost_usd` is `0`

#### Scenario: Reading the statistics sends nothing to the AI
- **GIVEN** items waiting in the queue and a budget not reached
- **WHEN** the user reads the statistics
- **THEN** the AI receives no call and no item changes

#### Scenario: Statistics need the token
- **WHEN** a client reads the statistics without the token
- **THEN** the answer is `401`
