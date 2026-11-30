# Spec Delta

## ADDED Requirements

### Requirement: An item can be analysed now
`POST /api/items/{item_id}/analyze` SHALL analyse the authenticated user's public item whose status is `extracted`, `analyzed` or `failed` by one direct call to the AI service, at the standard price, carrying the request the nightly batch would carry for it, built from the stored content, and SHALL answer `200` with the item as the call left it (RG-33, RG-63, RG-64, ADR-0005).

#### Scenario: An extracted item is analysed now
- **GIVEN** an `extracted` public link of the user and an AI service answering a valid response choosing the type `tip`
- **WHEN** the user sends `POST /api/items/{item_id}/analyze` for this item
- **THEN** the answer is `200` with the item `analyzed`, its fiche, `analyzed_at` set, the configured model, prompt version and envelope version, and the AI service received exactly one call

#### Scenario: The call carries the request of the nightly batch
- **GIVEN** an `extracted` public link of the user with extracted content and a capture note
- **WHEN** the user analyses it now
- **THEN** the call carries no `custom_id`, and its body is byte-identical to the `params` of the request the nightly pass builds for this item: model, output cap 4000, forced `classify_item` tool, system blocks with a cache point after the référentiel, one user message

#### Scenario: A retried cut item is called with the doubled cap
- **GIVEN** an `extracted` public item marked as already retried after a cut response
- **WHEN** the user analyses it now
- **THEN** the call carries an output cap of 8000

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

### Requirement: An immediate analysis is refused in a fixed order
Before anything is read or sent, the refusals SHALL be checked in this order, the first one answering: unknown, deleted or another user's item `404`; private item `409 private-item`; `queued` `409 not-ready`; `submitted` `409 already-submitted`; no API key `503 analysis-unavailable`; another analysis running `409 analysis-busy`; month's spend reached `409 budget-exceeded`. A refusal SHALL send nothing and write nothing (RG-12, RG-33, RG-81, RG-90).

#### Scenario: Without a token nothing is analysed
- **GIVEN** an `extracted` public item of the user
- **WHEN** a client sends `POST /api/items/{item_id}/analyze` without a token
- **THEN** the answer is `401`, the AI service receives nothing, and the item is unchanged

#### Scenario: Another user's item is not analysed
- **GIVEN** an `extracted` public item of another user
- **WHEN** the user analyses it now
- **THEN** the answer is `404`, the AI service receives nothing, and the other user's item is unchanged

#### Scenario: An unknown or deleted item is not analysed
- **GIVEN** an id that matches no item, and an `extracted` item of the user that was deleted
- **WHEN** the user analyses each of them now
- **THEN** both answers are `404` and the AI service receives nothing

#### Scenario: An item still being extracted is refused
- **GIVEN** a `queued` public item of the user
- **WHEN** the user analyses it now
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:not-ready` and the AI service receives nothing

#### Scenario: An item in tonight's batch is refused
- **GIVEN** a public item of the user `submitted` with a batch
- **WHEN** the user analyses it now
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:already-submitted`, the AI service receives nothing, and the item keeps its batch

#### Scenario: Without an API key the analysis is unavailable
- **GIVEN** no `ANTHROPIC_API_KEY` and an `extracted` public item of the user
- **WHEN** the user analyses it now
- **THEN** the answer is `503` with the problem type `urn:hippo:problem:analysis-unavailable` and the item is unchanged

#### Scenario: A private item is refused before the budget
- **GIVEN** a private `extracted` item of the user and a month's spend that reached `MONTHLY_BUDGET_USD`
- **WHEN** the user analyses it now
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:private-item`

#### Scenario: An item being extracted is refused before the budget
- **GIVEN** a public `queued` item of the user and a month's spend that reached `MONTHLY_BUDGET_USD`
- **WHEN** the user analyses it now
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:not-ready`

#### Scenario: A running analysis is refused before the budget
- **GIVEN** a month's spend that reached `MONTHLY_BUDGET_USD`, an `extracted` public item of the user, and the nightly pass running
- **WHEN** the user analyses the item now
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:analysis-busy`

### Requirement: A private item is never sent by an immediate analysis
An immediate analysis SHALL never send a private item, its id or any of its content, whatever its status, including an item checked Privé while its request is being built: the item is read again just before the call, and a private item answers `409 private-item` with nothing sent, written or recorded (RG-12, ADR-0023).

#### Scenario: Private items at every status are never sent
- **GIVEN** private items of the user in each status `queued`, `extracted`, `submitted`, `analyzed` and `failed`, with distinctive titles, notes and contents
- **WHEN** the user analyses each of them now
- **THEN** every answer is `409` with the problem type `urn:hippo:problem:private-item`, and the AI service receives no call at all

#### Scenario: An item made private while its request is built is not sent
- **GIVEN** an `extracted` public item of the user, checked Privé after its request is built and before the call
- **WHEN** the user analyses it now
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:private-item`, the AI service receives no call, the item is still `extracted` and private, and no immediate analysis cost is recorded

#### Scenario: An item deleted while its request is built is not sent
- **GIVEN** an `extracted` public item of the user, deleted after its request is built and before the call
- **WHEN** the user analyses it now
- **THEN** the answer is `404` and the AI service receives no call

### Requirement: An immediate analysis respects the monthly budget
Before an immediate analysis is sent, the recorded cost of the user's batches and immediate analyses created in the current Paris calendar month SHALL be compared to `MONTHLY_BUDGET_USD`; when it is reached, nothing SHALL be sent, the answer SHALL be `409 budget-exceeded` and the refusal logged. A batch whose cost is not recorded yet SHALL NOT block it (RG-81, RG-90, ADR-0021).

#### Scenario: Budget reached, no immediate call
- **GIVEN** `MONTHLY_BUDGET_USD` 5, ended batches of the user created this Paris month costing 5.00, and an `extracted` public item
- **WHEN** the user analyses it now
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:budget-exceeded`, the AI service receives nothing, the item is unchanged, and a log line gives the reason `budget_reached`

#### Scenario: Immediate analyses count in the spend
- **GIVEN** `MONTHLY_BUDGET_USD` 5, batches of the user this Paris month costing 4.98, and immediate analyses costing 0.02, and an `extracted` public item
- **WHEN** the user analyses it now
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:budget-exceeded`

#### Scenario: Spend below the budget allows the call
- **GIVEN** `MONTHLY_BUDGET_USD` 5, a spend of the user this Paris month of 4.99, and an `extracted` public item
- **WHEN** the user analyses it now
- **THEN** the AI service receives the call

#### Scenario: Last month's immediate analyses do not count
- **GIVEN** `MONTHLY_BUDGET_USD` 5, an immediate analysis of the user costing 5.00 recorded at 00:30 Paris time on 1 February 2027 (23:30 UTC on 31 January), and an `extracted` public item
- **WHEN** the user analyses it now on 1 March 2027
- **THEN** the AI service receives the call

#### Scenario: The month of an immediate analysis follows Paris time
- **GIVEN** `MONTHLY_BUDGET_USD` 5, an immediate analysis of the user costing 5.00 recorded at 00:30 Paris time on 1 February 2027 (23:30 UTC on 31 January), and an `extracted` public item
- **WHEN** the user analyses it now on 2 February 2027
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:budget-exceeded`

#### Scenario: Another user's spend does not count for an immediate analysis
- **GIVEN** `MONTHLY_BUDGET_USD` 5, another user whose batches and immediate analyses this month cost 5.00, and an `extracted` public item of the user
- **WHEN** the user analyses it now
- **THEN** the AI service receives the call

#### Scenario: A batch in progress does not block an immediate analysis
- **GIVEN** `MONTHLY_BUDGET_USD` 5, a batch of the user in progress without a recorded cost, a recorded spend of 1.00 this month, and an `extracted` public item
- **WHEN** the user analyses it now
- **THEN** the AI service receives the call

### Requirement: One analysis runs at a time
An immediate analysis SHALL run only while no other immediate analysis, nightly pass, reconciliation nor follow-up runs, without waiting: otherwise it SHALL answer `409 analysis-busy` and send nothing. A nightly pass, reconciliation or follow-up that starts during an immediate analysis SHALL wait until its result is written (RG-33, ADR-0038).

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
- **THEN** the answer is `200` with the item `extracted`, `attempts` 1 and no fiche, and the nightly request carries an output cap of 8000

#### Scenario: A cut reanalysis keeps the fiche
- **GIVEN** an `analyzed` public item whose fiche summary is « Ancien résumé », and a response stopped at `max_tokens`
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `extracted` and the fiche « Ancien résumé », and its next request carries an output cap of 8000

#### Scenario: A second cut response fails the item
- **GIVEN** an `extracted` public item already retried once after a cut response, and a response stopped at `max_tokens` again
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the item `failed`, `last_error` `too_long`, its `attempts` unchanged and its extracted content kept

### Requirement: A direct call without a usable answer changes nothing
A call that gets no usable answer SHALL write nothing on the item, count no attempt, record no cost and answer `503 analysis-unavailable`: an error status other than `400` `invalid_request_error`, a `400` `invalid_request_error` whose message is about billing, credit or a spend limit (the message is read for this classification only, never kept), no answer within its time bound, a lost connection, or an answer that cannot be read. The call SHALL be sent once, never retried (RG-35, ADR-0021).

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

### Requirement: A direct call outlives its client and stops with the backend
A direct call SHALL go on when the client that asked for it disconnects, and its result SHALL be written. When the backend stops during a call, the call SHALL be abandoned, nothing written nor recorded, and the stop SHALL wait for it to end before the database is closed (RG-35, RG-79).

#### Scenario: A client that leaves does not cancel the call
- **GIVEN** an `extracted` public item whose immediate analysis waits for the AI service's answer
- **WHEN** the client closes its connection, then the AI service answers a valid response
- **THEN** the item is `analyzed` and the call's cost is recorded

#### Scenario: A stop during the call writes nothing
- **GIVEN** an `extracted` public item whose immediate analysis waits for the AI service's answer
- **WHEN** the backend stops
- **THEN** the backend stops without waiting for the answer, the item is unchanged, and no immediate analysis cost is recorded

### Requirement: An item changed during the call keeps the result
The result of a direct call SHALL be written whatever happened to the item during the call, except its deletion: an item checked Privé keeps the result, a field corrected by hand is kept, an item queued again is analysed by the call. An item deleted during the call SHALL get nothing written and answer `404`, the call's cost still recorded (RG-14, RG-61, RG-79).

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

### Requirement: A reanalysis keeps what the user set
A reanalysis, immediate or nightly, SHALL replace the fiche and leave untouched every field listed as corrected by hand, the annotations, the capture note, the pin and the read status, and SHALL set the reading position to 0 (RG-61, RG-62).

#### Scenario: An immediate reanalysis keeps the user's fields
- **GIVEN** an `analyzed` public item whose category and tags were corrected by hand, with annotations, a capture note, pinned, read status `in_progress` and reading position 0.6, and a valid response choosing another category and the tags `alpha` and `beta`
- **WHEN** the user analyses it now
- **THEN** the item has the new fiche, the same category, tags, annotations, capture note, pin and read status, and reading position 0

#### Scenario: A nightly reanalysis keeps the user's fields
- **GIVEN** an `analyzed` public item with tags corrected by hand, pinned, read status `read` and reading position 1, queued again with « Relancer », and a valid response of its batch
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with the new fiche, the same tags, pin and read status, and reading position 0

### Requirement: Each immediate analysis records its tokens and its cost
Each direct call answered with a message SHALL record, for the user, its input, output, cache-write and cache-read tokens, the model, prompt version and envelope version, the time it was sent, and its cost at the standard price: the input price times input tokens, 1.25 times it per 5-minute cache-write token, 2 times per 1-hour one, 0.1 times per cache-read token, plus the output price times output tokens (RG-80, RG-81, RG-90, ADR-0021).

#### Scenario: The cost follows the standard price
- **GIVEN** prices of 1 and 5 US dollars per million input and output tokens, and a valid response whose usage is 10 000 input, 2 000 output, 4 000 five-minute cache-write and 36 000 cache-read tokens
- **WHEN** the user analyses an item now
- **THEN** one immediate analysis is recorded for the user with these tokens and a cost of 0.0286, counted in the month's spend

#### Scenario: A rejected response is paid
- **GIVEN** an invalid response whose usage is 1 000 input and 200 output tokens
- **WHEN** the user analyses an item now
- **THEN** the immediate analysis is recorded with these tokens and their cost

#### Scenario: A cut response is paid
- **GIVEN** a response stopped at `max_tokens` whose usage is 1 000 input and 4 000 output tokens
- **WHEN** the user analyses an item now
- **THEN** the immediate analysis is recorded with these tokens and their cost

### Requirement: « Relancer » puts an item back in the nightly queue
`POST /api/items/{item_id}/retry` SHALL put the user's public `failed` or `analyzed` item back in the nightly queue, `extracted` without batch, and answer `200` with the item; a `failed` item SHALL get `attempts` 0 and no `last_error`, its cut-retry mark kept; an `analyzed` item SHALL keep its fiche until its reanalysis. Nothing SHALL be sent to the AI service (RG-14, RG-35, RG-36).

#### Scenario: A failed item is queued again
- **GIVEN** a public item of the user `failed` with `attempts` 3 and `last_error` `invalid_response`
- **WHEN** the user sends `POST /api/items/{item_id}/retry` for this item, then the nightly pass runs
- **THEN** the answer is `200` with the item `extracted`, `attempts` 0, `last_error` null, a later `updated_at` and a greater `change_seq`, and the nightly batch carries it

#### Scenario: A too long item gets one more try at the doubled cap
- **GIVEN** a public item of the user `failed` with `last_error` `too_long` after a second cut response
- **WHEN** the user queues it again, then the nightly pass runs
- **THEN** the item is `extracted` with `last_error` null, and its nightly request carries an output cap of 8000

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

### Requirement: A private item with a fiche is never queued for a reanalysis
Wherever an item goes back to the nightly queue, a private item that has a fiche SHALL instead go back to `analyzed`, keeping its fiche, with `attempts` 0, no `last_error` and no cut-retry mark: checking Privé prevents any reanalysis (RG-12, RG-14).

#### Scenario: A reanalysis left out of the send goes back to its fiche
- **GIVEN** an `analyzed` public item queued again with « Relancer », submitted by the nightly pass, then checked Privé before the batch is sent
- **WHEN** the pass sends its batch
- **THEN** no request carries the item, and the item is `analyzed`, private, with its fiche

#### Scenario: A rejected reanalysis of an item made private goes back to its fiche
- **GIVEN** an `analyzed` item queued again with « Relancer », whose batch was sent, checked Privé afterwards, and an invalid response of its batch
- **WHEN** the batch is applied
- **THEN** the item is `analyzed`, private, with its fiche, `attempts` 0 and `last_error` null

#### Scenario: A cut immediate reanalysis of an item made private goes back to its fiche
- **GIVEN** an `analyzed` public item whose immediate reanalysis is waiting, checked Privé during the call, and a response stopped at `max_tokens`
- **WHEN** the AI service answers
- **THEN** the item is `analyzed`, private, with its previous fiche, and the next nightly batch does not carry it

### Requirement: Immediate analyses and retries log no item content
An immediate analysis and a « Relancer » SHALL each write one log line with only the user id, item id, outcome class, reason class or error type and HTTP status, tokens, cost and duration; never a title, URL, note, extracted content, image, request or response body, fiche, tag or category name, API error message, validator message, nor the API key (RG-92, ADR-0027).

#### Scenario: Immediate analysis logs carry no content
- **GIVEN** items with distinctive titles, URLs, notes, contents and fiche texts, an API key, and an AI service answering in turn a valid response, an invalid response, and `400` with a distinctive error message
- **WHEN** the user analyses them now and queues one again
- **THEN** no log line contains any of these values nor the API key, and each analysis has one line with its outcome, tokens, cost and duration

## MODIFIED Requirements

### Requirement: Sends are guarded in a fixed order
Before building a user's batch, and after reconciling and following that user's batches, the pass SHALL check in this order, and send nothing and log the reason on the first refusal: an Anthropic API key is configured; the user has no earlier batch whose cost is not recorded (still being sent, in progress, or ended without a cost); the recorded cost of the user's batches and immediate analyses created in the current Paris calendar month is below `MONTHLY_BUDGET_USD` (RG-30, RG-81, RG-90).

#### Scenario: No API key, no send
- **GIVEN** no `ANTHROPIC_API_KEY` and one `extracted` public item
- **WHEN** the pass runs
- **THEN** the AI service receives no call, the item stays `extracted`, and a log line gives the reason `no_api_key`

#### Scenario: A batch without recorded cost blocks the next one
- **GIVEN** a batch of the user in progress, and one new `extracted` public item
- **WHEN** the pass runs
- **THEN** no batch is sent, the item stays `extracted`, and a log line gives the reason `cost_pending`

#### Scenario: An ended batch without cost blocks the next one
- **GIVEN** an ended batch of the user without a recorded cost, and one `extracted` public item
- **WHEN** the pass runs
- **THEN** no batch is sent and a log line gives the reason `cost_pending`

#### Scenario: Budget reached, no send
- **GIVEN** `MONTHLY_BUDGET_USD` 5, ended batches of the user created this Paris month costing 5.00 in total, and one `extracted` public item
- **WHEN** the pass runs
- **THEN** no batch is sent, the item stays `extracted`, and a log line gives the reason `budget_reached`

#### Scenario: Immediate analyses count in the nightly guard
- **GIVEN** `MONTHLY_BUDGET_USD` 5, ended batches of the user created this Paris month costing 3.00, immediate analyses of the user this Paris month costing 2.00, and one `extracted` public item
- **WHEN** the pass runs
- **THEN** no batch is sent and a log line gives the reason `budget_reached`

#### Scenario: Spend below the budget allows the send
- **GIVEN** `MONTHLY_BUDGET_USD` 5 and ended batches of the user created this Paris month costing 4.99
- **WHEN** the pass runs
- **THEN** the batch is sent

#### Scenario: Last month's spend does not count
- **GIVEN** `MONTHLY_BUDGET_USD` 5, an ended batch of the user costing 5.00 created at 23:30 Paris time on 31 January 2027, and one `extracted` public item
- **WHEN** the pass runs on 1 February 2027 at 02:00 Paris time
- **THEN** the batch is sent

#### Scenario: The month follows Paris time
- **GIVEN** `MONTHLY_BUDGET_USD` 5, an ended batch of the user costing 5.00 created at 00:30 Paris time on 1 February 2027 (23:30 UTC on 31 January), and one `extracted` public item
- **WHEN** the pass runs on 2 February 2027 at 02:00 Paris time
- **THEN** no batch is sent and a log line gives the reason `budget_reached`

#### Scenario: Another user's spend does not count
- **GIVEN** `MONTHLY_BUDGET_USD` 5, another user whose batches this month cost 5.00, and one `extracted` public item of the user
- **WHEN** the pass runs
- **THEN** the user's batch is sent and the other user's is not

#### Scenario: A failed send does not block the next night
- **GIVEN** a batch of the user that failed to be sent, and one `extracted` public item
- **WHEN** the pass runs
- **THEN** the batch is sent

#### Scenario: A batch that ended before the pass is applied before the guards
- **GIVEN** a batch of the user in progress that the AI service reports ended with valid results, not yet followed, and one new `extracted` public item
- **WHEN** the nightly pass runs
- **THEN** the results are applied, the batch is ended with its cost, and a new batch is sent with the new item the same night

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
- **THEN** the item is `analyzed` with `attempts` 0, `last_error` null, and its next request would carry the 4000 output cap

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
