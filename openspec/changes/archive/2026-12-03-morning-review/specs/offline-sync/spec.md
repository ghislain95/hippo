# Delta: offline-sync

## ADDED Requirements

### Requirement: Every page carries the date of the last review
Every page of a sync SHALL carry `last_review_at`, the date of the authenticated user's last review as read with the page, null before any review. The date MUST NOT advance the modification sequence nor count as an entry of the page. The date of another user MUST NOT be answered (RG-70, RG-71, RG-90, RG-97, ADR-0018, ADR-0035).

#### Scenario: A sync before any review carries a null date
- **GIVEN** a user who never completed a review
- **WHEN** the user sends a full sync
- **THEN** every page is answered with `last_review_at` null

#### Scenario: Every page of a sync carries the date of the last review
- **GIVEN** a user with three items and a review completed
- **WHEN** the user sends a full sync with `limit=1` and follows `next_cursor` to the last page
- **THEN** every page carries `last_review_at`, the date the completion answered

#### Scenario: A completed review comes with an empty incremental page
- **GIVEN** a full sync done, then a review completed and nothing else written
- **WHEN** the user sends a sync with the token of the full sync
- **THEN** the answer is one last page with every array empty and `last_review_at` the date the completion answered

#### Scenario: A review completed between two pages shows on the next page
- **GIVEN** a user with three items, a first review completed, and the first page of a full sync with `limit=1` read
- **WHEN** a later review is completed, then the user follows `next_cursor`
- **THEN** the first page carried the first date and the next page carries the later one

#### Scenario: A sync carries the date of its own user
- **GIVEN** another user who completed a review, and the user who never did
- **WHEN** the user sends a full sync, then a sync with a token the other user's sync returned
- **THEN** both answers carry `last_review_at` null

#### Scenario: A database put back answers its own review date
- **GIVEN** a review completed, a copy of the database made with the service stopped, then a later review completed on the database, then the copy put back in its place
- **WHEN** the service starts on it and the user sends a full sync
- **THEN** every page carries the date of the first review
