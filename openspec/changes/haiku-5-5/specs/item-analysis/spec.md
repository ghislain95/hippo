## MODIFIED Requirements

### Requirement: Each request follows the prompt contract
Each request SHALL carry the item id as `custom_id`, the configured model, the forced `classify_item` tool with the bundled schema as its input schema (without its `$schema` keyword nor its `x-*` extension keywords), then a system made of the fixed part of the prompt and the référentiel, with a cache point after the référentiel, then one user message for the item. The output cap SHALL be 6000 tokens, or 12000 for an item whose cut response was already retried once. The référentiel SHALL be identical in every request of a batch (RG-34, RG-36, RG-52, ADR-0005, ADR-0006).

#### Scenario: A request carries the tool, the system and the item
- **GIVEN** one `extracted` public link item of the user
- **WHEN** the pass runs
- **THEN** its request has `custom_id` equal to the item id, the model `claude-haiku-5-5`, the single tool `classify_item` with the bundled schema, without its `$schema` and `x-*` keywords, as input schema and forced by `tool_choice`, a system of two text blocks (the fixed part of the prompt, then the référentiel with a cache point), one user message, and an output cap of 6000

#### Scenario: A retried cut response gets the doubled cap
- **GIVEN** an `extracted` public item marked as already retried after a cut response
- **WHEN** the pass runs
- **THEN** its request has an output cap of 12000

#### Scenario: The référentiel is the same in every request
- **GIVEN** three `extracted` public items of the user of different forms
- **WHEN** the pass runs
- **THEN** the three requests carry byte-identical tools and system blocks

### Requirement: A valid response is written to the item
A response that passes the validation SHALL set the item `analyzed` with its type, category, tags, title, fiche, language, freshness, content flag and issue, the model, prompt version and envelope version of its batch, the version of its fiche schema, its search text, `analyzed_at`, a later `updated_at` and a greater `change_seq`, and SHALL reset `attempts`, `last_error` and the cut-retry flag. When the item already had a fiche, its reading position SHALL be set to 0, its read status unchanged (RG-34, RG-37, RG-62, RG-64, ADR-0007, ADR-0035).

#### Scenario: A valid response analyses the item
- **GIVEN** a `submitted` public item and a valid response choosing the type `tip`, an existing category, two tags, a title, a `tip` fiche, language `en`, freshness `timeless`, `content_ok` true
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with these values, `schema_version` 1, `analyzed_at` set, a later `updated_at` and a greater `change_seq`

#### Scenario: The versions come from the batch
- **GIVEN** a batch recorded with model `claude-haiku-4-5`, prompt version 3 and envelope version 1, and a backend now configured with another model
- **WHEN** a valid response of that batch is applied
- **THEN** the item records model `claude-haiku-4-5`, prompt version 3 and envelope version 1

#### Scenario: A poor content is recorded as partial
- **GIVEN** a valid response with `content_ok` false and `content_issue` « paywall »
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with `content_ok` false and `content_issue` « paywall »

#### Scenario: Failure counters are reset by a success
- **GIVEN** a `submitted` item with `attempts` 2, `last_error` `invalid_response` and its cut response already retried once
- **WHEN** a valid response of its batch is applied
- **THEN** the item is `analyzed` with `attempts` 0, `last_error` null, and its next request would carry the 6000 output cap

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

### Requirement: A cut response is retried once with a doubled cap
A response stopped by its output cap (`max_tokens`) SHALL write nothing and count no attempt: the first time, the item SHALL go back to `extracted` marked as retried, so that its next request carries the 12000 cap; when it was already retried, the item SHALL be `failed` with `last_error` `too_long`, its extracted content kept (RG-36).

#### Scenario: A first cut response is retried with a doubled cap
- **GIVEN** a `submitted` item with `attempts` 1 whose response stopped at `max_tokens`
- **WHEN** the batch is applied and the next nightly pass sends it
- **THEN** the item was back to `extracted` with `attempts` 1 and no fiche, and its next request carries an output cap of 12000

#### Scenario: A second cut response fails the item
- **GIVEN** a `submitted` item already retried once after a cut response, whose response stopped at `max_tokens` again
- **WHEN** the batch is applied
- **THEN** the item is `failed` with `last_error` `too_long`, its `attempts` unchanged, and its extracted content kept

### Requirement: An item can be analysed now
`POST /api/items/{item_id}/analyze` SHALL analyse the authenticated user's public item whose status is `extracted`, `analyzed` or `failed` by one direct call to the AI service, at the standard price, carrying the request the nightly batch would carry for it, built from the stored content, and SHALL answer `200` with the item as the call left it (RG-33, RG-63, RG-64, ADR-0005).

#### Scenario: An extracted item is analysed now
- **GIVEN** an `extracted` public link of the user and an AI service answering a valid response choosing the type `tip`
- **WHEN** the user sends `POST /api/items/{item_id}/analyze` for this item
- **THEN** the answer is `200` with the item `analyzed`, its fiche, `analyzed_at` set, the configured model, prompt version and envelope version, and the AI service received exactly one call

#### Scenario: The call carries the request of the nightly batch
- **GIVEN** an `extracted` public link of the user with extracted content and a capture note
- **WHEN** the user analyses it now
- **THEN** the call carries no `custom_id`, and its body is byte-identical to the `params` of the request the nightly pass builds for this item: model, output cap 6000, forced `classify_item` tool, system blocks with a cache point after the référentiel, one user message

#### Scenario: A retried cut item is called with the doubled cap
- **GIVEN** an `extracted` public item marked as already retried after a cut response
- **WHEN** the user analyses it now
- **THEN** the call carries an output cap of 12000

#### Scenario: An image is sent as its reduced copy
- **GIVEN** an `extracted` public image stored as a 4000 × 3000 JPEG
- **WHEN** the user analyses it now
- **THEN** the call carries a JPEG of 1568 × 1176 pixels and the stored file is unchanged

#### Scenario: A failed item is analysed now
- **GIVEN** a public item of the user `failed` with `attempts` 3 and `last_error` `invalid_response`, and a valid response
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `analyzed`, `attempts` 0 and `last_error` null

#### Scenario: An analysed item is reanalysed now
- **GIVEN** an `analyzed` public item of the user whose fiche summary is « Ancien résumé », and a valid response whose summary is « Nouveau résumé »
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `analyzed`, the fiche « Nouveau résumé », a later `analyzed_at` and a greater `change_seq`

#### Scenario: A reanalysis starts from the stored content
- **GIVEN** an `analyzed` public link whose page now answers another text than the one extracted
- **WHEN** the user analyses it now
- **THEN** the call carries the stored extracted content, and the backend sends no request to the link's URL

### Requirement: The outcome of a direct call follows the batch outcomes
A direct call's response SHALL be validated and applied as a result line of a batch, whatever the starting status, and the answer SHALL be `200` with the item: valid, `analyzed`; invalid, or refused by the service with `400` `invalid_request_error` not about billing, credit or a spend limit, one attempt, back to `extracted` with any fiche kept, `failed` at the third; cut, as RG-36. A `failed` item SHALL count its attempts from zero (RG-35, RG-36).

#### Scenario: An invalid response counts an attempt
- **GIVEN** an `extracted` public item with `attempts` 0, and a response holding only text
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `extracted`, `attempts` 1, `last_error` `invalid_response` and no fiche

#### Scenario: A rejected response creates no proposal
- **GIVEN** an `extracted` public item and a response proposing the category « Kubernetes » and the new tag `alpha`, whose fiche breaks the schema
- **WHEN** the user analyses it now
- **THEN** the item counts one attempt, and no category « Kubernetes » nor tag `alpha` exists

#### Scenario: An invalid reanalysis keeps the fiche and goes back to the queue
- **GIVEN** an `analyzed` public item whose fiche summary is « Ancien résumé », and an invalid response
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `extracted`, `attempts` 1, `last_error` `invalid_response` and the fiche « Ancien résumé », and the next nightly batch carries it

#### Scenario: The third invalid response fails the item
- **GIVEN** an `extracted` public item with `attempts` 2, and an invalid response
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `failed`, `attempts` 3 and `last_error` `invalid_response`

#### Scenario: A failed item counts its attempts from zero
- **GIVEN** a public item `failed` with `attempts` 3, and an invalid response
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `extracted`, `attempts` 1 and `last_error` `invalid_response`

#### Scenario: A request the service refuses as invalid counts an attempt
- **GIVEN** an `extracted` public item with `attempts` 0, and an AI service answering `400` with the error type `invalid_request_error`
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `extracted`, `attempts` 1 and `last_error` `request_errored`, and no immediate analysis cost is recorded

#### Scenario: A first cut response is retried with a doubled cap
- **GIVEN** an `extracted` public item with `attempts` 1, and a response stopped at `max_tokens`
- **WHEN** the user analyses it now, then the nightly pass runs
- **THEN** the answer is `200` with the item `extracted`, `attempts` 1 and no fiche, and the nightly request carries an output cap of 12000

#### Scenario: A cut reanalysis keeps the fiche
- **GIVEN** an `analyzed` public item whose fiche summary is « Ancien résumé », and a response stopped at `max_tokens`
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `extracted` and the fiche « Ancien résumé », and its next request carries an output cap of 12000

#### Scenario: A second cut response fails the item
- **GIVEN** an `extracted` public item already retried once after a cut response, and a response stopped at `max_tokens` again
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `failed`, `last_error` `too_long`, its `attempts` unchanged and its extracted content kept

### Requirement: « Relancer » puts an item back in the nightly queue
`POST /api/items/{item_id}/retry` SHALL put the user's public `failed` or `analyzed` item back in the nightly queue, `extracted` without batch, and answer `200` with the item; a `failed` item SHALL get `attempts` 0 and no `last_error`, its cut-retry mark kept; an `analyzed` item SHALL keep its fiche until its reanalysis. Nothing SHALL be sent to the AI service (RG-14, RG-35, RG-36).

#### Scenario: A failed item is queued again
- **GIVEN** a public item of the user `failed` with `attempts` 3 and `last_error` `invalid_response`
- **WHEN** the user sends `POST /api/items/{item_id}/retry` for this item, then the nightly pass runs
- **THEN** the answer is `200` with the item `extracted`, `attempts` 0, `last_error` null, a later `updated_at` and a greater `change_seq`, and the nightly batch carries it

#### Scenario: A too long item gets one more try at the doubled cap
- **GIVEN** a public item of the user `failed` with `last_error` `too_long` after a second cut response
- **WHEN** the user queues it again, then the nightly pass runs
- **THEN** the item is `extracted` with `last_error` null, and its nightly request carries an output cap of 12000

#### Scenario: An analysed item is queued for a reanalysis
- **GIVEN** an `analyzed` public item of the user whose fiche summary is « Ancien résumé »
- **WHEN** the user queues it again
- **THEN** the answer is `200` with the item `extracted`, the fiche « Ancien résumé » and the same `analyzed_at`, and the next nightly batch carries it

#### Scenario: Queuing again sends nothing
- **GIVEN** a `failed` public item and an `analyzed` public item of the user
- **WHEN** the user queues each of them again
- **THEN** the AI service receives no call

#### Scenario: A private item is not queued again
- **GIVEN** private items of the user `failed` and `analyzed`
- **WHEN** the user queues each of them again
- **THEN** both answers are `409` with the problem type `urn:hippo:problem:private-item`, and the items are unchanged

#### Scenario: Items that are not failed nor analysed are not queued again
- **GIVEN** public items of the user `queued`, `extracted` and `submitted`
- **WHEN** the user queues each of them again
- **THEN** every answer is `409` with the problem type `urn:hippo:problem:not-retryable`, and the items are unchanged

#### Scenario: Another user's item is not queued again
- **GIVEN** a `failed` public item of another user
- **WHEN** the user queues it again
- **THEN** the answer is `404` and the other user's item is still `failed`

#### Scenario: An unknown item is not queued again
- **WHEN** the user queues again an id that matches no item
- **THEN** the answer is `404`

## REMOVED Requirements

### Requirement: The token prices are configured
**Reason**: replaced by « The analysis model and its prices are configured », with the prices of Claude Haiku 5.5 as defaults (ADR-0042).
**Migration**: an environment that sets the model sets both prices with it.

## ADDED Requirements

### Requirement: The analysis model and its prices are configured
`ANALYSIS_INPUT_PRICE_USD_PER_MTOK` and `ANALYSIS_OUTPUT_PRICE_USD_PER_MTOK` SHALL give the standard prices of `ANALYSIS_MODEL`, 0.10 and 0.50, those of the default model Claude Haiku 5.5, when absent with that model; another model without both prices, or a value that is not a positive decimal number SHALL stop the start-up with an error naming the variable. The start-up SHALL log the model and both prices (RG-80, ADR-0021).

#### Scenario: The prices default to the Haiku 5.5 prices
- **GIVEN** neither price variable set
- **WHEN** the backend starts
- **THEN** a start-up log line gives the model `claude-haiku-5-5`, the input price 0.1 and the output price 0.5

#### Scenario: Another model without its prices stops the start-up
- **GIVEN** `ANALYSIS_MODEL` set to `claude-haiku-4-5` and one or both price variables absent or empty
- **WHEN** the backend starts
- **THEN** it refuses to start with an error naming the model and each missing price variable

#### Scenario: An invalid price stops the start-up
- **GIVEN** `ANALYSIS_INPUT_PRICE_USD_PER_MTOK` set to `0`, `-1` or `abc`
- **WHEN** the backend starts
- **THEN** it refuses to start with an error naming `ANALYSIS_INPUT_PRICE_USD_PER_MTOK`
