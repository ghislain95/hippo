# Delta: image-assets

## MODIFIED Requirements

### Requirement: Another user's or an unknown asset is not found
`GET /api/assets/{asset_id}` SHALL answer `404` with a problem body and `Cache-Control: no-store` for an asset that does not exist or belongs to another user, and `401` without a valid token. No cache SHALL keep that `404`: the iPhone would answer it again once the image is there (RG-90, ADR-0016, ADR-0018).

#### Scenario: Another user's asset
- **GIVEN** user A captured an image
- **WHEN** user B requests its asset
- **THEN** the answer is `404` with a problem body and `Cache-Control: no-store`

#### Scenario: Unknown asset
- **WHEN** the user requests an asset id that was never created
- **THEN** the answer is `404` with a problem body and `Cache-Control: no-store`

#### Scenario: Asset without token
- **WHEN** a client requests an existing asset without `Authorization` header
- **THEN** the answer is `401`
