## MODIFIED Requirements

### Requirement: Requests that break the contract answer 400
A request whose parameters or body do not match the types of the contract SHALL answer `400` with a problem body of type `about:blank`, before the route runs. For an implemented operation, a JSON body that holds a member the contract does not declare, or data after the JSON value, SHALL also answer `400` with type `about:blank` (ADR-0017). A member name SHALL match the contract only with its exact case: any other spelling is a member the contract does not declare. A JSON body that holds the same member twice SHALL answer `400` with type `about:blank` too, whatever its values.

#### Scenario: Query parameter of the wrong type
- **WHEN** an authenticated client sends `GET /api/items?limit=abc`
- **THEN** the API answers `400` with a problem body of type `about:blank`

#### Scenario: Malformed JSON body
- **WHEN** an authenticated client sends `POST /api/items` with `Content-Type: application/json` and the body `{not json`
- **THEN** the API answers `400` with a problem body of type `about:blank`

#### Scenario: Undeclared member in the body of an implemented operation
- **WHEN** an authenticated client sends `POST /api/items` with `{"url": "https://example.com/a", "unknown": 1}`
- **THEN** the API answers `400` with a problem body of type `about:blank`

#### Scenario: Member name in another case
- **WHEN** an authenticated client sends `PATCH /api/categories/{category_id}` for one of its categories with `{"NAME": "Photo"}`
- **THEN** the API answers `400` with a problem body of type `about:blank` and the category is unchanged

#### Scenario: Member given twice
- **WHEN** an authenticated client sends `PATCH /api/categories/{category_id}` for one of its categories with `{"name": null, "name": "Photo"}`
- **THEN** the API answers `400` with a problem body of type `about:blank` and the category is unchanged
