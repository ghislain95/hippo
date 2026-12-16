## ADDED Requirements

### Requirement: A fiche may end with free sections
A `tutorial`, `tip`, `recipe`, `place`, `resource` or `note` fiche SHALL be accepted with or without `extra_sections`, a list of sections (a heading, a text and optional code blocks), and SHALL be stored, returned by the API and found by the search with them. A section that breaks the form of a section SHALL reject the whole response (RG-35, RG-41, RG-103, ADR-0006, ADR-0007).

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

### Requirement: An empty list of free sections is not stored
An `extra_sections` member whose value is `null`, `""`, `[]` or `{}` SHALL be removed from the fiche before the schema validation, the other members keeping their order, and SHALL NOT be counted among the removed unknown members; every other empty list of the template SHALL be kept (RG-35, RG-42, RG-103).

#### Scenario: An empty list leaves no member
- **GIVEN** a `submitted` item and a valid `tip` response with `"warnings": []` and `"extra_sections": []`
- **WHEN** the batch is applied
- **THEN** the item is `analyzed`, its fiche has `"warnings": []` and no member `extra_sections`, and no removed member is logged

#### Scenario: A null list of free sections does not reject the response
- **GIVEN** a `submitted` item and a `note` response valid but for `"extra_sections": null`
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with `attempts` 0, and its fiche has no member `extra_sections`

### Requirement: A resource fiche gets its second pass
The check and the second pass SHALL apply to a `resource` fiche as to the others, with the same last checks of the privacy and of the budget, and a fact added in a free section SHALL count as held (RG-12, RG-39, RG-81, RG-103).

#### Scenario: A second pass adds the lost versions of a resource
- **GIVEN** an `extracted` public link whose content holds « Java 21 » and `outil.max-keys`, a first `resource` response that lacks both, and a second response with the same fiche plus a free section that holds them
- **WHEN** the user analyses it now
- **THEN** the item has the second fiche, the second call carried both passages, and the AI service received exactly two calls

#### Scenario: A second answer that drops a free section is dropped
- **GIVEN** a first `resource` fiche with two free sections that lacks a version, and a valid second response that holds the version and only one of the two sections
- **WHEN** the user analyses the item now
- **THEN** the item keeps the first fiche

#### Scenario: A resource made private is not sent again
- **GIVEN** an item whose `resource` fiche lacks a version, checked Privé between its first write and its second pass
- **WHEN** the second pass is about to start
- **THEN** the AI service receives no second call, and the item keeps its first fiche

#### Scenario: A resource gets no second pass once the budget is reached
- **GIVEN** an item whose `resource` fiche lacks a version, and a first call that brings the month's spend to the budget
- **WHEN** the user analyses it now
- **THEN** the answer is `200` with the first fiche, and the AI service received exactly one call

### Requirement: A fiche is checked against its source
Once a response with `content_ok` true is written for a link or a note, the backend SHALL look, without AI, in the stored title and fiche for each number and each code-like word (option of one or two dashes, dotted name, snake_case name, `KEY=value`) of the source: the extracted content of a link, the text of a note. A fact found in none of them is missing, except in a passage that is only a date, a reading time, a rating, a count (the branches, tags, releases, stars, forks, watchers and contributors of a code repository included) or the shares of the languages of a repository, or in a sentence that starts with a label of other pages (« À lire aussi », « Voir aussi : », “Related:”) and holds no code-like word (RG-39, RG-41).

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

## MODIFIED Requirements

### Requirement: Each request follows the prompt contract
Each request SHALL carry the item id as `custom_id`, the configured model, the `classify_item` tool with the wire schema as its input schema, offered and not forced, then a system made of the fixed part of the prompt and the référentiel, with a cache point after the référentiel, adaptive thinking whose text is not asked for, at the effort `medium`, then one user message for the item. The output cap SHALL be 12000 tokens, 6000 of them for the thinking, or 18000 for an item whose cut response was already retried once. A model that refuses adaptive thinking SHALL get the forced tool, no thinking, and the caps 6000 and 12000. The référentiel SHALL be identical in every request of a batch. The wire schema SHALL be derived from the bundled schema: the same members, required alike, written in the order of their `required` list, except that a member a fiche may lack, its free sections, is always written, last; a string or null as a string, empty when unknown; the lengths, counts and bounds said in the descriptions (RG-34, RG-36, RG-52, RG-103, ADR-0005, ADR-0006, ADR-0043).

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

#### Scenario: The tool asks for the free sections last
- **GIVEN** one `extracted` public link item of the user
- **WHEN** the pass runs
- **THEN** in the input schema of its request, `extra_sections` is the last member and a required one of the `tutorial`, `tip`, `recipe`, `place`, `resource` and `note` fiches, and neither the `tech_article` nor the `generic` fiche has it

### Requirement: A valid response is written to the item
A response that passes the validation SHALL set the item `analyzed` with its type, category, tags, title, fiche, language, freshness, content flag and issue, the model, prompt version and envelope version of its batch, the version of its fiche schema, its search text, `analyzed_at`, a later `updated_at` and a greater `change_seq`, and SHALL reset `attempts`, `last_error` and the cut-retry flag. When the item already had a fiche, its reading position SHALL be set to 0, its read status unchanged (RG-34, RG-37, RG-62, RG-64, ADR-0007, ADR-0035).

#### Scenario: A valid response analyses the item
- **GIVEN** a `submitted` public item and a valid response choosing the type `tip`, an existing category, two tags, a title, a `tip` fiche, language `en`, freshness `timeless`, `content_ok` true
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with these values, `schema_version` 2, `analyzed_at` set, a later `updated_at` and a greater `change_seq`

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

## REMOVED Requirements

### Requirement: A fiche is checked against its source without AI
**Reason**: replaced by « A fiche is checked against its source »: its scenario « A resource fiche gets no second pass » no longer holds, since a `resource` fiche now has a place for the facts it lost (RG-39, RG-103).
**Migration**: none; the other scenarios are kept word for word under the new requirement.
