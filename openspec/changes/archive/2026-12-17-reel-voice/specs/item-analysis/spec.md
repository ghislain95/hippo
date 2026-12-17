# Delta for item-analysis

## MODIFIED Requirements

### Requirement: Sends are guarded in a fixed order
Before building a user's batch, and after reconciling and following that user's batches, the pass SHALL check in this order, and send nothing and log the reason on the first refusal: an Anthropic API key is configured; the user has no earlier batch whose cost is not recorded (still being sent, in progress, or ended without a cost); the recorded cost of the user's batches, immediate analyses, transcriptions of reels and calls of the editions created in the current Paris calendar month is below `MONTHLY_BUDGET_USD`. That cost SHALL be read again once the reels of the night are listened to (RG-30, RG-81, RG-90, RG-106).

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

#### Scenario: The calls of the editions count in the nightly guard
- **GIVEN** `MONTHLY_BUDGET_USD` 5, ended batches of the user created this Paris month costing 4.50, calls of the editions of the user this Paris month costing 0.50, and one `extracted` public item
- **WHEN** the pass runs
- **THEN** no batch is sent and a log line gives the reason `budget_reached`

#### Scenario: A budget reached while the reels are listened to stops the batch
- **GIVEN** an `extracted` public reel, and a call of an edition that brings the month's spend to `MONTHLY_BUDGET_USD` while its voice is transcribed
- **WHEN** the nightly pass runs
- **THEN** no batch is sent, the reel stays `extracted` with its transcript, and a log line gives the reason `budget_reached`

#### Scenario: The transcriptions count in the nightly guard
- **GIVEN** `MONTHLY_BUDGET_USD` 5, ended batches of the user created this Paris month costing 4.50, transcriptions of the user this Paris month costing 0.50, and one `extracted` public item
- **WHEN** the pass runs
- **THEN** no batch is sent and a log line gives the reason `budget_reached`

### Requirement: The item message describes the item by its form
The user message SHALL start with an `<element>` block of `key: value` lines in the order `forme`, `url`, `site`, `titre_original`, `extraction`, `contenu_tronqué`, `note_de_capture`, leaving out every absent field. A link SHALL add its extracted content in a `<contenu>` block when it has one, then, for a reel, its transcript in a `<transcription>` block when it has one, in the message of a second pass too; a note SHALL put its text in `<contenu>` and carry no `note_de_capture`; an image SHALL follow the `<element>` block with its image. `extraction` SHALL read `complète`, `repli sur les métadonnées` or `aucune` (RG-03, RG-23, RG-24, RG-26, RG-106).

#### Scenario: A fully extracted link
- **GIVEN** an `extracted` public link with a site name, a title from its page, extracted content, content not truncated and a capture note
- **WHEN** the pass runs
- **THEN** its message is a single text with `forme: link`, its URL, `site:`, `titre_original:`, `extraction: complète`, `contenu_tronqué: non`, `note_de_capture:`, then the content inside `<contenu>`

#### Scenario: A fallback link without content
- **GIVEN** an `extracted` public link in fallback whose title is still its host name, without content and without capture note
- **WHEN** the pass runs
- **THEN** its `<element>` block has `forme: link`, its URL, `site:`, `extraction: repli sur les métadonnées` and `contenu_tronqué: non`, no `titre_original`, no `note_de_capture`, and the message has no `<contenu>` block

#### Scenario: A truncated content is flagged
- **GIVEN** an `extracted` public link whose content was truncated
- **WHEN** the pass runs
- **THEN** its `<element>` block has `contenu_tronqué: oui`

#### Scenario: Credentials of a URL are not sent
- **GIVEN** an `extracted` public link captured as `https://user:secret@example.com/page`
- **WHEN** the pass runs
- **THEN** its `<element>` block has `url: https://example.com/page` and no request contains `secret`

#### Scenario: A note
- **GIVEN** an `extracted` public note whose text is two lines
- **WHEN** the pass runs
- **THEN** its message has `forme: note` and `extraction: aucune`, no `url`, `site`, `titre_original`, `contenu_tronqué` nor `note_de_capture`, and the two lines inside `<contenu>`

#### Scenario: An image with a capture note
- **GIVEN** an `extracted` public image with a capture note
- **WHEN** the pass runs
- **THEN** its message is a text block with `forme: image`, `extraction: aucune` and `note_de_capture:`, without `titre_original` nor `<contenu>`, followed by one JPEG image block

#### Scenario: A reel with its transcript
- **GIVEN** an `extracted` public reel with its caption and its transcript
- **WHEN** it is analysed, and its fiche lacks a figure of the transcript
- **THEN** both messages hold the caption inside `<contenu>`, then the transcript inside `<transcription>`, each tag alone on its line

#### Scenario: A reel whose caption was not read
- **GIVEN** an `extracted` public reel in fallback, without content, with its transcript
- **WHEN** it is analysed
- **THEN** its message has no `<contenu>` block and holds the transcript inside `<transcription>`

### Requirement: An item can be analysed now
`POST /api/items/{item_id}/analyze` SHALL analyse the authenticated user's public item whose status is `extracted`, `analyzed` or `failed` by one direct call to the AI service, at the standard price, carrying the request the nightly batch would carry for it, built from the stored content and, for a reel, from its transcript, obtained just before when it has none (`reel-transcription`), then at most one second pass when the fiche lacks a fact of its source, and SHALL answer `200` with the item as the last call left it (RG-33, RG-39, RG-63, RG-64, RG-106, ADR-0005).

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

### Requirement: A private item is never sent by an immediate analysis
An immediate analysis SHALL never send a private item, its id or any of its content, whatever its status, including an item checked Privé while its request is being built: the item is read again just before the call, and a private item answers `409 private-item` with nothing sent, written or recorded, but the transcript and its cost when it was made private while its sound was already with the transcription service (RG-12, RG-106, ADR-0023).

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
Before an immediate analysis is sent, the recorded cost of the user's batches, immediate analyses, transcriptions of reels and calls of the editions created in the current Paris calendar month SHALL be compared to `MONTHLY_BUDGET_USD`; when it is reached, nothing SHALL be sent, the answer SHALL be `409 budget-exceeded` and the refusal logged. A batch whose cost is not recorded yet SHALL NOT block it (RG-81, RG-90, RG-106, ADR-0021).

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

#### Scenario: The calls of the editions count for an immediate analysis
- **GIVEN** `MONTHLY_BUDGET_USD` 5, batches of the user this Paris month costing 4.50, calls of the editions of the user this Paris month costing 0.50, and an `extracted` public item
- **WHEN** the user analyses it now
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:budget-exceeded`

#### Scenario: The transcriptions count for an immediate analysis
- **GIVEN** `MONTHLY_BUDGET_USD` 5, batches of the user this Paris month costing 4.50, transcriptions of the user this Paris month costing 0.50, and an `extracted` public item
- **WHEN** the user analyses it now
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:budget-exceeded`

### Requirement: A direct call without a usable answer changes nothing
The first call of an immediate analysis, when it gets no usable answer, SHALL write nothing on the item, the transcript of a reel read just before and its cost excepted, count no attempt, record no cost of its own and answer `503 analysis-unavailable`: an error status other than `400` `invalid_request_error`, a `400` `invalid_request_error` whose message is about billing, credit or a spend limit (the message is read for this classification only, never kept), no answer within its time bound, a lost connection, or an answer that cannot be read. The call SHALL be sent once, never retried (RG-33, RG-35, RG-106, ADR-0021).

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

### Requirement: A fiche is checked against its source
Once a response with `content_ok` true is written for a link or a note, the backend SHALL look, without AI, in the stored title and fiche for each number and each code-like word (option of one or two dashes, dotted name, snake_case name, `KEY=value`) of the source: the extracted content of a link and the transcript of a reel, the text of a note. A number written in letters in the source, however long, SHALL be held as the number it is. A fact found in none of them is missing, except in a passage that is only a date, a reading time, a rating, a count (the branches, tags, releases, stars, forks, watchers and contributors of a code repository included) or the shares of the languages of a repository, or in a sentence that starts with a label of other pages (« À lire aussi », « Voir aussi : », “Related:”) and holds no code-like word (RG-39, RG-41, RG-106).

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

#### Scenario: The counters of a code repository are not missing
- **GIVEN** a link whose only numbers absent from the fiche are in « 3 branches. 12 tags. », « Releases 12. » and « Languages: Java 97.8 %, Shell 2.2 %. »
- **WHEN** the user analyses it now
- **THEN** the AI service received exactly one call

#### Scenario: A count inside a real sentence is missing
- **GIVEN** a link whose content says « Le plugin accepte 12 tags par image », and a valid response whose fiche does not hold 12
- **WHEN** the user analyses it now
- **THEN** a second call is made with this passage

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

#### Scenario: An image is not checked
- **GIVEN** an image captured with a note that holds a figure, and a valid response whose fiche lacks it
- **WHEN** the user analyses it now
- **THEN** the AI service received exactly one call

#### Scenario: The missing passages are bounded
- **GIVEN** a link whose content holds 60 distinct figures, each in a sentence of 400 characters, and a valid response whose fiche holds none
- **WHEN** the user analyses it now
- **THEN** the second call carries the first 40 passages in the order of the content, each of at most 300 characters and holding its figure

#### Scenario: A figure that is only said is missing
- **GIVEN** a reel whose caption holds no figure, whose transcript says « laisse reposer 25 minutes », and a valid response whose fiche does not hold 25
- **WHEN** the user analyses it now
- **THEN** a second call is made, and its missing passages hold « laisse reposer 25 minutes »

#### Scenario: A number said in words is held by the source
- **GIVEN** a reel whose transcript says « cent quatre-vingts degrés pendant 25 minutes », a first fiche that lacks 25, and a valid second response that holds 25 and « 180 °C »
- **WHEN** the user analyses it now
- **THEN** the item has the second fiche

### Requirement: Links that are not in the source are removed
Before a fiche is written for a link or a note, the backend SHALL remove each structured link whose address is neither in the source, nor in the capture note, nor the item's own address or the root of its site: the entry of a list of links, or the link member set to null. Two addresses that differ only by their scheme, `www.`, a trailing slash, trailing punctuation or percent-encoding SHALL be the same; for the item's own address, so SHALL two that have the same normalised URL (RG-05). An address without a host SHALL be removed. Addresses inside a text or a code block SHALL be kept. The transcript of a reel SHALL give no link: an address that is only said is in no source of links, however it is written (RG-05, RG-37, RG-106).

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

#### Scenario: A spoken address is not a link
- **GIVEN** a reel whose transcript holds « va sur exemple.com », whose caption does not, and a valid response whose fiche names « exemple.com » in a text and links `https://exemple.com`
- **WHEN** the user analyses it now
- **THEN** the stored fiche has no such link, its text still names « exemple.com », and no second call is made

#### Scenario: An address of the caption stays a link when the voice says it too
- **GIVEN** a reel whose caption and transcript both hold « exemple.com », and the same response
- **WHEN** the user analyses it now
- **THEN** the stored fiche has the link

### Requirement: The cost of an item never changes the month's spend
The month's spend SHALL stay the sum of the costs recorded for the batches, the direct calls, the transcriptions of reels and the editions, never of the costs of the items; a direct call or a transcription whose item refuses the cost MUST still count in it (RG-80, RG-81, RG-82, RG-105, RG-106, ADR-0021).

#### Scenario: The month counts each cost once
- **GIVEN** prices of 1 and 5 US dollars per million input and output tokens, and an item analysed this month by a batch that cost 0.001, then by an immediate analysis that cost 0.002
- **WHEN** the user reads the statistics
- **THEN** `month_cost_usd` is `0.003`, while the item has a cost of 3 000 millionths

#### Scenario: A cost the item refuses still counts in the month
- **GIVEN** an item whose writes the store refuses while its second pass waits for the AI service
- **WHEN** the second answer comes
- **THEN** the cost of the second call counts in the month's spend, the item keeps the cost of the first one, and a log line gives the class `item_cost_not_added`

#### Scenario: A transcription its item refuses still counts in the month
- **GIVEN** an item whose writes the store refuses while the transcription service answers
- **WHEN** the answer comes
- **THEN** the real cost of the transcription counts in the month's spend, the item has no transcript, and a log line gives the class `item_cost_not_added`
