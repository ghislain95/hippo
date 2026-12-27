## MODIFIED Requirements

### Requirement: A completion outside the contract is refused
A completion whose body is missing, is not one JSON object with `reviewed_until` alone, whose date is null, unreadable, the zero date or outside years 1 to 9999 in UTC, or whose header `Completion-Id` is there and is not one ULID, MUST answer `400` with type `about:blank` and record nothing (RG-71, RG-153, ADR-0017).

#### Scenario: An empty object is refused
- **WHEN** the user completes the review with `{}`
- **THEN** the answer is `400` with type `about:blank`, and `last_review_at` is still null

#### Scenario: A null date is refused
- **WHEN** the user completes the review with `{"reviewed_until": null}`
- **THEN** the answer is `400` with type `about:blank`, and `last_review_at` is still null

#### Scenario: An empty body is refused
- **WHEN** the user completes the review without a body
- **THEN** the answer is `400` with type `about:blank`, and `last_review_at` is still null

#### Scenario: An undeclared member is refused
- **WHEN** the user completes the review with a valid `reviewed_until` and a member `items`
- **THEN** the answer is `400` with type `about:blank`, and `last_review_at` is still null

#### Scenario: An unreadable date is refused
- **WHEN** the user completes the review with `"garbage"`, then with the number 1764720000, as `reviewed_until`
- **THEN** both answers are `400` with type `about:blank`, and `last_review_at` is still null

#### Scenario: The zero date is refused
- **WHEN** the user completes the review with `0001-01-01T00:00:00Z`
- **THEN** the answer is `400` with type `about:blank`, and `last_review_at` is still null

#### Scenario: A date before year 1 in UTC is refused
- **WHEN** the user completes the review with `0000-01-01T00:00:00+23:59`, then reads the review and sends a full sync
- **THEN** the completion answers `400` with type `about:blank`, and both reads answer `200` with `last_review_at` null

#### Scenario: A date after year 9999 in UTC is refused
- **WHEN** the user completes the review with `9999-12-31T23:59:59-23:59`
- **THEN** the answer is `400` with type `about:blank`, and `last_review_at` is still null

#### Scenario: A name that is no ULID is refused
- **GIVEN** a user with 100 filed items (`hundredth-item`)
- **WHEN** the user completes the review with a valid body and the `Completion-Id` `garbage`, then an empty one, then two of them, then a valid one
- **THEN** the first three answers are `400` with type `about:blank` and record nothing, and the last is `200` with `hundred` 100
