## ADDED Requirements

### Requirement: Every answer gives the other categories, the subjects and the question
The tool SHALL ask, in every request, for the ids of the other categories, the subjects and the question to search, each always present and empty when there is nothing to say, the question last. An answer that lacks one of them, or gives it another type, SHALL be rejected whole. What they hold SHALL never reject an answer nor count an attempt: what does not suit is left out, and the log line of the answer SHALL give the number of categories left out, never a name, an id, a subject nor the question (RG-34, RG-35, RG-50, ADR-0006, ADR-0027).

#### Scenario: The tool asks for the three members
- **GIVEN** one `extracted` public link item of the user
- **WHEN** the pass runs
- **THEN** in the input schema of its request, the three members are required, the question is the last member and a string, and none of them carries a length nor a count outside its description

#### Scenario: An answer without subjects is rejected
- **GIVEN** a `submitted` item and a response valid but for its missing subjects
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: An unsuitable value is left out without an attempt
- **GIVEN** a valid response with an unknown id among its other categories, five subjects, and a question of 400 characters
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with `attempts` 0, no other category, its first three subjects and no question

#### Scenario: The log counts and says nothing
- **GIVEN** the same response, whose question and subjects hold the word `zanzibar`
- **WHEN** the batch is applied
- **THEN** the log line of the answer gives 1 category left out, and no log line holds `zanzibar`

#### Scenario: A batch sent before the update goes back to the queue
- **GIVEN** a batch sent with the envelope version 1, and a backend whose envelope version is 2
- **WHEN** the batch ends
- **THEN** its items are `extracted` with their attempts unchanged, and go with the next night

### Requirement: An analysis keeps one to three subjects of the item
A valid answer SHALL replace the subjects of the item with the first three of the answer that are distinct by their normalised name (RG-54), in the order of the answer, those that are empty or over 80 characters left out. They are kept for later: no route of the API, no export and no search SHALL give them (RG-34, RG-54, RG-90, RG-91).

#### Scenario: The subjects are kept in their order
- **GIVEN** a `submitted` item and a valid response with the subjects « Blender » and « rendu 3D »
- **WHEN** the batch is applied
- **THEN** the database holds « Blender » then « rendu 3D » for this item and its user

#### Scenario: The same subject written twice counts once
- **GIVEN** a valid response with the subjects « Évier », « evier », « joint », « silicone » and « cuisine »
- **WHEN** the batch is applied
- **THEN** the item has the subjects « Évier », « joint » and « silicone »

#### Scenario: A reanalysis replaces the subjects
- **GIVEN** an `analyzed` item with the subject « Rome », queued again
- **WHEN** a valid response with the subject « Ostie » is applied
- **THEN** « Ostie » is its only subject

#### Scenario: A valid answer without a subject is kept
- **GIVEN** a valid response with an empty list of subjects
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with `attempts` 0 and no subject

#### Scenario: The subjects are served nowhere
- **GIVEN** an `analyzed` item whose only trace of the word `zanzibar` is a subject
- **WHEN** the user reads the item, syncs, searches for `zanzibar` and asks for the export
- **THEN** no answer and no file holds `zanzibar`

### Requirement: An analysis keeps the question to search, for a link only
A valid answer SHALL replace the question of a link with the one it gives, or with none when it is empty, over 200 characters or holds an address. A note and an image SHALL never have one. A question that holds a number, or a word of three letters or more that is not grammatical, found in the capture note, or in a title that a former analysis wrote, and nowhere in the content, the transcript, the text read on screen nor the name of the site SHALL be dropped, whatever the case, the accents and the usual French plural of the word in each; the title is no such source, since a former analysis may have written it. A question SHALL be dropped too when the capture note is no longer the one that the request held, whatever changed it, and a change of the capture note SHALL clear the question of the item in the same write. This change SHALL send the question nowhere, and no route of the API, no export and no search SHALL give it (RG-12, RG-34, RG-91).

#### Scenario: The question of a link is kept
- **GIVEN** a `submitted` link and a valid response with a question that names its subject
- **WHEN** the batch is applied
- **THEN** the database holds this question for the item

#### Scenario: An empty question clears the former one
- **GIVEN** an `analyzed` link with a question, queued again
- **WHEN** a valid response with an empty question is applied
- **THEN** the item has no question

#### Scenario: A note and an image have no question
- **GIVEN** a `submitted` note and a `submitted` image, whose valid responses each give a question
- **WHEN** the batch is applied
- **THEN** both items are `analyzed` without a question

#### Scenario: A question that repeats the capture note is dropped
- **GIVEN** a link whose capture note says « cadeau pour Camille, 250 € », words its content does not have, and three valid responses whose questions hold in turn `Camille`, `250` and neither
- **WHEN** each is applied
- **THEN** only the third question is kept, and the item is `analyzed` each time

#### Scenario: A word of the note in its other number is dropped
- **GIVEN** a link whose capture note says « offrir des tulipes », words its content does not have, and a valid response whose question holds « tulipe »
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` without a question

#### Scenario: A word of the note that the content has is allowed
- **GIVEN** a link whose content and capture note both hold « Halumi », and a valid response whose question holds « Halumi »
- **WHEN** the batch is applied
- **THEN** the question is kept

#### Scenario: A word of the note that only the title has is dropped
- **GIVEN** an `analyzed` link whose title and capture note both hold « Camille », a word its content does not have, queued again, and a valid response whose question holds « camille »
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` without a question

#### Scenario: A word that only a title of the AI has drops the question
- **GIVEN** a link analysed with the title « Un aspirateur pour Camille », whose capture note was erased since, and a content that says neither
- **WHEN** a reanalysis, in turn in a batch and now, gives a question that holds `Camille`, then one that holds nothing of the title but `aspirateur`, a word of the content
- **THEN** the item is `analyzed` without a question the first time, and with it the second

#### Scenario: A capture note changed during the batch drops the question
- **GIVEN** a `submitted` link sent with the capture note « cadeau pour Camille », then its note erased, or replaced by another
- **WHEN** the batch is applied with a valid response whose question holds `Camille`
- **THEN** the item is `analyzed` without a question

#### Scenario: A capture note changed before the batch leaves drops the question
- **GIVEN** a link whose request is written with the capture note « cadeau pour Camille », then its note erased before the batch is recorded
- **WHEN** the batch is applied with a valid response whose question holds `Camille`
- **THEN** the item is `analyzed` without a question

#### Scenario: A capture note changed during a direct call drops the question
- **GIVEN** a link with the capture note « cadeau pour Camille », analysed now, whose note is erased or replaced during the call
- **WHEN** the answer gives a question that holds `Camille`
- **THEN** the item is `analyzed` without a question

#### Scenario: Changing the capture note clears the question
- **GIVEN** three `analyzed` links with a question
- **WHEN** the user changes the capture note of the first, erases that of the second, and captures the third again with a note
- **THEN** none of the three has a question any more

#### Scenario: A reel is read with its voice and its screen
- **GIVEN** two reels whose capture note holds « Halumi », found in the transcript of the first and in the text read on the screen of the second, and valid responses whose questions hold « Halumi »
- **WHEN** the batch is applied
- **THEN** both questions are kept

### Requirement: The second pass changes neither the filing, the subjects nor the question
A second pass SHALL keep of its answer the fiche only: the other categories, the subjects and the question of the item stay those of its first answer, whatever the second one gives. Its message SHALL carry the type and the category corrected by hand like the first (RG-39, RG-50, RG-60).

#### Scenario: A second answer changes only the fiche
- **GIVEN** an item filed in « Cuisine » and « Plantes » with a subject and a question, whose fiche lacks a figure of its content
- **WHEN** the second pass answers a complete fiche with no other category, another subject and another question
- **THEN** the item has the new fiche, and the categories, the subject and the question of the first answer

#### Scenario: The corrected type goes with the second pass
- **GIVEN** an item whose type was corrected to `recipe`, whose fiche lacks a figure
- **WHEN** the second pass is sent
- **THEN** its message holds the line `type_choisi: recipe`

### Requirement: An empty member that says nothing is removed from a response
A member of a response that its schema does not name and whose value is `null`, `""`, `[]` or `{}` SHALL be removed, at any depth, before the schema validation and from the stored fiche. The fiche SHALL be judged by the schema of its own template. An unknown member with any other value SHALL still reject the whole response, unless it stands at the root of the fiche or beside it, and repeats it (« An unknown member that repeats the fiche is removed ») or becomes a free section. The type and the category each have two forms, an existing one (`key`, `id`) or a proposal (`proposed`): when the member of one form holds a value and that of the other is `null`, `""`, `[]` or `{}`, the empty one SHALL be removed and counted in the same way; an object with two filled forms, or with none, SHALL still reject the response. A repeated member SHALL always reject the whole response (RG-35, ADR-0006).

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

#### Scenario: The other form of the type or of the category, empty, is removed
- **GIVEN** a response whose type is `{"proposed": null, "key": "tip"}` and whose category is `{"id": 5, "proposed": null}`
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with `attempts` 0, with the type `tip` and the category 5, and two removed members are counted

#### Scenario: An empty key beside a proposal is removed
- **GIVEN** a response whose type is `{"key": "", "proposed": …}` with a valid proposal, and a `generic` fiche
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with `attempts` 0, with the proposed type

#### Scenario: A type or a category without a filled form rejects the response
- **GIVEN** a response whose type is `{"proposed": null}`, and another whose category is `{"id": null, "proposed": null}`
- **WHEN** the batch is applied
- **THEN** both items are `extracted` with one more attempt and nothing written

#### Scenario: Two filled forms reject the response
- **GIVEN** a response whose category is `{"id": 5, "proposed": …}` with a valid proposal
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: The search text keeps the order of the response
- **GIVEN** a response whose `generic` fiche holds its key points before its summary, and a member `"_": null`
- **WHEN** the batch is applied
- **THEN** the item's search text holds the key points before the summary

## REMOVED Requirements

### Requirement: An unknown empty member is removed from a response
**Reason**: the empty other form of the type or of the category, known to the schema, is now removed too (RG-35, decided by Ghislain on 2026-12-23): the scenario « An empty alternative of the category rejects the response » no longer holds.
**Migration**: replaced by « An empty member that says nothing is removed from a response », which keeps every other scenario. Nothing stored changes.

## MODIFIED Requirements

### Requirement: The item message describes the item by its form
The user message SHALL start with an `<element>` block of `key: value` lines in the order `forme`, `url`, `site`, `titre_original`, `extraction`, `contenu_tronqué`, `type_choisi`, `catégorie_choisie`, `note_de_capture`, leaving out every absent field. `type_choisi` SHALL be the key of the type and `catégorie_choisie` the id of the main category, each only when the user corrected this field by hand; an item sent back to À trier SHALL have no `catégorie_choisie`. A link SHALL add its extracted content in a `<contenu>` block when it has one, then, for a reel, its transcript in a `<transcription>` block when it has one, in the message of a second pass too; a note SHALL put its text in `<contenu>` and carry no `note_de_capture`; an image SHALL follow the `<element>` block with its image. `extraction` SHALL read `complète`, `repli sur les métadonnées` or `aucune` (RG-03, RG-23, RG-24, RG-26, RG-60, RG-106).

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

### Requirement: A valid response is written to the item
A response that passes the validation SHALL set the item `analyzed` with its type, main category, other categories, subjects, question, tags, title, fiche, language, freshness, content flag and issue, the model, prompt version and envelope version of its batch, the version of its fiche schema, its search text, `analyzed_at`, a later `updated_at` and a greater `change_seq`, and SHALL reset `attempts`, `last_error` and the cut-retry flag. When the item already had a fiche, its reading position SHALL be set to 0, its read status unchanged (RG-34, RG-37, RG-50, RG-62, RG-64, ADR-0007, ADR-0035).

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

### Requirement: A response is validated in a fixed order and rejected whole
A `succeeded` request SHALL be validated in this order, the first failure rejecting the whole response: stop reason `tool_use`; exactly one call to `classify_item`; no repeated member; tags normalised, at least 2 distinct; the envelope schema, once the unknown empty members and the empty other form of the type or of the category are removed and the empty strings that stand for an unknown value are null; the fiche template consistent with the type, `generic` for one without a template of its own and for a proposed or merged one, or, when the type was corrected by hand, consistent with that type whatever type the answer names; the type exists, or was merged into a live one (RG-57, RG-72), and the category is a live one of the user or was merged into one (RG-74). A rejected response SHALL write nothing and count one attempt (RG-35, RG-57, RG-58, RG-60, ADR-0006).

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

#### Scenario: A fiche in another format than the corrected type is rejected
- **GIVEN** a `submitted` public item whose type was corrected to `recipe`, and two responses, one choosing `tip` with a `tip` fiche, one choosing `recipe` with a `generic` fiche
- **WHEN** each is applied
- **THEN** the item is `extracted` with one more attempt each time, keeps the type `recipe`, and nothing is written

#### Scenario: A fiche in the format of the corrected type is kept whatever the type named
- **GIVEN** a `submitted` item whose type was corrected to `recipe`, and a valid response choosing `tip` with a `recipe` fiche
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with the type `recipe` and this fiche

#### Scenario: A type without a template of its own asks for a generic fiche
- **GIVEN** the created type `podcast`, and two responses choosing it, one with a `tip` fiche, one with a `generic` fiche
- **WHEN** the batch is applied
- **THEN** the first item is `extracted` with one more attempt, the second is `analyzed` with the type `podcast`

### Requirement: An item changed during the call keeps the result
The result of the first call of an immediate analysis SHALL be written whatever happened to the item during the call, except its deletion or a type corrected to one of another format: an item checked Privé keeps the result, a field corrected by hand is kept, an item queued again is analysed by the call. An answer whose fiche is not in the format of the type corrected during the call SHALL be rejected, then asked again at once with that type; when the item was also made private, it SHALL be kept as it is, since nothing can be asked again. An item deleted during the call SHALL get nothing written and answer `404`, the call's cost still recorded (RG-12, RG-14, RG-35, RG-60, RG-61, RG-79).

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

#### Scenario: A type corrected during the call gets its own format
- **GIVEN** an `extracted` public item whose type is corrected to `recipe` after its call was sent, and a valid response choosing `tip` with a `tip` fiche
- **WHEN** the AI service answers, then answers a `recipe` fiche to the second request
- **THEN** the second request holds `type_choisi: recipe`, and the item is `analyzed` with the type `recipe`, its `recipe` fiche and `attempts` 0

#### Scenario: A private item keeps a fiche of another format
- **GIVEN** the same item, corrected to `recipe` and checked Privé after its call was sent
- **WHEN** the AI service answers a `tip` fiche
- **THEN** the item is `analyzed`, private, of the type `recipe`, with the `tip` fiche, and the AI service received exactly one call

### Requirement: A reanalysis keeps what the user set
A reanalysis, immediate or nightly, SHALL replace the fiche, written in the format of the type when it was corrected by hand, and leave untouched every field listed as corrected by hand, the annotations, the capture note, the pin and the read status, and SHALL set the reading position to 0 (RG-60, RG-61, RG-62).

#### Scenario: An immediate reanalysis keeps the user's fields
- **GIVEN** an `analyzed` public item whose category and tags were corrected by hand, with annotations, a capture note, pinned, read status `in_progress` and reading position 0.6, and a valid response choosing another category and the tags `alpha` and `beta`
- **WHEN** the user analyses it now
- **THEN** the item has the new fiche, the same category, tags, annotations, capture note, pin and read status, and reading position 0

#### Scenario: A nightly reanalysis keeps the user's fields
- **GIVEN** an `analyzed` public item with tags corrected by hand, pinned, read status `read` and reading position 1, queued again with « Relancer », and a valid response of its batch
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with the new fiche, the same tags, pin and read status, and reading position 0

#### Scenario: A reanalysis after a change of type gives the new format
- **GIVEN** an `analyzed` public item with a `tip` fiche, whose type the user then corrects to `recipe`
- **WHEN** the user analyses it now, and the AI service answers a `recipe` fiche
- **THEN** the item has the type `recipe` and the `recipe` fiche

### Requirement: An answer naming a merged type is filed under its target
A valid answer, of a batch or immediate, that chooses or proposes the key of a merged type whose tombstone is not purged SHALL file the item under the live type its merges end at, with its `generic` fiche, without an attempt counted and without queueing it. A type corrected by hand is kept, and asks for a fiche in its own format (RG-35, RG-57, RG-60, RG-61, RG-63, RG-72).

#### Scenario: A line of a batch choosing a merged type is filed under the target
- **GIVEN** a `submitted` item of the proposed type `podcast`, `podcast` merged into `resource` after the batch left, and a valid response choosing `podcast` with a `generic` fiche
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with the type `resource`, the new `generic` fiche, `attempts` 0 and an empty `user_edited`, and it is not queued

#### Scenario: An immediate answer choosing a merged type is filed under the target
- **GIVEN** an `extracted` public item, `podcast` merged into `resource` after its call was sent, and a valid response choosing `podcast` with a `generic` fiche
- **WHEN** the AI service answers
- **THEN** the answer is `200` with the item `analyzed`, of the type `resource`, with its `generic` fiche

#### Scenario: Successive type merges are followed
- **GIVEN** `podcast` merged into the proposed `audio`, then `audio` into `resource`, and a valid response choosing `podcast`
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with the type `resource`

#### Scenario: A purged merged type is rejected when chosen
- **GIVEN** `podcast` merged into `resource` 31 days ago and purged, and a valid response choosing `podcast`
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: A merged type is followed past 30 days until its tombstone is purged
- **GIVEN** `podcast` merged into `resource` 31 days ago, the purge not run since, and a valid response choosing `podcast`
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with the type `resource` and `attempts` 0

#### Scenario: A corrected type is kept when the answer names a merged type
- **GIVEN** a `submitted` item whose type was corrected to `tip`, `podcast` merged into `resource`, and a valid response choosing `podcast` with a `generic` fiche
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt, keeps the type `tip`, and its next request holds `type_choisi: tip`

#### Scenario: A corrected type without a template takes the generic fiche of a merged type
- **GIVEN** a `submitted` item whose type was corrected to the created type `radio`, `podcast` merged into `resource`, and a valid response choosing `podcast` with a `generic` fiche
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with the new fiche and the type `radio`

#### Scenario: A private item keeps the result naming a merged type
- **GIVEN** a `submitted` item checked Privé after its batch left, `podcast` merged into `resource`, and a valid response choosing `podcast`
- **WHEN** the batch is applied
- **THEN** the item is `analyzed`, private, with the type `resource` and the new fiche, and it is not queued

### Requirement: A fiche may end with free sections
A `tutorial`, `tip`, `recipe`, `place`, `resource` or `note` fiche SHALL be accepted with or without `extra_sections`, a list of sections (a heading, a text and optional code blocks) of any length, and SHALL be stored, returned by the API and found by the search with them. A section that breaks the form of a section SHALL reject the whole response (RG-35, RG-41, RG-103, ADR-0006, ADR-0007).

#### Scenario: Free sections are stored with the fiche
- **GIVEN** a `submitted` item and a valid `resource` response whose `extra_sections` holds « Compatibilité » with « Java 21 minimum » and « Configuration » with a code block `outil.max-keys=10000`
- **WHEN** the batch is applied and the user reads the item
- **THEN** the item is `analyzed` with `schema_version` 2, and its fiche holds both sections in their order, the code byte for byte

#### Scenario: A free section is found by the search
- **GIVEN** an item whose `recipe` fiche holds « jurançon » in the text of a free section only
- **WHEN** the user searches for « jurancon »
- **THEN** the item is in the results

#### Scenario: A response without free sections is valid
- **GIVEN** a batch sent before the free sections existed, and a valid `tip` response without `extra_sections`
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with `attempts` 0, and its fiche has no member `extra_sections`

#### Scenario: A fiche stored before the free sections is still served
- **GIVEN** an item analysed with `schema_version` 1 and a `place` fiche without `extra_sections`
- **WHEN** the user reads the item
- **THEN** the answer is `200` with the stored fiche unchanged and `schema_version` 1

#### Scenario: A free section without text rejects the response
- **GIVEN** a response valid but for a free section that has a heading and no `body`
- **WHEN** the batch is applied
- **THEN** the item is `extracted` with one more attempt and nothing written

#### Scenario: A fiche keeps every free section
- **GIVEN** a `submitted` item and a valid `resource` response with nine free sections, one per subject
- **WHEN** the batch is applied and the user reads the item
- **THEN** the fiche holds the nine sections in their order

### Requirement: A useful member in the wrong place becomes a free section
A filled unknown member at the root of a fiche, beside the fiche, or after a fiche written as text, that does not repeat the fiche SHALL become a free section at the end of `extra_sections`, its text kept word for word, when the type of the fiche has free sections, the member is in the table of the headings, whose names are all members of a fiche type, and its value is a text, a list of texts or a list of sections (heading, text, optional code). A text or a list of texts SHALL be one section under the French heading of the table, one text a line; a list of sections SHALL keep its own headings. All such members SHALL move, in the order of the answer, those beside the fiche last, or none: an answer SHALL be rejected when one of them has another name or another shape, holds a single word, or would give the fiche a heading over 120 characters or twice the same heading. The result SHALL go through the validation, the removal of unknown links, the check against the source and the second pass as any fiche. The log line of the answer SHALL count the moved members in `moved_members`, never their names nor their content (RG-35, RG-41, RG-92, RG-103, ADR-0006, ADR-0027).

#### Scenario: Key points borrowed by a resource become a free section
- **GIVEN** a valid `resource` answer whose fiche also holds `"key_points"`, two texts of which one has a figure found nowhere else in it
- **WHEN** the user analyses the item now
- **THEN** the item is `analyzed` with a last free section « Points clés » that holds both texts, one a line, the search finds them, the AI service received exactly one call, and the log line gives `moved_members` 1 without a word of them

#### Scenario: A member written beside the fiche or after its text moves too
- **GIVEN** the same `"key_points"`, in turn beside `fiche` and after the fiche object in a `fiche` written as text
- **WHEN** the user analyses the item now
- **THEN** the item is `analyzed` with the same fiche

#### Scenario: A moved fact is held by the fiche
- **GIVEN** a link whose content holds a figure that only the moved `"key_points"` hold
- **WHEN** the user analyses it now
- **THEN** the AI service received exactly one call

#### Scenario: A member that cannot be a free section rejects the answer
- **GIVEN** in turn a `resource` answer whose fiche also holds a name that no type knows, `"key_points"` as an object, and `"key_points"` beside a section « Points clés »
- **WHEN** the user analyses the item now
- **THEN** the answer counts an attempt and is asked again

#### Scenario: A moved member may be the fifth section
- **GIVEN** a valid `resource` answer with four free sections, whose fiche also holds `"key_points"` with a figure found nowhere else in it
- **WHEN** the user analyses the item now
- **THEN** the item is `analyzed` with five free sections, the last « Points clés »
