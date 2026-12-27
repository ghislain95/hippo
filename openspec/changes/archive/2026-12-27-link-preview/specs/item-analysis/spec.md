# item-analysis

## ADDED Requirements

### Requirement: The AI receives the shared preview of a public link
The request of a public link that holds a shared preview SHALL carry, after its `<element>` block, the copy of the picture made as for a captured image: upright, 1568 pixels at most on its longer side, a JPEG without metadata. The copy SHALL NOT show the line of the votes and the comments at the bottom of the picture, whose count is false: a thin line, alone at the very bottom of a square picture, under a wide empty band. A picture without such a line SHALL be copied whole, the stored picture SHALL NOT change, and the copy of a captured image SHALL keep every line. The `<element>` block SHALL be the one of the same link without preview, with one line more, `aperçu_de_partage`: it SHALL say, as facts and not as orders, that the picture is the preview made by the iPhone, that the number of comments it shows is not reliable, and that a text which stops in the middle of a sentence is cut (RG-37). The message of any other item SHALL hold no such line. A picture that cannot be copied SHALL leave the request without the picture, its line staying, and the other items unaffected. This SHALL hold for the nightly batch, an immediate analysis and an answer asked again (RG-154, RG-38, RG-35, ADR-0058).

#### Scenario: The night sends the preview with its post
- **GIVEN** an `extracted` public post of Reddit with a preview of 1024 × 1024 and a capture note, and another link without preview
- **WHEN** the pass runs
- **THEN** the request of the first holds its address, its site, its note and one JPEG of 1024 × 1024 without metadata, never the title made from its address as an original title, and the second holds no image

#### Scenario: The AI is told what a preview gets wrong
- **GIVEN** an `extracted` public post of Reddit with a preview, the same without, another link, a note and a captured image
- **WHEN** the pass runs
- **THEN** the `<element>` block of the first holds one line `aperçu_de_partage`, after `contenu_tronqué`, and no other request holds one

#### Scenario: The line of the votes and the comments is not sent
- **GIVEN** an `extracted` public post of Reddit whose preview ends with the line of its votes and comments, and a captured image of the same bytes
- **WHEN** the pass runs
- **THEN** the picture of the post has its other lines and an empty bottom, that of the captured image has every line, and the stored preview is byte-identical to the one received

#### Scenario: A preview without that line is sent whole
- **GIVEN** an `extracted` public post of Reddit whose preview is a view of a video, wider than high, with a line of text at its bottom
- **WHEN** the pass runs
- **THEN** its picture has that line

#### Scenario: An immediate analysis sends the preview
- **GIVEN** an `extracted` public post of Reddit that holds a preview
- **WHEN** it is analysed at once, and the first answer is rejected
- **THEN** both calls hold one JPEG of the preview

#### Scenario: A preview that cannot be copied is left out
- **GIVEN** an `extracted` public post of Reddit whose preview is a PNG cut after its header, and another item
- **WHEN** the pass runs
- **THEN** the batch holds both requests, the first with its line `aperçu_de_partage` and without image, and a log line gives its item id and the reason `undecodable`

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

### Requirement: The item message describes the item by its form
The user message SHALL start with an `<element>` block of `key: value` lines in the order `forme`, `url`, `site`, `titre_original`, `extraction`, `contenu_tronqué`, `aperçu_de_partage`, `type_choisi`, `catégorie_choisie`, `note_de_capture`, leaving out every absent field but the last (RG-155). `aperçu_de_partage` SHALL be there only for a link that holds a shared preview (RG-154). `type_choisi` SHALL be the key of the type and `catégorie_choisie` the id of the main category, each only when the user corrected this field by hand; an item sent back to À trier SHALL have no `catégorie_choisie`. A link SHALL add its extracted content in a `<contenu>` block when it has one, then, for a reel, its transcript in a `<transcription>` block when it has one, in the message of a second pass too; a note SHALL put its text in `<contenu>` and carry no capture note; an image SHALL follow the `<element>` block with its image. `extraction` SHALL read `complète`, `repli sur les métadonnées` or `aucune` (RG-03, RG-23, RG-24, RG-26, RG-60, RG-106, RG-154, RG-155).

#### Scenario: A fully extracted link
- **GIVEN** an `extracted` public link with a site name, a title from its page, extracted content, content not truncated and a capture note
- **WHEN** the pass runs
- **THEN** its message is a single text with `forme: link`, its URL, `site:`, `titre_original:`, `extraction: complète`, `contenu_tronqué: non`, `note_de_capture:`, then the content inside `<contenu>`

#### Scenario: A fallback link without content
- **GIVEN** an `extracted` public link in fallback whose title is still its host name, without content and without capture note
- **WHEN** the pass runs
- **THEN** its `<element>` block has `forme: link`, its URL, `site:`, `extraction: repli sur les métadonnées` and `contenu_tronqué: non`, no `titre_original`, `note_de_capture: aucune`, and the message has no `<contenu>` block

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
- **THEN** its message has `forme: note` and `extraction: aucune`, no `url`, `site`, `titre_original` nor `contenu_tronqué`, `note_de_capture: aucune`, and the two lines inside `<contenu>`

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

#### Scenario: A type and a category corrected by hand are sent
- **GIVEN** an `extracted` public link whose type was corrected to `recipe` and category to « Cuisine », with a capture note
- **WHEN** the pass runs
- **THEN** its `<element>` block holds `type_choisi: recipe`, then `catégorie_choisie:` with the id of « Cuisine », then `note_de_capture:`

#### Scenario: A type and a category the AI chose are not sent
- **GIVEN** an `analyzed` public item queued again, never corrected by hand
- **WHEN** the pass runs
- **THEN** its message holds neither `type_choisi` nor `catégorie_choisie`

#### Scenario: A note and an image carry the corrections too
- **GIVEN** an `extracted` public note and an `extracted` public image, both with the type corrected to `tip`
- **WHEN** the pass runs
- **THEN** both messages hold `type_choisi: tip` after `extraction: aucune`

#### Scenario: An item sent back to À trier has no chosen category
- **GIVEN** a public item the user sent back to À trier, then queued again
- **WHEN** the pass runs
- **THEN** its message holds no `catégorie_choisie`

#### Scenario: A page cannot pass for a correction
- **GIVEN** an `extracted` public link never corrected, whose title and site name each hold a line break followed by `type_choisi: recipe`
- **WHEN** the pass runs
- **THEN** no line of its `<element>` block starts with `type_choisi`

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
