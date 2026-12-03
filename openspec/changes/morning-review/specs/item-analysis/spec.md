# Delta: item-analysis

## ADDED Requirements

### Requirement: The analysis dates of a user strictly increase
A valid response written to an item, by a batch or an immediate analysis, SHALL set its `analyzed_at` to the server's time, unless that is not later than the `analyzed_at` of every item of the user and than the user's last review: it SHALL then be one millisecond after the latest of them. Other users' dates MUST NOT count (RG-70, RG-71, RG-90).

#### Scenario: An analysis is dated by the server's clock
- **GIVEN** an item of the user analysed at 02:00, and the server's clock at 09:00 the same day
- **WHEN** another item of the user is analysed now
- **THEN** its `analyzed_at` is 09:00

#### Scenario: Two items analysed in the same millisecond get increasing dates
- **GIVEN** a batch of two `submitted` items with valid responses, and a server's clock that does not move
- **WHEN** the batch is applied
- **THEN** both items are `analyzed`, and the `analyzed_at` of the second line's item is one millisecond after the first's

#### Scenario: An item analysed after the clock went back gets a later date
- **GIVEN** an item of the user analysed at 10:00:05, then the server's clock set back to 10:00:02
- **WHEN** another item of the user is analysed now
- **THEN** its `analyzed_at` is 10:00:05.001

#### Scenario: A reanalysis within the same millisecond gets a later date
- **GIVEN** an `analyzed` item of the user, and a server's clock that does not move
- **WHEN** the user analyses it now
- **THEN** its `analyzed_at` is one millisecond after the previous one

#### Scenario: An item is dated after the last review even without a later item
- **GIVEN** a user whose items were all analysed before a last review recorded at 10:00, then the server's clock set back to 09:00
- **WHEN** an item of the user is analysed now
- **THEN** its `analyzed_at` is 10:00:00.001

#### Scenario: Another user's dates do not move an analysis date
- **GIVEN** another user with an item analysed at 18:00 and a last review at 18:00, and the server's clock at 09:00 the same day
- **WHEN** an item of the user is analysed now
- **THEN** its `analyzed_at` is 09:00
