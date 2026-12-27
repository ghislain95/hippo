# share-preview Specification

## Purpose

The shared preview of a post of Reddit: the picture that the iPhone makes of it when it is shared, sent after the capture, kept as the image of its item, one per item and the first one only. Which items take one, what it does to an item already analysed or being analysed, what refuses it (another link, a private item, a batch in progress), and what is left when it never comes. How the AI reads it is in `item-analysis`, how the fiche shows it in `item-fiche`, how the iPhone makes and sends it in `share-extension` (RG-154, ADR-0058).

## Requirements

### Requirement: A shared preview is added to the item of its post
`PUT /api/items/{item_id}/share-preview`, whose body is a picture, SHALL add it to the user's item as its image and answer `204`, when the address of the item names a post of Reddit, the item is public, holds no image, and is `queued`, `extracted` or `failed`. It SHALL change nothing else of the item, its status included. An item SHALL hold one preview at most: when it already holds one, the answer SHALL be `204` and nothing SHALL be written. The capture SHALL neither wait for a preview nor fail by it (RG-154, RG-01, ADR-0058).

#### Scenario: A waiting post gets its preview
- **GIVEN** posts of Reddit captured by a long and by a short address, one `queued`, one `extracted`, one `failed`
- **WHEN** the preview of each is sent
- **THEN** each answer is `204`, each item has one image of the type and the size of the picture, byte for byte, the same title, status and attempts, a later `updated_at` and a greater `change_seq`, and the next sync brings it

#### Scenario: The first preview stays
- **GIVEN** a post of Reddit that holds a preview
- **WHEN** another picture is sent, then the first again
- **THEN** both answers are `204`, the item still holds the first picture only, its `change_seq` is unchanged, and no file was added on the disk

#### Scenario: Two previews at once leave one
- **GIVEN** a post of Reddit without image
- **WHEN** two pictures are sent at the same time
- **THEN** both answers are `204`, the item holds one of them, and one file is on the disk

### Requirement: A preview for a post already analysed queues it once
A preview sent for an `analyzed` item without image SHALL be added to it and SHALL put it back in the nightly queue, `extracted` without batch, with `attempts` 0 and no `last_error`, keeping its fiche until the new one. Since an item holds one preview at most, this SHALL happen once per item. Nothing SHALL be sent to the AI service by the request itself (RG-154, RG-04, RG-35, RG-61, RG-62, RG-81).

#### Scenario: A post shared again is analysed with its preview
- **GIVEN** an `analyzed` post of Reddit without image, with a category corrected by hand, an annotation and a capture note
- **WHEN** it is shared again, its preview is sent, then the nightly pass runs and its response is applied
- **THEN** the item was `extracted` with its former fiche before the pass, its request held the picture, and the item is `analyzed` with the new fiche, the same category, annotation, note and read status

#### Scenario: A second share changes nothing more
- **GIVEN** a post of Reddit analysed with its preview
- **WHEN** it is shared again and its preview is sent
- **THEN** the answer is `204`, the item is still `analyzed`, and the next nightly batch does not hold it

#### Scenario: The budget reached makes it wait
- **GIVEN** an `analyzed` post of Reddit without image, and a month whose budget is reached
- **WHEN** its preview is sent, then the nightly pass runs
- **THEN** the item holds its preview and its former fiche, is `extracted`, and the AI service received nothing

### Requirement: A preview the AI did not read waits for the next night
A request to the AI made before the preview of its item came SHALL never settle that item as analysed with its preview. An item that got its preview after the night made its request SHALL be left out of the batch, `extracted`, its attempts unchanged. The valid answer of an immediate analysis whose request did not hold the preview SHALL be written, and SHALL leave the item `extracted`, for the next night, once; a private item is `analyzed` as ever (RG-154, RG-12).

#### Scenario: A preview that comes while the night makes its batch
- **GIVEN** an `extracted` post of Reddit without image and another link, both selected by the pass
- **WHEN** the preview of the post is kept before the batch is submitted
- **THEN** the batch holds the other link only, the post is `extracted` with the same attempts, and the request of the next pass holds its picture

#### Scenario: A preview that comes during an immediate analysis
- **GIVEN** an `extracted` post of Reddit without image, being analysed at once
- **WHEN** its preview is kept before the answer comes
- **THEN** the item has the fiche of that answer and is `extracted`, the request of the next pass holds its picture, and the item is then `analyzed`

### Requirement: A preview is refused where it has no place
The answer SHALL be `404` for an unknown, deleted or another user's item, and `409` for a private item (`private-item`), an item kept as a link alone (`link-only-item`), one in the batch of the night (`already-submitted`), and any item that is not a post of Reddit (`no-share-preview`). A picture that is not a JPEG, PNG, HEIC or WebP image, recognised by its content, SHALL answer `400` (`unsupported-image`), and one over 20 MB `413` (`image-too-large`). A refusal SHALL change nothing and leave no file (RG-02, RG-12, RG-90, RG-125, RG-154).

#### Scenario: A private post keeps no preview
- **GIVEN** private posts of Reddit `queued`, `extracted` and `analyzed`
- **WHEN** a preview is sent for each
- **THEN** each answer is `409` with the problem type `urn:hippo:problem:private-item`, the items are unchanged, and no file was added on the disk

#### Scenario: Only a post of Reddit takes a preview
- **GIVEN** a link of another site, the page of a community of Reddit, a note and a captured image
- **WHEN** a preview is sent for each
- **THEN** each answer is `409` with the problem type `urn:hippo:problem:no-share-preview`, and the items are unchanged

#### Scenario: A post already sent to the AI refuses its preview
- **GIVEN** a post of Reddit `submitted`
- **WHEN** its preview is sent
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:already-submitted`, and the item is unchanged

#### Scenario: Another user's post is not found
- **GIVEN** a post of Reddit of another user, a deleted one and an unknown id
- **WHEN** a preview is sent for each
- **THEN** each answer is `404`, and no file was added on the disk

#### Scenario: What is not a picture is refused
- **GIVEN** a post of Reddit without image
- **WHEN** a text named as a PNG, an empty body, then a PNG over 20 MB are sent
- **THEN** the answers are `400` `unsupported-image` twice and `413` `image-too-large`, the item is unchanged, and no file was added on the disk

### Requirement: A preview lives as the images of its item
A preview SHALL be served to its owner only, backed up, exported unchanged with its item, and removed with it for good. No log line SHALL hold a byte of it, the address nor the title of its item (RG-79, RG-90, RG-91, RG-97).

#### Scenario: The export holds the preview
- **GIVEN** a post of Reddit that holds a preview
- **WHEN** the user exports
- **THEN** the archive holds the picture byte for byte, and the file of the item embeds it

#### Scenario: A preview leaves with its item
- **GIVEN** a post of Reddit that holds a preview and its cover
- **WHEN** it is deleted
- **THEN** both files are gone, and asking the image answers `404`

#### Scenario: The logs say nothing of a preview
- **GIVEN** a post of Reddit whose short title is distinctive
- **WHEN** its preview is kept, and another refused
- **THEN** no log line holds the title, the address nor the path of a file
