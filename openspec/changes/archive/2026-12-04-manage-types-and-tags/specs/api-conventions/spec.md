# Delta: api-conventions

## MODIFIED Requirements

### Requirement: Declared but not implemented routes answer 501
A route, request format or field that is declared in the contract but not implemented yet SHALL answer `501` with the problem type `urn:hippo:problem:not-implemented` to an authenticated request, until the story that owns it implements it.

#### Scenario: Declared route not implemented yet
- **WHEN** an authenticated client sends `GET /api/stats`
- **THEN** the API answers `501` with the problem type `urn:hippo:problem:not-implemented`

#### Scenario: Every declared operation answers 501 until implemented
- **WHEN** an authenticated client calls any operation of the contract other than `GET /healthz` and the operations already implemented, with a request that respects the contract
- **THEN** the API answers `501` with the problem type `urn:hippo:problem:not-implemented`
