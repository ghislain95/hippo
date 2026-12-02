# Spec Delta

## ADDED Requirements

### Requirement: A capture after a deletion creates a new item
A capture replayed with the `client_id` of a deleted item, or a link whose normalised URL was the one of a deleted item, SHALL create a new item and answer `201`; the deleted item SHALL stay deleted (RG-04, RG-08, RG-79).

#### Scenario: A replayed capture after the deletion of its item creates a new item
- **GIVEN** the user captured `{"url": "https://example.com/a", "client_id": "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E"}`, then deleted the item
- **WHEN** they send exactly the same capture again
- **THEN** the answer is `201` with a new item `id`, and the deleted item still answers `404`

#### Scenario: A replayed image capture after deletion stores the image again
- **GIVEN** the user captured an image with a `client_id`, then deleted the item
- **WHEN** they send the same capture again
- **THEN** the answer is `201` with a new item carrying one new asset, served byte for byte

#### Scenario: A link captured again after its deletion creates a new item
- **GIVEN** the user captured `https://example.com/a`, then deleted the item
- **WHEN** they capture `https://example.com/a/?utm_source=x`
- **THEN** the answer is `201` with a new item `id`, `queued`, without the deleted item's note nor classification

## MODIFIED Requirements

### Requirement: A replayed capture returns the existing item
A valid capture carrying a `client_id` that the same user already used, for a capture that created an item or for one merged into an existing item, SHALL create nothing, change nothing and answer `200` with that item in its current state, whatever the rest of the body, as long as that item is not deleted. A `client_id` used by another user SHALL have no effect. A `client_id` that is not a ULID SHALL be refused with `400` type `about:blank` (RG-08, RG-90).

#### Scenario: Replay of the same capture
- **GIVEN** the user captured `{"url": "https://example.com/a", "client_id": "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E"}` and got `201`
- **WHEN** they send exactly the same capture again
- **THEN** the answer is `200` with the same item `id`, and the item is unchanged

#### Scenario: Replay with a different body
- **GIVEN** the user captured `https://example.com/a` with `client_id` `01JB8Z6Q4M1X2Y3Z4A5B6C7D8E`
- **WHEN** they send `{"url": "https://example.com/b", "user_note": "other", "client_id": "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E"}`
- **THEN** the answer is `200` with the first item, whose `url` is still `https://example.com/a` and `user_note` still null

#### Scenario: Concurrent replays create one item
- **WHEN** the user sends the same capture with the same `client_id` several times at once
- **THEN** exactly one answer is `201`, the others are `200`, and all carry the same item `id`

#### Scenario: Same client_id from another user
- **GIVEN** user A captured a link with `client_id` `01JB8Z6Q4M1X2Y3Z4A5B6C7D8E`
- **WHEN** user B captures a link with the same `client_id`
- **THEN** user B gets `201` with a new item of their own, and user A's item is not returned

#### Scenario: Captures without client_id are never replays
- **WHEN** the user captures two different URLs without `client_id`
- **THEN** both answers are `201` with different `id` values

#### Scenario: Malformed client_id
- **WHEN** the user captures `{"url": "https://example.com/a", "client_id": "not-a-ulid"}` or `{"url": "https://example.com/a", "client_id": ""}`
- **THEN** each answer is `400` with type `about:blank` and no item is created

#### Scenario: Replay of a duplicate capture appends its note once
- **GIVEN** an item for `https://example.com/a` without note, and a capture `{"url": "https://example.com/a?utm_source=x", "user_note": "to test", "client_id": "01JB8Z6Q4M1X2Y3Z4A5B6C7D8F"}` answered `200`
- **WHEN** the user sends that capture again
- **THEN** the answer is `200` with the same item and `user_note` is still `to test`, once
