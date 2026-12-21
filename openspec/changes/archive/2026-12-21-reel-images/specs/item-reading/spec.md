# Delta for item-reading

## MODIFIED Requirements

### Requirement: The detail of a reel carries its sources
The complete `Item` SHALL carry `reel_sources`: null for an item never listened to nor looked at, else whether its caption was read, how its voice ended (`read`, `no_speech`, `no_video`, `too_long`, `too_large`, `unreadable`, `unavailable`, `budget`, or null when it was never listened to), whether its fiche was written after its voice was read (`in_fiche`), its transcript, null unless the voice is `read`, how its screen ended (`read`, `cover`, `blank`, `no_video`, `too_long`, `too_large`, `unreadable`, `unavailable`, `budget`, or null when it was never looked at), whether its fiche was written after its screen was read (`screen_in_fiche`), and what is written and shown on its screen, null unless the screen is `read` or `cover` (RG-106, RG-107, ADR-0017).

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
- **GIVEN** a reel of another user with its transcript and its screen text
- **WHEN** the user asks for its detail, and sends a full sync
- **THEN** the detail answers `404`, and no part of the sync holds the transcript nor the screen text

#### Scenario: A reel that was looked at carries its screen text
- **GIVEN** an analysed reel of the user whose screen is `read`, with a written and a shown text
- **WHEN** the user asks for its detail
- **THEN** `reel_sources` has `screen` `read`, `screen_in_fiche` true, and both texts whole

#### Scenario: A reel looked at but not listened to has a null voice
- **GIVEN** an analysed reel of the user looked at by a server without transcription key
- **WHEN** the user asks for its detail
- **THEN** `reel_sources` has `voice` null, `in_fiche` false, `transcript` null and `screen` `read`

#### Scenario: A reel listened to before the screen has a null screen
- **GIVEN** an analysed reel of the user listened to before this change
- **WHEN** the user asks for its detail
- **THEN** `reel_sources` has `voice` `read`, `screen` null, `screen_in_fiche` false, and `screen_text` and `screen_shown` null

#### Scenario: A screen that is missing says why
- **GIVEN** an analysed reel of the user whose screen is `budget`
- **WHEN** the user asks for its detail
- **THEN** `reel_sources` has `screen` `budget`, and `screen_text` and `screen_shown` null

## ADDED Requirements

### Requirement: The screen text is not searched
The search SHALL not look into what was read on the screen of a reel: a word that is only on screen SHALL find nothing until the fiche holds it (RG-95, RG-107).

#### Scenario: A word only on screen finds nothing
- **GIVEN** an analysed reel whose screen text alone holds `zanzibar`, and whose shown text alone holds `quokka`
- **WHEN** the user sends `GET /api/items?q=zanzibar`, then `GET /api/items?q=quokka`
- **THEN** both answers list nothing
