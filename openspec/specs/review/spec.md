# review Specification

## Purpose
Describes the review: what `GET /api/review` shows of what the AI filed since the last review (analysed items and proposals), and how `POST /api/review/done` records the date up to which the user has seen the analysed items, so that an item analysed meanwhile is never missed. The hundred it answers beside is in `hundredth-item`.

Terms used below: **the user** is the authenticated user, **another user** a second user of the same database; **completing the review** is `POST /api/review/done`; **the review date** is `last_review_at`; a **proposal** is a `proposed` category or content type. Every scenario runs on a real SQLite database with every migration applied; dates come from a clock the test sets; the other user's data and deleted proposals are written by test fixtures.

Unless a scenario says « a user just created » or « a new user », its users have the former starting tree: the 24 categories of two levels `docs/metier.md` § 6 held before 16 December 2026, which the only user in production has.

## Requirements

### Requirement: The review lists the items analysed since the last review
`GET /api/review` SHALL answer in `items` every live item of the user whose `analyzed_at` is later than the review date, every live analysed item before any review, ordered by `analyzed_at` then `id`, latest first. It SHALL answer them all in one response, whatever their number (RG-70, RG-90).

#### Scenario: The first review lists every analysed item
- **GIVEN** a user who never completed a review, with three items analysed on different days
- **WHEN** the user reads the review
- **THEN** the answer is `200` with the three items, the last analysed first, and `last_review_at` null

#### Scenario: The next review lists only what was analysed since
- **GIVEN** a review completed, then one item analysed
- **WHEN** the user reads the review
- **THEN** `items` holds that item only, and `last_review_at` is the recorded date

#### Scenario: An item is listed with its type, category and tags
- **GIVEN** an item analysed as a `recipe`, in a category, with two tags
- **WHEN** the user reads the review
- **THEN** the item is answered with the summary `GET /api/items` answers for it: its `content_type`, `category_id` and `tag_ids`

#### Scenario: A nightly reanalysis brings an item back
- **GIVEN** an item reviewed, then queued again with « Relancer » and analysed by the next batch
- **WHEN** the user reads the review
- **THEN** the item is listed

#### Scenario: An immediate reanalysis brings an item back
- **GIVEN** an item reviewed, then analysed now
- **WHEN** the user reads the review
- **THEN** the item is listed

#### Scenario: An edited item does not come back
- **GIVEN** an item reviewed, then pinned and moved to another category by the user
- **WHEN** the user reads the review
- **THEN** the item is not listed

#### Scenario: An item waiting for its reanalysis is listed
- **GIVEN** an item analysed since the last review, then queued again with « Relancer »
- **WHEN** the user reads the review
- **THEN** the item is listed with `status` `extracted`

#### Scenario: An item whose reanalysis failed is listed
- **GIVEN** an item analysed since the last review, then `failed` by its reanalysis
- **WHEN** the user reads the review
- **THEN** the item is listed with `status` `failed`

#### Scenario: A never analysed or deleted item is not listed
- **GIVEN** a `queued` item, an `extracted` item, an item `failed` without any analysis, and an analysed item then deleted
- **WHEN** the user reads the review
- **THEN** `items` is empty

#### Scenario: An item whose stored fiche is unreadable is listed
- **GIVEN** an analysed item whose stored fiche does not decode into a fiche of a known template
- **WHEN** the user reads the review
- **THEN** the answer is `200` and the item is listed

#### Scenario: A review of many items comes in one response
- **GIVEN** a user with 250 items analysed since the last review, each with a tag
- **WHEN** the user reads the review
- **THEN** `items` holds the 250 items with their tags, in order

#### Scenario: Another user's items are never listed
- **GIVEN** another user with an analysed item, and the user with none
- **WHEN** the user reads the review
- **THEN** `items` is empty and `reviewed_until` is null

### Requirement: A private item with a result is reviewed like the others
The review SHALL list an item checked Privé after its analysis or during it, which kept its result, and MUST NOT send anything to the AI service, when read or completed (RG-12, RG-13, RG-14, RG-70).

#### Scenario: An item checked Privé after its analysis is listed
- **GIVEN** an item analysed since the last review, then checked Privé
- **WHEN** the user reads the review
- **THEN** the item is listed with `is_private` true

#### Scenario: An item checked Privé during its batch is listed
- **GIVEN** a `submitted` item checked Privé after its batch left, then analysed by that batch
- **WHEN** the user reads the review
- **THEN** the item is listed with `is_private` true

#### Scenario: A private item never analysed is not listed
- **GIVEN** an `extracted` item captured Privé
- **WHEN** the user reads the review
- **THEN** the item is not listed

#### Scenario: The review sends nothing to the AI
- **GIVEN** a private item and a public item to review
- **WHEN** the user reads the review, then completes it
- **THEN** the AI service received no request

### Requirement: The review lists every proposal
`GET /api/review` SHALL answer every `proposed`, non-deleted category of the user and every `proposed`, non-deleted content type, whatever its date, as the sync answers them, in creation order. A content type is shared by every user, its `proposal_reason` included, with the user's `item_count` only (RG-57, RG-70, RG-73, RG-90, ADR-0022).

#### Scenario: The review lists proposed categories and types
- **GIVEN** a proposed category and a proposed content type, each with a reason and one item of the user
- **WHEN** the user reads the review
- **THEN** both are answered with `status` `proposed`, their `proposal_reason` and `item_count` 1

#### Scenario: A proposal left untouched comes back
- **GIVEN** a proposed category and a proposed content type, and a review completed
- **WHEN** the user reads the review again
- **THEN** `items` is empty and both proposals are listed

#### Scenario: An active or deleted category or type is not listed
- **GIVEN** the starting categories and content types, and a proposed category and a proposed content type both deleted
- **WHEN** the user reads the review
- **THEN** `proposed_categories` and `proposed_content_types` are empty

#### Scenario: A proposed subcategory shows the colour of its root
- **GIVEN** a proposed subcategory without colour under a root of colour `#3A7D44`
- **WHEN** the user reads the review
- **THEN** it is answered with `color` null and `display_color` `#3A7D44`

#### Scenario: Another user's proposed category is never listed
- **GIVEN** another user with a proposed category
- **WHEN** the user reads the review
- **THEN** `proposed_categories` is empty

#### Scenario: A type proposed for another user is listed with its reason
- **GIVEN** a content type `wine` proposed by the analysis of another user's item, with a `proposal_reason`
- **WHEN** the user reads the review
- **THEN** `wine` is listed with its `proposal_reason` and `item_count` 0

### Requirement: The review answers the date to complete it with
`GET /api/review` SHALL answer `reviewed_until`, the later of the greatest `analyzed_at` listed and the review date, null only when neither exists, read in the same state of the database as the items (RG-71).

#### Scenario: reviewed_until is the latest analysis listed
- **GIVEN** items analysed at 02:00 and 02:01 since the last review
- **WHEN** the user reads the review
- **THEN** `reviewed_until` is 02:01

#### Scenario: A review with only proposals answers the review date
- **GIVEN** a review completed, nothing analysed since, and a proposed category
- **WHEN** the user reads the review
- **THEN** `items` is empty, the category is listed, and `reviewed_until` equals `last_review_at`

#### Scenario: Nothing ever analysed answers no date
- **GIVEN** a user without any analysed item nor completed review, and a proposed content type
- **WHEN** the user reads the review
- **THEN** `reviewed_until` and `last_review_at` are null

### Requirement: Completing the review records the date seen
`POST /api/review/done` with `{"reviewed_until": <date>}` SHALL record that date, in UTC and truncated to the millisecond, as the user's review date and answer `200` with the stored `last_review_at`. An item analysed after the review was read SHALL appear at the next review (RG-71, RG-90).

#### Scenario: Completing the review records reviewed_until
- **GIVEN** a review read with a `reviewed_until`
- **WHEN** the user completes the review with it
- **THEN** the answer is `200` with `last_review_at` equal to it, and the next review has no item and that `last_review_at`

#### Scenario: An item analysed during the review comes back
- **GIVEN** a review read, then an item analysed
- **WHEN** the user completes the review with the `reviewed_until` read, then reads the review
- **THEN** `items` holds that item only

#### Scenario: An item analysed in the same millisecond as the last one seen comes back
- **GIVEN** a review read after the analysis of an item, then another item analysed while the server's clock has not moved
- **WHEN** the user completes the review with the `reviewed_until` read, then reads the review
- **THEN** `items` holds the second item only

#### Scenario: An item analysed after the clock went back during the review comes back
- **GIVEN** a review read after an analysis at 10:00:05, then the clock set back to 10:00:02, an item analysed, and the clock at 10:00:04
- **WHEN** the user completes the review with the `reviewed_until` read, then reads the review
- **THEN** `items` holds the item analysed after the clock went back

#### Scenario: An item analysed after the clock went back past the last review is shown
- **GIVEN** a review completed at 10:00:05, then the clock set back to 10:00:02 and an item analysed
- **WHEN** the user reads the review
- **THEN** `items` holds that item

#### Scenario: A date with an offset and microseconds is stored in UTC milliseconds
- **GIVEN** a user who never completed a review, on 3 December 2026 at noon UTC
- **WHEN** the user completes the review with `2026-12-03T03:00:00.1239+01:00`
- **THEN** the recorded date is `2026-12-03T02:00:00.123Z`

#### Scenario: Completing changes no item and no proposal
- **GIVEN** an item and a proposed category to review, and a full sync done
- **WHEN** the user completes the review, then sends a sync with the token
- **THEN** the sync answers no row

#### Scenario: Completing records nothing for another user
- **GIVEN** another user who never completed a review, with an analysed item
- **WHEN** the user completes the review, then the other user reads the review
- **THEN** the other user's review has `last_review_at` null and lists the item

#### Scenario: The review date survives a restart
- **GIVEN** a review completed
- **WHEN** the service restarts on the same database and the user reads the review
- **THEN** `last_review_at` is the recorded date

### Requirement: The review date never goes back nor passes the server's clock
Completing the review with a date that is not later than the review date SHALL change nothing, and with a date later than the server's clock SHALL record the server's time, unless the review date is already later. The answer SHALL be `200` with the stored date (RG-71).

#### Scenario: An older date changes nothing
- **GIVEN** a review completed at a date
- **WHEN** the user completes the review with an earlier date
- **THEN** the answer is `200` with the date already recorded

#### Scenario: The same date sent again changes nothing
- **GIVEN** a review completed with a `reviewed_until`, then an item analysed an hour later
- **WHEN** the user completes the review with that `reviewed_until` again
- **THEN** the answer is `200` with the same date, and the next review holds the item

#### Scenario: A date in the future is recorded as the server's time
- **GIVEN** a server's clock at 08:00
- **WHEN** the user completes the review with a date in 2030
- **THEN** the answer is `200` with 08:00

#### Scenario: A date in the future sent again moves to the server's time
- **GIVEN** a review completed at 08:00 with a date in 2030, and a server's clock now at 09:00
- **WHEN** the user completes the review with the same date
- **THEN** the answer is `200` with 09:00

#### Scenario: A clock set back does not move the review date back
- **GIVEN** a review completed at 10:00:05, then the clock set back to 10:00:02
- **WHEN** the user completes the review with the date 10:00:05
- **THEN** the answer is `200` with 10:00:05

#### Scenario: Two completions at once keep the later date
- **GIVEN** two dates in the past, one later than the other
- **WHEN** the user completes the review with both at the same time
- **THEN** both answers are `200`, and the next review carries the later date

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

### Requirement: The review needs the token and logs no content
`GET /api/review` and `POST /api/review/done` MUST answer `401` without a valid token, and no log line SHALL hold the content of an item, of a proposal or of the request body (RG-90, ADR-0016, ADR-0027).

#### Scenario: The review is refused without a valid token
- **WHEN** a client sends `GET /api/review` and a valid `POST /api/review/done`, without a token then with a wrong one
- **THEN** the four answers are `401`, and the user's `last_review_at` is still null

#### Scenario: The review logs no content
- **GIVEN** an analysed item titled « Tarte tatin » in a proposed category « Pâtisserie »
- **WHEN** the user reads the review, completes it, then sends a completion with the date `garbage`
- **THEN** no log line holds `Tarte tatin`, `Pâtisserie` nor `garbage`
