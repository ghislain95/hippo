# Delta for item-reading

## ADDED Requirements

### Requirement: The detail of a reel carries its sources
The complete `Item` SHALL carry `reel_sources`: null for an item never listened to, else whether its caption was read, how its voice ended (`read`, `no_speech`, `no_video`, `too_long`, `too_large`, `unreadable`, `unavailable`, `budget`), whether its fiche was written after its voice was read (`in_fiche`), and its transcript, null unless the voice is `read` (RG-106, ADR-0017).

#### Scenario: A reel that was listened to carries its transcript
- **GIVEN** an analysed reel of the user with its caption and its transcript
- **WHEN** the user sends `GET /api/items/{item_id}`
- **THEN** the answer is `200` with `reel_sources` `caption` true, `voice` `read`, `in_fiche` true and the whole `transcript`, and no `content_text` member

#### Scenario: A voice that is missing says why
- **GIVEN** an analysed reel of the user whose caption was not read and whose voice is `no_video`
- **WHEN** the user asks for its detail
- **THEN** `reel_sources` has `caption` false, `voice` `no_video` and `transcript` null

#### Scenario: An item never listened to has no sources
- **GIVEN** a web page, a note, an image and a private reel of the user
- **WHEN** the user asks for each detail
- **THEN** each answers `200` with `reel_sources` null

#### Scenario: Another user's transcript is never answered
- **GIVEN** a reel of another user with its transcript
- **WHEN** the user asks for its detail, and sends a full sync
- **THEN** the detail answers `404`, and no part of the sync holds the transcript

### Requirement: The transcript is not searched
The search SHALL not look into the transcript of a reel: a word that is only said SHALL find nothing until the fiche holds it (RG-95, RG-106).

#### Scenario: A word only said finds nothing
- **GIVEN** an analysed reel whose transcript alone holds `zanzibar`
- **WHEN** the user sends `GET /api/items?q=zanzibar`
- **THEN** the answer lists nothing
