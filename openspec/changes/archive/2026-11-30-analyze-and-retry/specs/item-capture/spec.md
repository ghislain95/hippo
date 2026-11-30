# Spec Delta

## MODIFIED Requirements

### Requirement: A duplicate can only make an item private
A duplicate link capture with `is_private` true SHALL make the existing item private and keep its fiche; when that item is an `extracted` item with a fiche (a queued reanalysis), it SHALL go back to `analyzed` with its fiche, `attempts` 0, no `last_error` and no cut-retry mark, as when Privé is checked by hand (item-editing). A duplicate capture without `is_private`, or with `is_private` false, SHALL never make a private item public (RG-15, RG-12, RG-14).

#### Scenario: Duplicate marked private
- **GIVEN** a public item for `https://example.com/a`
- **WHEN** the user captures `{"url": "https://example.com/a", "is_private": true}`
- **THEN** the answer is `200` with the existing item and `is_private` true

#### Scenario: A duplicate capture checked Privé cancels a queued reanalysis
- **GIVEN** an `analyzed` public item for `https://example.com/a`, queued again with « Relancer »
- **WHEN** the user captures `{"url": "https://example.com/a", "is_private": true}`
- **THEN** the answer is `200` with the existing item private, `analyzed`, its fiche and the same `analyzed_at`, and the nightly batch does not carry it

#### Scenario: Replaying an old private capture does not make the item private again
- **GIVEN** a public item for `https://example.com/a` that a duplicate capture with `is_private` true and `client_id` `01JB8Z6Q4M1X2Y3Z4A5B6C7D8G` made private, then made public again by the user
- **WHEN** that capture is replayed
- **THEN** the answer is `200` and the item's `is_private` is false

#### Scenario: Unmarked duplicate keeps an item private
- **GIVEN** a private item for `https://example.com/a`
- **WHEN** the user captures `{"url": "https://example.com/a", "is_private": false}`
- **THEN** the answer is `200` and the item's `is_private` is still true
