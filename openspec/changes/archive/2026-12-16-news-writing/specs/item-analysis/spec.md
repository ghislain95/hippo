# Delta for item-analysis

## MODIFIED Requirements

### Requirement: Sends are guarded in a fixed order
Before building a user's batch, and after reconciling and following that user's batches, the pass SHALL check in this order, and send nothing and log the reason on the first refusal: an Anthropic API key is configured; the user has no earlier batch whose cost is not recorded (still being sent, in progress, or ended without a cost); the recorded cost of the user's batches, immediate analyses and calls of the editions created in the current Paris calendar month is below `MONTHLY_BUDGET_USD` (RG-30, RG-81, RG-90).

#### Scenario: No API key, no send
- **GIVEN** no `ANTHROPIC_API_KEY` and one `extracted` public item
- **WHEN** the pass runs
- **THEN** the AI service receives no call, the item stays `extracted`, and a log line gives the reason `no_api_key`

#### Scenario: A batch without recorded cost blocks the next one
- **GIVEN** a batch of the user in progress, and one new `extracted` public item
- **WHEN** the pass runs
- **THEN** no batch is sent, the item stays `extracted`, and a log line gives the reason `cost_pending`

#### Scenario: An ended batch without cost blocks the next one
- **GIVEN** an ended batch of the user without a recorded cost, and one `extracted` public item
- **WHEN** the pass runs
- **THEN** no batch is sent and a log line gives the reason `cost_pending`

#### Scenario: Budget reached, no send
- **GIVEN** `MONTHLY_BUDGET_USD` 5, ended batches of the user created this Paris month costing 5.00 in total, and one `extracted` public item
- **WHEN** the pass runs
- **THEN** no batch is sent, the item stays `extracted`, and a log line gives the reason `budget_reached`

#### Scenario: Immediate analyses count in the nightly guard
- **GIVEN** `MONTHLY_BUDGET_USD` 5, ended batches of the user created this Paris month costing 3.00, immediate analyses of the user this Paris month costing 2.00, and one `extracted` public item
- **WHEN** the pass runs
- **THEN** no batch is sent and a log line gives the reason `budget_reached`

#### Scenario: Spend below the budget allows the send
- **GIVEN** `MONTHLY_BUDGET_USD` 5 and ended batches of the user created this Paris month costing 4.99
- **WHEN** the pass runs
- **THEN** the batch is sent

#### Scenario: Last month's spend does not count
- **GIVEN** `MONTHLY_BUDGET_USD` 5, an ended batch of the user costing 5.00 created at 23:30 Paris time on 31 January 2027, and one `extracted` public item
- **WHEN** the pass runs on 1 February 2027 at 02:00 Paris time
- **THEN** the batch is sent

#### Scenario: The month follows Paris time
- **GIVEN** `MONTHLY_BUDGET_USD` 5, an ended batch of the user costing 5.00 created at 00:30 Paris time on 1 February 2027 (23:30 UTC on 31 January), and one `extracted` public item
- **WHEN** the pass runs on 2 February 2027 at 02:00 Paris time
- **THEN** no batch is sent and a log line gives the reason `budget_reached`

#### Scenario: Another user's spend does not count
- **GIVEN** `MONTHLY_BUDGET_USD` 5, another user whose batches this month cost 5.00, and one `extracted` public item of the user
- **WHEN** the pass runs
- **THEN** the user's batch is sent and the other user's is not

#### Scenario: A failed send does not block the next night
- **GIVEN** a batch of the user that failed to be sent, and one `extracted` public item
- **WHEN** the pass runs
- **THEN** the batch is sent

#### Scenario: A batch that ended before the pass is applied before the guards
- **GIVEN** a batch of the user in progress that the AI service reports ended with valid results, not yet followed, and one new `extracted` public item
- **WHEN** the nightly pass runs
- **THEN** the results are applied, the batch is ended with its cost, and a new batch is sent with the new item the same night

#### Scenario: The calls of the editions count in the nightly guard
- **GIVEN** `MONTHLY_BUDGET_USD` 5, ended batches of the user created this Paris month costing 4.50, calls of the editions of the user this Paris month costing 0.50, and one `extracted` public item
- **WHEN** the pass runs
- **THEN** no batch is sent and a log line gives the reason `budget_reached`

### Requirement: An immediate analysis respects the monthly budget
Before an immediate analysis is sent, the recorded cost of the user's batches, immediate analyses and calls of the editions created in the current Paris calendar month SHALL be compared to `MONTHLY_BUDGET_USD`; when it is reached, nothing SHALL be sent, the answer SHALL be `409 budget-exceeded` and the refusal logged. A batch whose cost is not recorded yet SHALL NOT block it (RG-81, RG-90, ADR-0021).

#### Scenario: Budget reached, no immediate call
- **GIVEN** `MONTHLY_BUDGET_USD` 5, ended batches of the user created this Paris month costing 5.00, and an `extracted` public item
- **WHEN** the user analyses it now
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:budget-exceeded`, the AI service receives nothing, the item is unchanged, and a log line gives the reason `budget_reached`

#### Scenario: Immediate analyses count in the spend
- **GIVEN** `MONTHLY_BUDGET_USD` 5, batches of the user this Paris month costing 4.98, and immediate analyses costing 0.02, and an `extracted` public item
- **WHEN** the user analyses it now
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:budget-exceeded`

#### Scenario: Spend below the budget allows the call
- **GIVEN** `MONTHLY_BUDGET_USD` 5, a spend of the user this Paris month of 4.99, and an `extracted` public item
- **WHEN** the user analyses it now
- **THEN** the AI service receives the call

#### Scenario: Last month's immediate analyses do not count
- **GIVEN** `MONTHLY_BUDGET_USD` 5, an immediate analysis of the user costing 5.00 recorded at 00:30 Paris time on 1 February 2027 (23:30 UTC on 31 January), and an `extracted` public item
- **WHEN** the user analyses it now on 1 March 2027
- **THEN** the AI service receives the call

#### Scenario: The month of an immediate analysis follows Paris time
- **GIVEN** `MONTHLY_BUDGET_USD` 5, an immediate analysis of the user costing 5.00 recorded at 00:30 Paris time on 1 February 2027 (23:30 UTC on 31 January), and an `extracted` public item
- **WHEN** the user analyses it now on 2 February 2027
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:budget-exceeded`

#### Scenario: Another user's spend does not count for an immediate analysis
- **GIVEN** `MONTHLY_BUDGET_USD` 5, another user whose batches and immediate analyses this month cost 5.00, and an `extracted` public item of the user
- **WHEN** the user analyses it now
- **THEN** the AI service receives the call

#### Scenario: A batch in progress does not block an immediate analysis
- **GIVEN** `MONTHLY_BUDGET_USD` 5, a batch of the user in progress without a recorded cost, a recorded spend of 1.00 this month, and an `extracted` public item
- **WHEN** the user analyses it now
- **THEN** the AI service receives the call

#### Scenario: The calls of the editions count for an immediate analysis
- **GIVEN** `MONTHLY_BUDGET_USD` 5, batches of the user this Paris month costing 4.50, calls of the editions of the user this Paris month costing 0.50, and an `extracted` public item
- **WHEN** the user analyses it now
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:budget-exceeded`
