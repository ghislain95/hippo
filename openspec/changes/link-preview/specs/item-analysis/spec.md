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

## MODIFIED Requirements

### Requirement: The outcome of a direct call follows the batch outcomes
The response to the first call of an immediate analysis SHALL be validated and applied as a result line of a batch, whatever the starting status, and the answer SHALL be `200` with the item: valid, `analyzed`, or `extracted` when a shared preview came after its request (`share-preview`); invalid (asked again at once, next requirements), or refused by the service with `400` `invalid_request_error` not about billing, credit or a spend limit, one attempt, back to `extracted` with any fiche kept, `failed` at the third; cut, as RG-36. A `failed` item SHALL count its attempts from zero (RG-35, RG-36, RG-154).

#### Scenario: An invalid response counts an attempt
- **GIVEN** an `extracted` public item with `attempts` 0, a first response holding only text, and no usable answer to the retry
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `extracted`, `attempts` 1, `last_error` `invalid_response` and no fiche

#### Scenario: A rejected response creates no proposal
- **GIVEN** an `extracted` public item and a response proposing the category « Kubernetes » and the new tag `alpha`, whose fiche breaks the schema, and no usable answer to the retry
- **WHEN** the user analyses it now
- **THEN** the item counts one attempt, and no category « Kubernetes » nor tag `alpha` exists

#### Scenario: An invalid reanalysis keeps the fiche and goes back to the queue
- **GIVEN** an `analyzed` public item whose fiche summary is « Ancien résumé », an invalid response, and no usable answer to the retry
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `extracted`, `attempts` 1, `last_error` `invalid_response` and the fiche « Ancien résumé », and the next nightly batch carries it

#### Scenario: The third invalid response fails the item
- **GIVEN** an `extracted` public item with `attempts` 2, and an invalid response
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `failed`, `attempts` 3 and `last_error` `invalid_response`

#### Scenario: A failed item counts its attempts from zero
- **GIVEN** a public item `failed` with `attempts` 3, an invalid response, and no usable answer to the retry
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `extracted`, `attempts` 1 and `last_error` `invalid_response`

#### Scenario: A request the service refuses as invalid counts an attempt
- **GIVEN** an `extracted` public item with `attempts` 0, and an AI service answering `400` with the error type `invalid_request_error`
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `extracted`, `attempts` 1 and `last_error` `request_errored`, and no immediate analysis cost is recorded

#### Scenario: A first cut response is retried with a doubled cap
- **GIVEN** an `extracted` public item with `attempts` 1, and a response stopped at `max_tokens`
- **WHEN** the user analyses it now, then the nightly pass runs
- **THEN** the answer is `200` with the item `extracted`, `attempts` 1 and no fiche, and the nightly request carries an output cap of 18000

#### Scenario: A cut reanalysis keeps the fiche
- **GIVEN** an `analyzed` public item whose fiche summary is « Ancien résumé », and a response stopped at `max_tokens`
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `extracted` and the fiche « Ancien résumé », and its next request carries an output cap of 18000

#### Scenario: A second cut response fails the item
- **GIVEN** an `extracted` public item already retried once after a cut response, and a response stopped at `max_tokens` again
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `failed`, `last_error` `too_long`, its `attempts` unchanged and its extracted content kept

### Requirement: A valid response is written to the item
A response that passes the validation SHALL set the item `analyzed` with its type, main category, other categories, subjects, question, tags, title, fiche, language, freshness, content flag and issue, the model, prompt version and envelope version of its batch, the version of its fiche schema, its search text, `analyzed_at`, a later `updated_at` and a greater `change_seq`, and SHALL reset `attempts`, `last_error` and the cut-retry flag. That of an immediate analysis whose request was made before the shared preview of its item came SHALL set the same, and leave the item `extracted` (`share-preview`). When the item already had a fiche, its reading position SHALL be set to 0, its read status unchanged (RG-34, RG-37, RG-50, RG-62, RG-64, RG-154, ADR-0007, ADR-0035).

#### Scenario: A valid response analyses the item
- **GIVEN** a `submitted` public item and a valid response choosing the type `tip`, an existing category, two tags, a title, a `tip` fiche, language `en`, freshness `timeless`, `content_ok` true
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with these values, `schema_version` 2, `analyzed_at` set, a later `updated_at` and a greater `change_seq`

#### Scenario: The versions come from the batch
- **GIVEN** a batch recorded with model `claude-haiku-4-5`, prompt version 3 and the envelope version of the backend, and a backend now configured with another model
- **WHEN** a valid response of that batch is applied
- **THEN** the item records model `claude-haiku-4-5`, prompt version 3 and that envelope version

#### Scenario: A poor content is recorded as partial
- **GIVEN** a valid response with `content_ok` false and `content_issue` « paywall »
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with `content_ok` false and `content_issue` « paywall »

#### Scenario: Failure counters are reset by a success
- **GIVEN** a `submitted` item with `attempts` 2, `last_error` `invalid_response` and its cut response already retried once
- **WHEN** a valid response of its batch is applied
- **THEN** the item is `analyzed` with `attempts` 0, `last_error` null, and its next request would carry the 12000 output cap

#### Scenario: The search text is the flattened fiche
- **GIVEN** a valid response whose `generic` fiche has the summary « Résumé A », a section « Titre B » with body « Corps C » and a code block `ls -la` in language `bash`, and the key point « Point D »
- **WHEN** the batch is applied
- **THEN** the item's search text holds « Résumé A », « Titre B », « Corps C », `ls -la` and « Point D » in that order, one per line, and neither `generic` nor `bash`

#### Scenario: A field corrected by hand is kept and proposes nothing
- **GIVEN** a `submitted` item whose category was corrected by hand, and a valid response proposing a new category « Kubernetes »
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` and keeps its category, no category « Kubernetes » is created, and its type, tags, title and fiche are written

#### Scenario: Tags corrected by hand are kept
- **GIVEN** a `submitted` item whose tags were corrected by hand to `perso`, and a valid response with the new tags `alpha` and `beta`
- **WHEN** the batch is applied
- **THEN** the item keeps the single tag `perso` and no tag `alpha` nor `beta` is created

#### Scenario: A reanalysis resets the reading position
- **GIVEN** a `submitted` item that already has a fiche, read status `in_progress` and reading position 0.6, and a valid response of its batch
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with the new fiche, reading position 0 and read status `in_progress`

#### Scenario: A first analysis leaves the reading position alone
- **GIVEN** a `submitted` item without a fiche, with reading position 0.3, and a valid response of its batch
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with reading position 0.3
