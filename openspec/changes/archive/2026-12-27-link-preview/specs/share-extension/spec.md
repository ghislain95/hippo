# share-extension

## ADDED Requirements

### Requirement: The preview of a post of Reddit is asked once, beside the capture
For a shared link that names a post of Reddit, by the rules of the backend, the extension SHALL ask the iPhone for its preview once, when the sheet opens, by the address without what the share adds to it. It SHALL ask nothing for any other link. The capture SHALL be sent when the user saves, whatever the state of the preview, with the same body as today, and the sheet SHALL confirm and close as today (RG-01, RG-154, ADR-0058).

#### Scenario: Only a post of Reddit is asked
- **GIVEN** the addresses the backend is tested with
- **WHEN** the extension judges each
- **THEN** it asks for those, and those only, that the backend takes for a post, without `share_id` nor any other parameter

#### Scenario: The capture does not wait
- **GIVEN** a post of Reddit whose preview is not there yet
- **WHEN** the user saves
- **THEN** the request is the same, byte for byte, as without preview

### Requirement: The preview follows its item once it is saved
When the server answers a link with an item that is not private, new or already there, the extension SHALL send the picture, when it has one, to `PUT /api/items/{item_id}/share-preview` with the build's token, once, without trying again. It SHALL send nothing when the capture was refused, unreachable or cancelled, nor when the Privé switch was on or the item answered is private. The title the iPhone gives SHALL never be sent. A preview that does not come, or is refused, SHALL say nothing (RG-01, RG-12, RG-154).

#### Scenario: The picture goes to the item answered
- **GIVEN** a post of Reddit answered `201`, and one answered `200` since it was already there
- **WHEN** the picture is there
- **THEN** one request for each carries its bytes to the id answered, with the type of the picture and the token

#### Scenario: A private post sends no picture
- **GIVEN** a post of Reddit saved with the Privé switch on, and one answered as a private item already there
- **WHEN** the picture is there
- **THEN** no request leaves for either

#### Scenario: A capture that failed sends no picture
- **GIVEN** a capture unreachable, one refused, and one cancelled
- **WHEN** the picture is there
- **THEN** no request leaves

### Requirement: The preview goes on after the sheet closes
The preview and its request SHALL go on after the sheet has closed by itself, on the time the system grants the extension, and SHALL stop when it takes that time back. « Annuler » SHALL stop them at once. Everything SHALL end within 30 seconds, and leave no file (RG-01, ADR-0058).

#### Scenario: A quick save keeps the preview going
- **GIVEN** a post of Reddit saved before its preview came
- **WHEN** the sheet closes by itself, then the preview comes
- **THEN** its request leaves

#### Scenario: Cancel stops the preview
- **GIVEN** a preview being asked
- **WHEN** the user taps « Annuler »
- **THEN** it is stopped, and nothing is sent
