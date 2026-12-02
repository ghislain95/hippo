# Spec Delta

## Purpose

Records where the user is in reading a fiche through `PUT /api/items/{item_id}/progress`: the reading position, the read status it moves, and the read or unread status the user forces with a gesture.

## ADDED Requirements

### Requirement: A position sent moves the read status
`PUT /api/items/{item_id}/progress` with `read_progress` SHALL store this position and answer `200` with the complete item. An item `to_read` SHALL become `in_progress`; a position of 0.95 or more SHALL make it `read`, with `read_at` set to now; a `read` item SHALL stay `read`, with the same `read_at`, whatever the position (RG-75, RG-76).

#### Scenario: Opening a fiche to read starts it
- **GIVEN** an item of the user `to_read` with `read_progress` 0
- **WHEN** the user sends `{"read_progress": 0}` for this item
- **THEN** the answer is `200` with `read_status` `in_progress` and `read_progress` 0, and the item's `change_seq` is greater

#### Scenario: The position is saved during reading
- **GIVEN** an item of the user `in_progress` at 0.2
- **WHEN** the user sends `{"read_progress": 0.4}` for this item
- **THEN** the answer is `200` with `read_status` `in_progress` and `read_progress` 0.4

#### Scenario: Reaching the end reads the fiche
- **GIVEN** an item of the user `in_progress`
- **WHEN** the user sends `{"read_progress": 0.95}` at 2026-12-02T08:00:00Z
- **THEN** the answer is `200` with `read_status` `read`, `read_progress` 0.95 and `read_at` 2026-12-02T08:00:00Z

#### Scenario: Just before the end is still in progress
- **WHEN** the user sends `{"read_progress": 0.949}` for one of their items `in_progress`
- **THEN** the answer is `200` with `read_status` `in_progress`

#### Scenario: A read item read again stays read
- **GIVEN** an item of the user `read` since 2026-11-01 with `read_progress` 1
- **WHEN** the user sends `{"read_progress": 0.3}`, then `{"read_progress": 0.98}`
- **THEN** both answers are `200` with `read_status` `read` and `read_at` still 2026-11-01, and the last `read_progress` is 0.98

#### Scenario: The same position writes nothing
- **GIVEN** an item of the user `in_progress` at 0.4
- **WHEN** the user sends `{"read_progress": 0.4}` for this item
- **THEN** the answer is `200` and the item's `updated_at` and `change_seq` are unchanged

### Requirement: The user can force read or unread
`read_status` `read` SHALL make the item `read`, with `read_at` set to now unless it was already `read`, and keep its position unless `read_progress` is sent with it. `read_status` `to_read` SHALL make it `to_read`, with `read_progress` 0 and `read_at` null, whatever position is sent with it. A forced status SHALL win over the position thresholds (RG-75).

#### Scenario: An unopened item is marked read
- **GIVEN** an item of the user `to_read`
- **WHEN** the user sends `{"read_status": "read"}` for this item at 2026-12-02T08:00:00Z
- **THEN** the answer is `200` with `read_status` `read`, `read_at` 2026-12-02T08:00:00Z and `read_progress` 0

#### Scenario: Marked read with a position
- **GIVEN** an item of the user `in_progress` at 0.1
- **WHEN** the user sends `{"read_status": "read", "read_progress": 0.2}` for this item
- **THEN** the answer is `200` with `read_status` `read` and `read_progress` 0.2

#### Scenario: A read item is marked unread
- **GIVEN** an item of the user `read` with `read_progress` 1 and a `read_at`
- **WHEN** the user sends `{"read_status": "to_read"}` for this item
- **THEN** the answer is `200` with `read_status` `to_read`, `read_progress` 0 and `read_at` null

#### Scenario: Marked unread wins over the position sent
- **GIVEN** an item of the user `in_progress` at 0.5
- **WHEN** the user sends `{"read_status": "to_read", "read_progress": 0.97}` for this item
- **THEN** the answer is `200` with `read_status` `to_read`, `read_progress` 0 and `read_at` null

#### Scenario: Marking read again keeps the first date
- **GIVEN** an item of the user `read` since 2026-11-01
- **WHEN** the user sends `{"read_status": "read"}` for this item
- **THEN** the answer is `200` with `read_at` still 2026-11-01, and the item's `change_seq` is unchanged

### Requirement: The progress body follows the contract strictly
The body SHALL be a JSON object with `read_progress`, `read_status` or both. An empty object, an undeclared member, data after the value, a member of the wrong type or `null`, a position below 0 or above 1, or a `read_status` other than `read` and `to_read` (`in_progress` included) SHALL answer `400` with type `about:blank` and change nothing (ADR-0019).

#### Scenario: Empty body
- **WHEN** the user sends `{}` for one of their items
- **THEN** the answer is `400` with type `about:blank`

#### Scenario: Position out of bounds
- **WHEN** the user sends `{"read_progress": -0.1}`, then `{"read_progress": 1.01}`, for one of their items
- **THEN** both answers are `400` with type `about:blank`, and the item is unchanged

#### Scenario: In progress cannot be forced
- **WHEN** the user sends `{"read_status": "in_progress"}` for one of their items `to_read`
- **THEN** the answer is `400` with type `about:blank`, and the item is still `to_read`

#### Scenario: Null or undeclared member
- **WHEN** the user sends `{"read_progress": null}`, then `{"read_progress": 0.5, "page": 3}`, for one of their items
- **THEN** both answers are `400` with type `about:blank`

### Requirement: Only the owner records progress
An unknown item, a deleted item or another user's item SHALL answer `404` with type `about:blank` and change nothing (RG-90).

#### Scenario: Another user's item
- **GIVEN** an item of another user `to_read`
- **WHEN** the user sends `{"read_progress": 0.5}` for this item
- **THEN** the answer is `404`, and the other user's item is still `to_read` at 0

#### Scenario: A deleted item
- **GIVEN** an item of the user deleted
- **WHEN** the user sends `{"read_status": "read"}` for this item
- **THEN** the answer is `404`

### Requirement: Progress is independent of processing and privacy
Recording progress SHALL leave the processing status, the fiche, the privacy flag and `user_edited` unchanged, for any processing status, private items included (RG-11, RG-61).

#### Scenario: A private item not analysed yet can be read
- **GIVEN** a private `extracted` note item of the user
- **WHEN** the user sends `{"read_progress": 1}` for this item
- **THEN** the answer is `200` with `read_status` `read`, the item still private and `extracted`, `user_edited` empty
