# item-editing Delta

## MODIFIED Requirements

### Requirement: The capture note and the text of a note can be changed
`user_note` SHALL be stored without surrounding whitespace. For a link or an image, a blank or `null` value SHALL clear the capture note. For a note item, `user_note` is its text: blank or `null` SHALL answer `400` with type `urn:hippo:problem:empty-note`. `user_note_bases` are the notes the change may have started from, 1 to 20, null for none: the client cannot know which of its former changes arrived. The base kept SHALL be the longest one that the stored note is, or continues with dated entries; else none, when the list holds null. What sharing the link again added since this base (RG-04) SHALL be kept after the new note, dated the day of the change when it was the first note, and the same change sent twice SHALL apply once. A note that comes from none of the bases was changed elsewhere: a new note SHALL replace it, and a clearing SHALL leave it, since the user did not see it. `user_note_bases` without `user_note`, null, empty or longer SHALL answer `400` (RG-02, RG-03, RG-04, RG-09, RG-102).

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
- **WHEN** the user sends `{"user_note": "pour le projet Y", "user_note_bases": ["pour le projet X"]}`, twice
- **THEN** both answers are `200`, with a note that is « pour le projet Y », a blank line, then the dated entry « cherche le prix », once

#### Scenario: A first note shared meanwhile is kept too
- **GIVEN** a link without note, then shared again with « cherche le prix »
- **WHEN** the user sends `{"user_note": "pour le projet X", "user_note_bases": [null]}`, twice
- **THEN** the note is « pour le projet X », a blank line, then « cherche le prix » dated of that day, once

#### Scenario: A note that grew by the hand of the user is sent twice
- **GIVEN** a link with the note « A »
- **WHEN** the user sends twice « A », a blank line and « B », with « A » alone in `user_note_bases`
- **THEN** the note holds « B » once

#### Scenario: Clearing a note keeps what was shared meanwhile
- **GIVEN** a link with the note « pour le projet X », then shared again with « cherche le prix »
- **WHEN** the user sends `{"user_note": null, "user_note_bases": ["pour le projet X"]}`
- **THEN** the note is the dated entry « cherche le prix »

#### Scenario: Clearing a note erases nothing the user did not see
- **GIVEN** a link whose note « pour le projet X » was cleared, the answer lost, then shared again with « cherche le prix »
- **WHEN** the app sends the clearing again, `{"user_note": null, "user_note_bases": ["pour le projet X"]}`
- **THEN** the note is « cherche le prix »

#### Scenario: A note changed elsewhere is replaced
- **GIVEN** a link whose note was changed from « A » to « C » on another iPhone
- **WHEN** the user sends `{"user_note": "B", "user_note_bases": ["A"]}`
- **THEN** the note is « B »

#### Scenario: A note changed again after an answer that was lost
- **GIVEN** a link without note, and the change to « B » from none, in turn arrived and not
- **WHEN** the user sends `{"user_note": "C", "user_note_bases": [null, "B"]}`, twice
- **THEN** the note is « C »

#### Scenario: A note cleared after an answer that was lost stays cleared
- **GIVEN** a link without note, and the change to « B » from none, arrived
- **WHEN** the user sends `{"user_note": null, "user_note_bases": [null, "B"]}`, twice
- **THEN** the link has no note

#### Scenario: A note shared meanwhile is kept whichever change arrived
- **GIVEN** a link with the note « A », the change to « B », in turn arrived and not, then the link shared again with « cherche le prix »
- **WHEN** the user sends `{"user_note": "C", "user_note_bases": ["A", "B"]}`, twice
- **THEN** the note is « C », a blank line, then the dated entry « cherche le prix », once

#### Scenario: Bases out of their form are refused
- **WHEN** the user sends, for one of their links, `{"user_note_bases": ["A"]}`, then a `user_note` with `user_note_bases` null, empty, or of 21 entries
- **THEN** each answer is `400` and nothing changes
