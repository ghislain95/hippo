## MODIFIED Requirements

### Requirement: Each request follows the prompt contract
Each request SHALL carry the item id as `custom_id`, the configured model, the `classify_item` tool with the wire schema as its input schema, offered and not forced, then a system made of the fixed part of the prompt and the référentiel, with a cache point after the référentiel, adaptive thinking whose text is not asked for, at the effort `medium`, then one user message for the item. The output cap SHALL be 12000 tokens, 6000 of them for the thinking, or 18000 for an item whose cut response was already retried once. A model that refuses adaptive thinking SHALL get the forced tool, no thinking, and the caps 6000 and 12000. The référentiel SHALL be identical in every request of a batch. The wire schema SHALL be derived from the bundled schema: the same members, required alike, written in the order of their `required` list; a string or null as a string, empty when unknown; the lengths, counts and bounds said in the descriptions (RG-34, RG-36, RG-52, ADR-0005, ADR-0006, ADR-0043).

#### Scenario: A request carries the tool, the system and the item
- **GIVEN** one `extracted` public link item of the user
- **WHEN** the pass runs
- **THEN** its request has `custom_id` equal to the item id, the model `claude-haiku-5-5`, the single tool `classify_item` with the wire schema as input schema, `tool_choice` `auto`, adaptive thinking with its text omitted, the effort `medium`, a system of two text blocks (the fixed part of the prompt, then the référentiel with a cache point), one user message, and an output cap of 12000

#### Scenario: A model that cannot think gets the forced tool
- **GIVEN** `ANALYSIS_MODEL` set to `claude-haiku-4-5`, and one `extracted` public link item
- **WHEN** the pass runs
- **THEN** its request has the same tool and system, forced by `tool_choice`, no thinking nor effort, and an output cap of 6000

#### Scenario: A retried cut response gets the doubled cap
- **GIVEN** an `extracted` public item marked as already retried after a cut response
- **WHEN** the pass runs
- **THEN** its request has an output cap of 18000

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

### Requirement: A cut response is retried once with a doubled cap
A response stopped by its output cap (`max_tokens`) SHALL write nothing and count no attempt: the first time, the item SHALL go back to `extracted` marked as retried, so that its next request carries the 18000 cap; when it was already retried, the item SHALL be `failed` with `last_error` `too_long`, its extracted content kept (RG-36).

#### Scenario: A first cut response is retried with a doubled cap
- **GIVEN** a `submitted` item with `attempts` 1 whose response stopped at `max_tokens`
- **WHEN** the batch is applied and the next nightly pass sends it
- **THEN** the item was back to `extracted` with `attempts` 1 and no fiche, and its next request carries an output cap of 18000

#### Scenario: A second cut response fails the item
- **GIVEN** a `submitted` item already retried once after a cut response, whose response stopped at `max_tokens` again
- **WHEN** the batch is applied
- **THEN** the item is `failed` with `last_error` `too_long`, its `attempts` unchanged, and its extracted content kept

### Requirement: An item can be analysed now
`POST /api/items/{item_id}/analyze` SHALL analyse the authenticated user's public item whose status is `extracted`, `analyzed` or `failed` by one direct call to the AI service, at the standard price, carrying the request the nightly batch would carry for it, built from the stored content, then at most one second pass when the fiche lacks a fact of its source, and SHALL answer `200` with the item as the last call left it (RG-33, RG-39, RG-63, RG-64, ADR-0005).

#### Scenario: An extracted item is analysed now
- **GIVEN** an `extracted` public link of the user and an AI service answering a valid response choosing the type `tip`, whose fiche holds every fact of the content
- **WHEN** the user sends `POST /api/items/{item_id}/analyze` for this item
- **THEN** the answer is `200` with the item `analyzed`, its fiche, `analyzed_at` set, the configured model, prompt version and envelope version, and the AI service received exactly one call

#### Scenario: The call carries the request of the nightly batch
- **GIVEN** an `extracted` public link of the user with extracted content and a capture note
- **WHEN** the user analyses it now
- **THEN** the call carries no `custom_id`, and its body is byte-identical to the `params` of the request the nightly pass builds for this item: model, output cap 12000, `classify_item` tool offered, thinking, system blocks with a cache point after the référentiel, one user message

#### Scenario: A retried cut item is called with the doubled cap
- **GIVEN** an `extracted` public item marked as already retried after a cut response
- **WHEN** the user analyses it now
- **THEN** the call carries an output cap of 18000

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
The response to the first call of an immediate analysis SHALL be validated and applied as a result line of a batch, whatever the starting status, and the answer SHALL be `200` with the item: valid, `analyzed`; invalid (asked again at once, next requirements), or refused by the service with `400` `invalid_request_error` not about billing, credit or a spend limit, one attempt, back to `extracted` with any fiche kept, `failed` at the third; cut, as RG-36. A `failed` item SHALL count its attempts from zero (RG-35, RG-36).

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

### Requirement: « Relancer » puts an item back in the nightly queue
`POST /api/items/{item_id}/retry` SHALL put the user's public `failed` or `analyzed` item back in the nightly queue, `extracted` without batch, and answer `200` with the item; a `failed` item SHALL get `attempts` 0 and no `last_error`, its cut-retry mark kept; an `analyzed` item SHALL keep its fiche until its reanalysis. Nothing SHALL be sent to the AI service (RG-14, RG-35, RG-36).

#### Scenario: A failed item is queued again
- **GIVEN** a public item of the user `failed` with `attempts` 3 and `last_error` `invalid_response`
- **WHEN** the user sends `POST /api/items/{item_id}/retry` for this item, then the nightly pass runs
- **THEN** the answer is `200` with the item `extracted`, `attempts` 0, `last_error` null, a later `updated_at` and a greater `change_seq`, and the nightly batch carries it

#### Scenario: A too long item gets one more try at the doubled cap
- **GIVEN** a public item of the user `failed` with `last_error` `too_long` after a second cut response
- **WHEN** the user queues it again, then the nightly pass runs
- **THEN** the item is `extracted` with `last_error` null, and its nightly request carries an output cap of 18000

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

### Requirement: A response is validated in a fixed order and rejected whole
A `succeeded` request SHALL be validated in this order, the first failure rejecting the whole response: stop reason `tool_use`; exactly one call to `classify_item`; no repeated member; tags normalised, at least 2 distinct; the envelope schema, once the unknown empty members are removed and the empty strings that stand for an unknown value are null; the fiche template consistent with the type, `generic` for a proposed or merged one; the type exists, or was merged into a live one (RG-57, RG-72), and the category is a live one of the user or was merged into one (RG-74). A rejected response SHALL write nothing and count one attempt (RG-35, RG-58, ADR-0006).

#### Scenario: A response without tool call is rejected
- **GIVEN** a `submitted` item with `attempts` 0 whose response holds only text
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with `attempts` 1, `last_error` `invalid_response`, no fiche, and its batch cleared

#### Scenario: Two tool calls are rejected
- **GIVEN** a response holding two `classify_item` calls
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: A call to another tool is rejected
- **GIVEN** a response holding one call to a tool named `other_tool`
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: Another stop reason is rejected
- **GIVEN** two responses holding a valid `classify_item` call, with stop reasons `end_turn` and `refusal`
- **WHEN** the batch is applied
- **THEN** both items are `extracted` with one more attempt and `last_error` `invalid_response`

#### Scenario: An input that breaks the schema is rejected
- **GIVEN** a response whose `classify_item` input has no `title`
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: A template that does not match the type is rejected
- **GIVEN** a response choosing the type `tip` with a `recipe` fiche
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: A generic fiche for a type with its own template is rejected
- **GIVEN** a response choosing the existing type `tip` with a `generic` fiche
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: A proposed type with its own template is rejected
- **GIVEN** a response proposing the new type `event` with a `tip` fiche
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt, and no type `event` exists

#### Scenario: An unknown type is rejected
- **GIVEN** a response choosing the type key `book`, which does not exist
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: A category that is not the user's is rejected
- **GIVEN** three responses choosing a category id of another user, the id of a category the user deleted by hand, and an id that does not exist
- **WHEN** the batch is applied
- **THEN** the three items are `extracted` with one more attempt and nothing written

#### Scenario: A rejected response creates no proposal
- **GIVEN** a response proposing the category « Kubernetes », the type `event` and the new tags `alpha` and `beta`, whose fiche breaks the schema
- **WHEN** the batch is applied
- **THEN** no category, type or tag is created

#### Scenario: The third rejected response fails the item
- **GIVEN** a `submitted` item with `attempts` 2 and an invalid response
- **WHEN** the batch is applied
- **THEN** the item is `failed` with `attempts` 3 and `last_error` `invalid_response`, and its extracted content is kept

#### Scenario: A merged type with its own template is rejected
- **GIVEN** `podcast` merged into `tip`, and a response choosing the type `podcast` with a `tip` fiche
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

### Requirement: One analysis runs at a time
An immediate analysis SHALL run only while no other immediate analysis, nightly pass, reconciliation nor follow-up runs, their second passes included, without waiting: otherwise it SHALL answer `409 analysis-busy` and send nothing. A nightly pass, reconciliation or follow-up that starts during an immediate analysis SHALL wait until its result is written (RG-33, RG-39, ADR-0038).

#### Scenario: Two immediate analyses at once
- **GIVEN** two `extracted` public items of the user, the first one's immediate analysis waiting for the AI service's answer
- **WHEN** the user analyses the second one now
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:analysis-busy`, and the AI service received exactly one call

#### Scenario: The nightly pass holds the analysis
- **GIVEN** the nightly pass sending a batch, and an `extracted` public item of the user
- **WHEN** the user analyses the item now
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:analysis-busy`, and no direct call is made

#### Scenario: The nightly pass waits for an immediate analysis
- **GIVEN** an immediate analysis of an `extracted` public item waiting for the AI service's answer
- **WHEN** the scheduled time of the nightly pass comes, then the AI service answers a valid response
- **THEN** the item is `analyzed` before the pass selects anything, and the nightly batch does not carry it

#### Scenario: The second passes of the night hold the analysis
- **GIVEN** a follow-up whose second pass on an item waits for the AI service's answer, and another `extracted` public item of the user
- **WHEN** the user analyses the other item now
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:analysis-busy`, and no call is made for it

### Requirement: A direct call without a usable answer changes nothing
The first call of an immediate analysis, when it gets no usable answer, SHALL write nothing on the item, count no attempt, record no cost and answer `503 analysis-unavailable`: an error status other than `400` `invalid_request_error`, a `400` `invalid_request_error` whose message is about billing, credit or a spend limit (the message is read for this classification only, never kept), no answer within its time bound, a lost connection, or an answer that cannot be read. The call SHALL be sent once, never retried (RG-35, ADR-0021).

#### Scenario: Errors of the service change nothing
- **GIVEN** an `extracted` public item with `attempts` 1, and an AI service answering in turn `401`, `402` with the error type `billing_error`, `403`, `404`, `413`, `429`, `500` and `529`
- **WHEN** the user analyses the item now once per answer
- **THEN** every answer is `503` with the problem type `urn:hippo:problem:analysis-unavailable`, and the item keeps its status, `attempts`, `updated_at` and `change_seq`, and no immediate analysis cost is recorded

#### Scenario: A refusal about billing, credit or a spend limit changes nothing
- **GIVEN** an `extracted` public item, and an AI service answering in turn `400` with the error type `invalid_request_error` and a message about a credit balance too low, about a spend limit, and about billing
- **WHEN** the user analyses the item now once per answer
- **THEN** every answer is `503` with the problem type `urn:hippo:problem:analysis-unavailable`, the item keeps its status, `attempts`, `updated_at` and `change_seq`, no immediate analysis cost is recorded, and no log line quotes the message

#### Scenario: A server error is not retried
- **GIVEN** an `extracted` public item and an AI service answering `500`
- **WHEN** the user analyses it now
- **THEN** the AI service received exactly one request and the answer is `503`

#### Scenario: A lost connection is not retried
- **GIVEN** an `extracted` public item and an AI service that closes the connection without answering
- **WHEN** the user analyses it now
- **THEN** the AI service received exactly one request, the answer is `503`, and the item is unchanged

#### Scenario: An answer that never comes changes nothing
- **GIVEN** an `extracted` public item and an AI service that does not answer within the call's time bound
- **WHEN** the user analyses it now
- **THEN** the answer is `503`, the item is unchanged, no immediate analysis cost is recorded, and a log line gives the reason `no_answer`

#### Scenario: An unreadable answer changes nothing
- **GIVEN** an `extracted` public item and an AI service answering `200` with a body that is not JSON
- **WHEN** the user analyses it now
- **THEN** the answer is `503` and the item is unchanged

### Requirement: An item changed during the call keeps the result
The result of the first call of an immediate analysis SHALL be written whatever happened to the item during the call, except its deletion: an item checked Privé keeps the result, a field corrected by hand is kept, an item queued again is analysed by the call. An item deleted during the call SHALL get nothing written and answer `404`, the call's cost still recorded (RG-14, RG-61, RG-79).

#### Scenario: An item made private during the call keeps its result
- **GIVEN** an `extracted` public item checked Privé after its call was sent, and a valid response
- **WHEN** the AI service answers
- **THEN** the answer is `200` with the item `analyzed`, its fiche, and still private

#### Scenario: A correction made during the call is kept
- **GIVEN** an `extracted` public item whose category is corrected by hand after its call was sent, and a valid response choosing another category
- **WHEN** the AI service answers
- **THEN** the item is `analyzed` and keeps the corrected category

#### Scenario: An item queued for the night during the call is analysed by the call
- **GIVEN** an `analyzed` public item whose immediate reanalysis is waiting, queued again with « Relancer » during the call, and a valid response
- **WHEN** the AI service answers, then the nightly pass runs
- **THEN** the item is `analyzed` with the new fiche, and the nightly batch does not carry it

#### Scenario: A deleted item's call is dropped and paid
- **GIVEN** an `extracted` public item deleted after its call was sent, and a valid response proposing the category « Kubernetes » and the new tag `alpha`
- **WHEN** the AI service answers
- **THEN** the answer is `404`, no category « Kubernetes » nor tag `alpha` is created, and the call's cost is recorded

### Requirement: The analysis dates of a user strictly increase
A valid response written to an item, by a batch or the first call of an immediate analysis, SHALL set its `analyzed_at` to the server's time, unless that is not later than the `analyzed_at` of every item of the user and than the user's last review: it SHALL then be one millisecond after the latest of them. Other users' dates MUST NOT count. A second pass SHALL leave `analyzed_at` as it is (RG-39, RG-70, RG-71, RG-90).

#### Scenario: An analysis is dated by the server's clock
- **GIVEN** an item of the user analysed at 02:00, and the server's clock at 09:00 the same day
- **WHEN** another item of the user is analysed now
- **THEN** its `analyzed_at` is 09:00

#### Scenario: Two items analysed in the same millisecond get increasing dates
- **GIVEN** a batch of two `submitted` items with valid responses, and a server's clock that does not move
- **WHEN** the batch is applied
- **THEN** both items are `analyzed`, and the `analyzed_at` of the second line's item is one millisecond after the first's

#### Scenario: An item analysed after the clock went back gets a later date
- **GIVEN** an item of the user analysed at 10:00:05, then the server's clock set back to 10:00:02
- **WHEN** another item of the user is analysed now
- **THEN** its `analyzed_at` is 10:00:05.001

#### Scenario: A reanalysis within the same millisecond gets a later date
- **GIVEN** an `analyzed` item of the user, and a server's clock that does not move
- **WHEN** the user analyses it now
- **THEN** its `analyzed_at` is one millisecond after the previous one

#### Scenario: An item is dated after the last review even without a later item
- **GIVEN** a user whose items were all analysed before a last review recorded at 10:00, then the server's clock set back to 09:00
- **WHEN** an item of the user is analysed now
- **THEN** its `analyzed_at` is 10:00:00.001

#### Scenario: Another user's dates do not move an analysis date
- **GIVEN** another user with an item analysed at 18:00 and a last review at 18:00, and the server's clock at 09:00 the same day
- **WHEN** an item of the user is analysed now
- **THEN** its `analyzed_at` is 09:00

## REMOVED Requirements

### Requirement: The token prices are configured
**Reason**: replaced by « The analysis model and its prices are configured », with the prices of Claude Haiku 5.5 as defaults (ADR-0043).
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

### Requirement: An unknown empty member is removed from a response
A member of a response that its schema does not name and whose value is `null`, `""`, `[]` or `{}` SHALL be removed, at any depth, before the schema validation and from the stored fiche. The fiche SHALL be judged by the schema of its own template. An unknown member with any other value, and a repeated member, SHALL still reject the whole response (RG-35, ADR-0006).

#### Scenario: A null unknown member does not reject the response
- **GIVEN** a `submitted` item and a response valid but for a member `"_": null` in a section of its fiche
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with `attempts` 0, and its fiche has no member `_`

#### Scenario: Each empty value is removed at any depth
- **GIVEN** a response valid but for an unknown member `""` at its root, `[]` in its fiche, `{}` in a section and `null` in a code block
- **WHEN** the batch is applied
- **THEN** the item is `analyzed`, and its fiche holds none of these members

#### Scenario: An unknown member with a value rejects the response
- **GIVEN** a response valid but for a member `"remarque": "à vérifier"` in a section of its fiche
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: An empty member of another type's fiche is removed
- **GIVEN** a response choosing the type `tip` with a `tip` fiche that also holds `"versions": []`, a member of the `tech_article` fiche only
- **WHEN** the batch is applied
- **THEN** the item is `analyzed`, and its fiche has no member `versions`

#### Scenario: A known empty member is kept
- **GIVEN** a valid response whose `tech_article` fiche has `"pitfalls": []`
- **WHEN** the batch is applied
- **THEN** the stored fiche has `"pitfalls": []`

#### Scenario: A repeated empty member rejects the response
- **GIVEN** a response valid but for a section of its fiche that holds `"_": null` twice
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: An empty alternative of the category rejects the response
- **GIVEN** a response whose category is `{"id": 5, "proposed": null}`
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: The search text keeps the order of the response
- **GIVEN** a response whose `generic` fiche holds its key points before its summary, and a member `"_": null`
- **WHEN** the batch is applied
- **THEN** the item's search text holds the key points before the summary

### Requirement: An empty string stands for an unknown value
An empty string in a member of a response whose bundled schema allows a string or null SHALL become null before the schema validation and in the stored values, the members keeping their order. The fiche SHALL be judged by the schema of its own template. An empty string in any other known member SHALL be left to the validation (RG-35, RG-37, ADR-0043).

#### Scenario: An empty string is stored as null
- **GIVEN** a `submitted` item and a valid response with an empty `content_issue` and a code block with an empty `caption`
- **WHEN** the batch is applied
- **THEN** the item is `analyzed`, its content issue is null, the caption of the stored fiche is null at the same place, and no removed member is counted

#### Scenario: An empty string is not an address
- **GIVEN** an `extracted` link item and a valid `resource` response whose `url`, `pricing` and `when_to_use` are empty
- **WHEN** the user asks for its immediate analysis
- **THEN** the item is `analyzed`, the three members are null, and no removed link is counted

#### Scenario: An empty string where the schema wants a text rejects the response
- **GIVEN** a response valid but for an empty `title`
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

### Requirement: A fiche is checked against its source without AI
Once a response with `content_ok` true is written for a link or a note, the backend SHALL look in the stored title and fiche for each number and each code-like word (option of one or two dashes, dotted name, snake_case name, `KEY=value`) of the source: the extracted content of a link, the text of a note. A fact found in none of them is missing, except in a passage that is only a date, a reading time, a rating or a count, or in a sentence that starts with a label of other pages (« À lire aussi », « Voir aussi : », “Related:”) and holds no code-like word (RG-39, RG-41).

#### Scenario: A lost figure is missing
- **GIVEN** a link whose content says « Batch size 20: 7900 jobs per second », and a valid response whose fiche does not hold 7900
- **WHEN** the user analyses it now
- **THEN** a second call is made, and its missing passages hold « Batch size 20: 7900 jobs per second »

#### Scenario: A lost option is missing
- **GIVEN** a link whose content names the option `--max-surge`, and a valid response whose fiche does not hold it
- **WHEN** the user analyses it now
- **THEN** a second call is made, and its missing passages hold `--max-surge`

#### Scenario: A lost figure of a note is missing
- **GIVEN** a note whose text says « le pool passe à 35 connexions », and a valid response whose fiche does not hold 35
- **WHEN** the user analyses it now
- **THEN** a second call is made, and its missing passages hold « 35 connexions »

#### Scenario: Another way to write a number is not a loss
- **GIVEN** a link whose content holds `2,950` and `0.5`, and a valid response whose fiche holds « 2 950 » and « 0,5 »
- **WHEN** the user analyses it now
- **THEN** the AI service received exactly one call

#### Scenario: A version is compared whole
- **GIVEN** a link whose content holds the version `3.5.7`, and a valid response whose fiche holds `3.5` only
- **WHEN** the user analyses it now
- **THEN** a second call is made, and its missing passages hold `3.5.7`

#### Scenario: A fact held by the title or a number of the fiche is not missing
- **GIVEN** a recipe whose content says « 45 minutes » and « pour 6 personnes », and a valid response with 45 as cooking time of its fiche and « pour 6 » in its title
- **WHEN** the user analyses it now
- **THEN** the AI service received exactly one call

#### Scenario: Page furniture is not missing
- **GIVEN** a link whose only numbers absent from the fiche are in « Publié le 3 novembre 2026 », « 8 min read », « 4,7/5 pour 38 avis » and « 214 commits »
- **WHEN** the user analyses it now
- **THEN** the AI service received exactly one call

#### Scenario: A link to other articles is not missing
- **GIVEN** a link whose only number absent from the fiche is in « À lire aussi sur ce blog : Nos revues de code en 30 minutes »
- **WHEN** the user analyses it now
- **THEN** the AI service received exactly one call

#### Scenario: A fact beside a link to other articles is missing
- **GIVEN** a link whose content says « À lire aussi : Nos revues de code en 30 minutes », and in another sentence « Le délai passe à 30 secondes », absent from the fiche
- **WHEN** the user analyses it now
- **THEN** a second call is made with the passage « Le délai passe à 30 secondes » only

#### Scenario: A label of other pages before an option hides nothing
- **GIVEN** a link whose content says « Voir aussi : --max-wait=30 limite l'attente », the option absent from the fiche
- **WHEN** the user analyses it now
- **THEN** a second call is made with this passage

#### Scenario: The capture note is not a source
- **GIVEN** a link captured with the note « pour le projet 42 », and a valid response whose fiche holds every fact of the content but not 42
- **WHEN** the user analyses it now
- **THEN** the AI service received exactly one call

#### Scenario: A poor content is not checked
- **GIVEN** a link and a valid response with `content_ok` false whose fiche lacks a figure of the content
- **WHEN** the user analyses it now
- **THEN** the AI service received exactly one call

#### Scenario: A resource fiche gets no second pass
- **GIVEN** an `extracted` public link whose content holds « Java 21 », and a valid response choosing the type `resource` whose fiche lacks it
- **WHEN** the user analyses it now
- **THEN** the AI service received exactly one call, and the fiche is the one of that response

#### Scenario: An image is not checked
- **GIVEN** an image captured with a note that holds a figure, and a valid response whose fiche lacks it
- **WHEN** the user analyses it now
- **THEN** the AI service received exactly one call

#### Scenario: The missing passages are bounded
- **GIVEN** a link whose content holds 60 distinct figures, each in a sentence of 400 characters, and a valid response whose fiche holds none
- **WHEN** the user analyses it now
- **THEN** the second call carries the first 40 passages in the order of the content, each of at most 300 characters and holding its figure

### Requirement: An incomplete fiche gets one second pass
When the check finds a missing fact, the backend SHALL make one direct call, and never a third, carrying the tool, thinking and system of an analysis, an output cap of 18000, and one user message with the item, its content, its current fiche and the missing passages. An accepted answer SHALL replace only the fiche, its search text and the versions it was made with, with a later `updated_at` and a greater `change_seq` (RG-39, RG-61, RG-64, RG-70).

#### Scenario: A second pass completes the fiche
- **GIVEN** an `extracted` public link whose first response lacks the figure 7900 of its content, and a second response with the same fiche plus 7900
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `analyzed` and the second fiche, a search for 7900 finds the item, and the AI service received exactly two calls

#### Scenario: The second call carries the fiche and the missing passages
- **GIVEN** an `extracted` public link whose first response lacks a figure of its content
- **WHEN** the user analyses it now
- **THEN** the second call has the same model, tool, `tool_choice`, thinking, effort and system bytes as the first one, an output cap of 18000, and one user message holding the item, its content, the first fiche and the missing passage

#### Scenario: A second pass is never followed by a third
- **GIVEN** a first response that lacks two figures of the content, and a second response that adds only one of them
- **WHEN** the user analyses the item now
- **THEN** the item has the second fiche, and the AI service received exactly two calls

#### Scenario: A second pass changes nothing but the fiche
- **GIVEN** a first response that lacks a figure, and an accepted second response with another category, type key, title, tags, language and freshness
- **WHEN** the user analyses the item now
- **THEN** the item has the second fiche, and the type, category, title, tags, language and freshness of the first response

#### Scenario: A second pass creates no proposal
- **GIVEN** a first response that lacks a figure, and an accepted second response proposing the category « Kubernetes » and the new tag `alpha`
- **WHEN** the user analyses the item now
- **THEN** the item has the second fiche, and no category « Kubernetes » nor tag `alpha` exists

#### Scenario: A field corrected during the second pass is kept
- **GIVEN** an item whose category is corrected by hand while its second pass waits for the AI service's answer
- **WHEN** the AI service answers an accepted response
- **THEN** the item has the second fiche and the corrected category

#### Scenario: A second pass keeps the analysis date and the reading
- **GIVEN** an item whose first fiche was synced, then read up to 0.4 while its second pass waits for the AI service's answer
- **WHEN** the AI service answers an accepted response
- **THEN** the item keeps the `analyzed_at` of the first fiche, reading position 0.4 and read status `in_progress`, and the next sync carries the second fiche

#### Scenario: A completed fiche is not reviewed twice
- **GIVEN** an item analysed by a batch, a review finished after its first fiche and before its second pass, and an accepted second response
- **WHEN** the user opens the next review
- **THEN** the item is not in it

#### Scenario: A completed fiche records the versions of its second pass
- **GIVEN** a batch recorded with model `claude-haiku-4-5` and prompt version 3, a backend now configured with `claude-haiku-5-5` and prompt version 4, and an item of the batch whose second pass is accepted
- **WHEN** the batch is followed
- **THEN** the item records model `claude-haiku-5-5` and prompt version 4

### Requirement: A second fiche replaces the first only when it loses nothing
A second answer SHALL be dropped, the first fiche kept, unless it is valid, keeps the template, holds at least one missing fact, keeps every fact of the source the first fiche held, holds no number, code-like word nor link absent from both the source and the first fiche (the URL of the item excepted), shortens no top-level list, empties no filled top-level member, keeps each code block whole, and has a search text at least as long. A dropped answer SHALL count no attempt and leave `last_error` empty (RG-35, RG-37, RG-39, RG-41).

#### Scenario: An invalid second answer keeps the first fiche
- **GIVEN** a first response that lacks a figure, and a second response that breaks the schema
- **WHEN** the user analyses the item now
- **THEN** the answer is `200` with the item `analyzed`, the first fiche, `attempts` 0 and `last_error` null

#### Scenario: A cut second answer keeps the first fiche
- **GIVEN** a first response that lacks a figure, and a second response stopped at `max_tokens`
- **WHEN** the user analyses the item now
- **THEN** the item is `analyzed` with the first fiche, and it is not queued again

#### Scenario: A second answer with another template is dropped
- **GIVEN** a `tip` fiche that lacks a figure, and a valid second response with a `tutorial` fiche that holds it
- **WHEN** the user analyses the item now
- **THEN** the item keeps the `tip` fiche

#### Scenario: A second answer that adds no missing fact is dropped
- **GIVEN** a first response that lacks a figure, and a valid second response that still lacks it
- **WHEN** the user analyses the item now
- **THEN** the item keeps the first fiche, and its `change_seq` is the one of the first write

#### Scenario: A second answer that loses a fact is dropped
- **GIVEN** a first fiche that holds 9100 and lacks 7900, both in the content, and a valid second response that holds 7900 and lacks 9100
- **WHEN** the user analyses the item now
- **THEN** the item keeps the first fiche

#### Scenario: A second answer that invents a figure is dropped
- **GIVEN** a first fiche that lacks 7900, and a valid second response that holds 7900 and also 8200, which is neither in the content nor in the first fiche
- **WHEN** the user analyses the item now
- **THEN** the item keeps the first fiche

#### Scenario: A second answer that invents a link is dropped
- **GIVEN** a link item whose first fiche lacks 7900, and a valid second response that holds 7900 and a link that is neither in the content, nor in the first fiche, nor the URL of the item
- **WHEN** the user analyses the item now
- **THEN** the item keeps the first fiche

#### Scenario: A second answer that drops an entry without figure is dropped
- **GIVEN** a first fiche with three pitfalls that lacks a figure, and a valid second response that holds the figure and two of the pitfalls
- **WHEN** the user analyses the item now
- **THEN** the item keeps the first fiche

#### Scenario: A second answer that alters a code block is dropped
- **GIVEN** a first fiche with a code block of three lines that lacks a figure, and a valid second response that holds the figure and only two lines of the block
- **WHEN** the user analyses the item now
- **THEN** the item keeps the first fiche

#### Scenario: A shortened second answer is dropped
- **GIVEN** a first fiche that lacks a figure, and a valid second response that holds it, with as many entries and a shorter text
- **WHEN** the user analyses the item now
- **THEN** the item keeps the first fiche

### Requirement: A failed second pass leaves the first fiche
A second pass that cannot start or gets no usable answer SHALL leave the item `analyzed` with its first fiche, count no attempt, and never be sent again. An immediate analysis SHALL then answer `200`; it SHALL not start a second pass with less than 90 seconds left of its time bound (RG-33, RG-35, RG-39).

#### Scenario: An error of the service keeps the first fiche
- **GIVEN** a first response that lacks a figure, and an AI service answering `529` to the second call
- **WHEN** the user analyses the item now
- **THEN** the answer is `200` with the item `analyzed`, the first fiche and `attempts` 0, only the first call's cost is recorded, and the AI service received exactly two calls

#### Scenario: A stop during the second pass keeps the first fiche
- **GIVEN** an immediate analysis whose second call waits for the AI service's answer
- **WHEN** the backend stops
- **THEN** the backend stops without waiting for the answer, and the item is `analyzed` with the first fiche

#### Scenario: Too little time left makes no second pass
- **GIVEN** a first response that lacks a figure and comes when 60 seconds are left of the time bound of the immediate analysis
- **WHEN** the user analyses the item now
- **THEN** the answer is `200` with the first fiche, and the AI service received exactly one call

### Requirement: A second pass sends no private, deleted nor changed item
Just before a second call, the item SHALL be read again for its user; nothing SHALL be sent when it is private, deleted, or no longer `analyzed` with the fiche that was checked. After the call, the second fiche SHALL be written under the same conditions, privacy excepted: an item checked Privé during the call keeps the result (RG-12, RG-14, RG-39, RG-79, RG-90, ADR-0023).

#### Scenario: An item made private after its first fiche is not sent again
- **GIVEN** a first response that lacks a figure, and the item checked Privé after its first fiche is written and before the second call
- **WHEN** the user analyses the item now
- **THEN** the AI service received exactly one call, and the item is `analyzed`, private, with the first fiche

#### Scenario: A batch item made private is not sent by a second pass
- **GIVEN** a batch item checked Privé after its batch left, and a valid response that lacks a figure
- **WHEN** the batch is followed
- **THEN** the item is `analyzed`, private, with the first fiche, and the AI service receives no direct call

#### Scenario: An item deleted after its first fiche is not sent again
- **GIVEN** a first response that lacks a figure, and the item deleted after its first fiche is written and before the second call
- **WHEN** the user analyses the item now
- **THEN** the answer is `404`, and the AI service received exactly one call

#### Scenario: An item queued again before the second call is not sent
- **GIVEN** a first response that lacks a figure, and « Relancer » asked after the first fiche is written and before the second call
- **WHEN** the user analyses the item now
- **THEN** the AI service received exactly one call, and the item is `extracted` with the first fiche

#### Scenario: An item made private during the second call keeps the result
- **GIVEN** an item checked Privé while its second pass waits for the AI service's answer
- **WHEN** the AI service answers an accepted response
- **THEN** the item is private with the second fiche

#### Scenario: An item queued again during the second call keeps its first fiche
- **GIVEN** an item put back in the queue with « Relancer » while its second pass waits for the AI service's answer
- **WHEN** the AI service answers an accepted response
- **THEN** the item is `extracted` with the first fiche, and the next nightly batch carries it

#### Scenario: An item deleted during the second call gets nothing
- **GIVEN** an item deleted while its second pass waits for the AI service's answer
- **WHEN** the AI service answers an accepted response
- **THEN** the item still answers `404` and the next sync carries no fiche for it, and the cost of the second call is recorded

#### Scenario: A second pass reads and writes only its user's items
- **GIVEN** two users, each with a batch item whose response lacks a figure, and accepted second responses
- **WHEN** the batches are followed
- **THEN** each second call carries only the content, categories and tags of its own user, and each cost is recorded for that user

### Requirement: A second pass respects the monthly budget
Before each second pass, the user's recorded spend of the Paris calendar month SHALL be read again, the calls just made included; when it reached `MONTHLY_BUDGET_USD`, nothing SHALL be sent. An answered second call SHALL record its tokens and cost as an immediate analysis does, whatever becomes of its answer (RG-39, RG-80, RG-81, ADR-0021).

#### Scenario: The first call reaches the budget
- **GIVEN** a spend just under `MONTHLY_BUDGET_USD` that the first call takes to the budget, and a first response that lacks a figure
- **WHEN** the user analyses the item now
- **THEN** the answer is `200` with the first fiche, and the AI service received exactly one call

#### Scenario: The budget is reached between two second passes of the night
- **GIVEN** a batch of two items whose responses each lack a figure, and a first second pass whose cost reaches `MONTHLY_BUDGET_USD`
- **WHEN** the batch is followed
- **THEN** the AI service receives exactly one direct call, and the other item keeps its first fiche

#### Scenario: A dropped second answer is paid
- **GIVEN** a first response that lacks a figure, and a second response that breaks the schema
- **WHEN** the user analyses the item now
- **THEN** two costs are recorded and counted in the month's spend

#### Scenario: A cost that cannot be recorded ends the second passes of the night
- **GIVEN** a batch of two items whose responses each lack a figure, and a store that refuses to record the cost of a direct call
- **WHEN** the batch is followed
- **THEN** the AI service receives exactly one direct call

### Requirement: The second passes of a batch follow the read of its results
Once the results of the followed batches are read, completely or not, the backend SHALL make the second passes of the items just written, one at a time, for 30 minutes at most, each with the référentiel as it is then. In the nightly pass they SHALL come after the send. The first call without usable answer SHALL end them, except a `400` `invalid_request_error` not about billing (RG-12, RG-30, RG-39, RG-52, RG-81).

#### Scenario: The items of a batch are completed one after the other
- **GIVEN** an ended batch of three items, two of whose responses lack a figure, and accepted second responses
- **WHEN** the batch is followed
- **THEN** the batch is ended with its cost before the first direct call, the AI service receives two direct calls, never two at once, and both items have their second fiche

#### Scenario: A cut read still completes the items it wrote
- **GIVEN** an ended batch of two items whose results download is cut after one valid line, which lacks a figure, and an accepted second response
- **WHEN** the batch is followed, then followed again with the whole results
- **THEN** the first item has its second fiche, and the AI service received exactly one direct call for it

#### Scenario: The nightly send comes before the second passes
- **GIVEN** an ended batch not read yet, with an item whose response lacks a figure, and another `extracted` public item
- **WHEN** the nightly pass runs
- **THEN** the AI service receives the new batch before the direct call

#### Scenario: The second passes of the night are bounded in time
- **GIVEN** an ended batch of three items whose responses lack a figure, and second calls that take 16 minutes of the backend's clock each
- **WHEN** the batch is followed
- **THEN** the AI service receives two direct calls, and the third item keeps its first fiche

#### Scenario: An unavailable service ends the second passes of the night
- **GIVEN** an ended batch of two items whose responses lack a figure, and an AI service answering `529` to direct calls
- **WHEN** the batch is followed
- **THEN** the AI service receives exactly one direct call, and both items are `analyzed` with their first fiche

#### Scenario: A request refused for one item does not end the others
- **GIVEN** an ended batch of two items whose responses lack a figure, and an AI service answering `400` `invalid_request_error` to the first direct call, then an accepted response
- **WHEN** the batch is followed
- **THEN** the first item keeps its first fiche, and the second one has its second fiche

#### Scenario: A stop during the second passes leaves the first fiches
- **GIVEN** an ended batch of two items whose responses lack a figure, the first second call waiting for the AI service's answer
- **WHEN** the backend stops, then starts again
- **THEN** the stop does not wait for the answer, both items are `analyzed` with their first fiche, and no direct call is made after the start

#### Scenario: A tag that became private is not sent by a later second pass
- **GIVEN** an ended batch of two items whose responses lack a figure, and a tag carried by one other item only, which is checked Privé during the first second call
- **WHEN** the second direct call is made
- **THEN** no byte of it contains the tag

### Requirement: Second passes log no item content
Each second pass SHALL write one log line with only the user id, item id, outcome class, number of missing facts before and after, tokens, cost and duration, and the second passes of a follow-up one line with the numbers of items completed, kept and not reached. The number of unknown empty members removed from a response SHALL be logged, never their names. No line SHALL hold a passage, a fact, a fiche nor an error message (RG-39, RG-92, ADR-0027).

#### Scenario: Second pass logs carry no content
- **GIVEN** items with distinctive contents and fiche texts, and an AI service answering in turn an accepted, a dropped and an invalid second response, then `400` with a distinctive message
- **WHEN** each item is analysed now
- **THEN** no log line contains any of these values, and each second pass has one line with its outcome, its missing facts before and after, and its duration

#### Scenario: The second passes not reached are counted
- **GIVEN** an ended batch of three items whose responses lack a figure, and a month's spend that reaches `MONTHLY_BUDGET_USD` after the first second pass
- **WHEN** the batch is followed
- **THEN** one log line gives one item completed and two not reached

#### Scenario: Removed members are counted, not named
- **GIVEN** a response valid but for a member `"DISTINCTIVE": null` in its fiche
- **WHEN** the batch is applied
- **THEN** a log line counts one removed member, and no log line contains `DISTINCTIVE`

### Requirement: A rejected answer is asked again at once
When the answer of an analysis is rejected (RG-35) and its item is not `failed` by it, the backend SHALL send the item's request once more by a direct call, and never a third time, after reading again that the item is public and waiting and that the month's spend is under the budget. Each rejected answer SHALL count its attempt. A cut answer, a request the service refuses and an answer with the stop reason `refusal` SHALL NOT be asked again at once (RG-12, RG-35, RG-36, RG-80, RG-81).

#### Scenario: A rejected answer followed by a valid one
- **GIVEN** an `extracted` public link, a first answer whose fiche does not match its schema and a second valid answer
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `analyzed`, `attempts` 0, the fiche of the second answer, and two immediate analyses are recorded with their costs

#### Scenario: An answer of text only is asked again
- **GIVEN** an `extracted` public link, a first answer that holds only text, with the stop reason `end_turn`, and a second valid answer
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `analyzed` and `attempts` 0, and two immediate analyses are recorded with their costs

#### Scenario: Two rejected answers count two attempts
- **GIVEN** an `extracted` public link with `attempts` 0 and two answers that do not match the schema
- **WHEN** the user analyses it now
- **THEN** the AI service received exactly two calls, and the answer is `200` with the item `extracted`, `attempts` 2 and `last_error` `invalid_response`

#### Scenario: An item failed by a rejected answer is not asked again
- **GIVEN** an `extracted` public link with `attempts` 2 and an answer that does not match the schema
- **WHEN** the user analyses it now
- **THEN** the AI service received exactly one call, and the item is `failed`

#### Scenario: An answer whose template is not its type is asked again
- **GIVEN** a first answer choosing the type `tip` with a `tutorial` fiche, and a second valid answer
- **WHEN** the user analyses the item now
- **THEN** the item is `analyzed` with the fiche of the second answer

#### Scenario: A refusal is not asked again
- **GIVEN** an answer with the stop reason `refusal`
- **WHEN** the user analyses the item now
- **THEN** the AI service received exactly one call, and the item counts one attempt

#### Scenario: A retried answer is checked against its source
- **GIVEN** a first rejected answer, then a valid one that lacks a figure of the content, then a second fiche that adds it
- **WHEN** the user analyses the item now
- **THEN** the AI service received exactly three calls, and the item has the last fiche

#### Scenario: An item made private is not asked again
- **GIVEN** a rejected answer, and the item checked Privé before the next call
- **WHEN** the user analyses it now
- **THEN** the AI service received exactly one call

#### Scenario: The budget reached stops the retry
- **GIVEN** a rejected answer whose cost takes the month's spend to the budget
- **WHEN** the user analyses the item now
- **THEN** the AI service received exactly one call, and the item counts one attempt

#### Scenario: A rejected answer of a batch is asked again the same night
- **GIVEN** a batch that ended with one rejected answer and a direct call answering a valid one
- **WHEN** the follow-up reads its results
- **THEN** the item is `analyzed` with the fiche of the direct call, whose cost is recorded

#### Scenario: An answer of text only in a batch is asked again the same night
- **GIVEN** a batch that ended with an answer that holds only text, and a direct call answering a valid one
- **WHEN** the follow-up reads its results
- **THEN** the item is `analyzed` with the fiche of the direct call

#### Scenario: A batch item made private is not asked again
- **GIVEN** a batch that ended with one rejected answer, its item checked Privé meanwhile
- **WHEN** the follow-up reads its results
- **THEN** the AI service received no direct call

#### Scenario: An item already sent again is left alone
- **GIVEN** a batch applied by the nightly pass with one rejected answer, whose item leaves in the new batch of that night
- **WHEN** the pass ends
- **THEN** the AI service received no direct call for that item

### Requirement: Links that are not in the source are removed
Before a fiche is written for a link or a note, the backend SHALL remove each structured link whose address is neither in the source, nor in the capture note, nor the item's own address or the root of its site: the entry of a list of links, or the link member set to null. Two addresses that differ only by their scheme, `www.`, a trailing slash, trailing punctuation or percent-encoding SHALL be the same; for the item's own address, so SHALL two that have the same normalised URL (RG-05). An address without a host SHALL be removed. Addresses inside a text or a code block SHALL be kept (RG-05, RG-37).

#### Scenario: An invented link is removed
- **GIVEN** a link whose content names a documentation without its address, and a valid answer whose fiche links it
- **WHEN** the user analyses it now
- **THEN** the stored fiche has no such link, and its other links are kept

#### Scenario: A link written in the source is kept
- **GIVEN** a link whose content holds `https://openjdk.org/jeps/491.` and an answer linking `https://openjdk.org/jeps/491`
- **WHEN** the user analyses it now
- **THEN** the stored fiche has the link

#### Scenario: A bare address in the source is kept as a link
- **GIVEN** a note whose text holds `github.com/exemple/outil` and a `resource` answer whose `url` is `https://github.com/exemple/outil`
- **WHEN** the user analyses it now
- **THEN** the stored fiche has this `url`

#### Scenario: The item's own address is kept
- **GIVEN** an answer linking the captured page, and another link to the root of its site
- **WHEN** the user analyses it now
- **THEN** both links are kept

#### Scenario: The item's own address without its tracking parameters is kept
- **GIVEN** a link captured as `https://example.com/reel/4?utm_source=ios&igsh=abc` and an answer linking `https://example.com/reel/4`
- **WHEN** the user analyses it now
- **THEN** the stored fiche has the link

#### Scenario: An invented site is set to null
- **GIVEN** a `place` answer whose `website` is nowhere in the source
- **WHEN** the user analyses it now
- **THEN** the stored fiche has `website` null

#### Scenario: The links of an image are kept
- **GIVEN** an image and an answer whose fiche holds a link
- **WHEN** the user analyses it now
- **THEN** the stored fiche has the link

#### Scenario: An invented link of a second fiche is removed
- **GIVEN** a second pass that adds a missing figure and, in the list of links, an address found nowhere
- **WHEN** the second fiche is written
- **THEN** it has the figure and not the link

#### Scenario: Removed links are counted, not named
- **WHEN** a fiche is written without one of its links
- **THEN** the log line counts one removed link, and no log line holds its address
