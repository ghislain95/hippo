# item-editing Delta

## MODIFIED Requirements

### Requirement: The capture note and the text of a note can be changed
`user_note` SHALL be stored without surrounding whitespace. For a link or an image, a blank or `null` value SHALL clear the capture note. For a note item, `user_note` is its text: blank or `null` SHALL answer `400` with type `urn:hippo:problem:empty-note`. With `user_note_base`, the note the user started from, what sharing the link again added since (RG-04) SHALL be kept after the new note, and the same change sent twice SHALL apply once; a note changed otherwise since SHALL be replaced. `user_note_base` without `user_note` SHALL answer `400` (RG-02, RG-03, RG-04, RG-09, RG-102).

#### Scenario: The capture note of a link is changed
- **WHEN** the user sends `{"user_note": "  pour le projet X \n"}` for one of their links
- **THEN** the answer is `200` with `user_note` `pour le projet X`

#### Scenario: The capture note of an image is cleared
- **GIVEN** an image item of the user with a capture note
- **WHEN** the user sends `{"user_note": "   "}` for this item
- **THEN** the answer is `200` with `user_note` null

#### Scenario: The text of a note cannot be emptied
- **GIVEN** a note item of the user
- **WHEN** the user sends `{"user_note": " "}`, then `{"user_note": null}`, for this item
- **THEN** both answers are `400` with type `urn:hippo:problem:empty-note`, and the note keeps its text

#### Scenario: A note shared meanwhile is kept after the new one
- **GIVEN** a link with the note « pour le projet X », then shared again with « cherche le prix »
- **WHEN** the user sends `{"user_note": "pour le projet Y", "user_note_base": "pour le projet X"}`, twice
- **THEN** both answers are `200`, with a note that is « pour le projet Y », a blank line, then the dated entry « cherche le prix », once

#### Scenario: A first note shared meanwhile is kept too
- **GIVEN** a link without note, then shared again with « cherche le prix »
- **WHEN** the user sends `{"user_note": "pour le projet X", "user_note_base": null}`, twice
- **THEN** the note is « pour le projet X », a blank line, then « cherche le prix », once

#### Scenario: A note that grew by the hand of the user is sent twice
- **GIVEN** a link with the note « A »
- **WHEN** the user sends twice « A », a blank line and « B », with « A » as `user_note_base`
- **THEN** the note holds « B » once

#### Scenario: Clearing a note keeps what was shared meanwhile
- **GIVEN** a link with the note « pour le projet X », then shared again with « cherche le prix »
- **WHEN** the user sends `{"user_note": null, "user_note_base": "pour le projet X"}`
- **THEN** the note is the dated entry « cherche le prix »

#### Scenario: A note changed elsewhere is replaced
- **GIVEN** a link whose note was changed from « A » to « C » on another iPhone
- **WHEN** the user sends `{"user_note": "B", "user_note_base": "A"}`
- **THEN** the note is « B »

#### Scenario: A base without a note is refused
- **WHEN** the user sends `{"user_note_base": "A"}` for one of their links
- **THEN** the answer is `400` and nothing changes
