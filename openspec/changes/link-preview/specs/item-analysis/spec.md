# item-analysis

## ADDED Requirements

### Requirement: The AI receives the shared preview of a public link
The request of a public link that holds a shared preview SHALL carry, after its `<element>` block, the copy of the picture made as for a captured image: upright, 1568 pixels at most on its longer side, a JPEG without metadata. The `<element>` block SHALL be the one of the same link without preview. A picture that cannot be copied SHALL leave the request without it, and the other items unaffected. This SHALL hold for the nightly batch, an immediate analysis and an answer asked again (RG-154, RG-38, RG-35, ADR-0058).

#### Scenario: The night sends the preview with its post
- **GIVEN** an `extracted` public post of Reddit with a preview of 1024 × 1024 and a capture note, and another link without preview
- **WHEN** the pass runs
- **THEN** the request of the first holds its address, its site, its note and one JPEG of 1024 × 1024 without metadata, never the title made from its address as an original title, and the second holds no image

#### Scenario: An immediate analysis sends the preview
- **GIVEN** an `extracted` public post of Reddit that holds a preview
- **WHEN** it is analysed at once, and the first answer is rejected
- **THEN** both calls hold one JPEG of the preview

#### Scenario: A preview that cannot be copied is left out
- **GIVEN** an `extracted` public post of Reddit whose preview is a PNG cut after its header, and another item
- **WHEN** the pass runs
- **THEN** the batch holds both requests, the first without image, and a log line gives its item id and the reason `undecodable`

### Requirement: The shared preview of a private item never reaches an AI
No request to an AI service SHALL hold the picture of a private item, its id nor any of its bytes, whatever the moment the item was made private before the send: by the nightly batch, by an immediate analysis, or when an answer is asked again (RG-12, RG-154).

#### Scenario: A preview made private is never sent
- **GIVEN** a post of Reddit that holds a preview, checked Privé while it waits, and a public one
- **WHEN** the pass runs, then the first is asked to be analysed at once
- **THEN** the batch holds only the second, the immediate analysis answers `409` `private-item`, and no byte of the picture of the first left

#### Scenario: A preview made private before the send leaves the batch
- **GIVEN** two posts of Reddit with a preview, selected and submitted by the pass, one of which is checked Privé before the batch is sent
- **WHEN** the pass sends its batch
- **THEN** the batch holds only the picture of the other

#### Scenario: A preview made private during its analysis is not sent again
- **GIVEN** a post of Reddit with a preview, checked Privé during its immediate analysis, whose answer is rejected
- **WHEN** the answer would be asked again
- **THEN** no second call leaves
