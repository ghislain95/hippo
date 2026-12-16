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

### Requirement: An unknown member that repeats the fiche is removed
An unknown member at the root of a fiche, or beside the fiche in the answer, SHALL be removed before the validation, whatever its value, when it repeats the fiche: each number, in figures or in letters, and each code-like word it holds is also in the rest of the fiche or in the title, each address, each e-mail address and each code block also in the rest of the fiche, and, in each of its sentences, at most one significant word in seven is found in neither. A sentence that holds a negation SHALL repeat the fiche only when the fiche or the title has the same whole sentence, its case, accents, apostrophes and punctuation aside. What letters do not tell (`S3`, `C++`, `US`, `½`), and a sentence without any significant word, SHALL be there as written, as whole words. A member whose name says that it is a placeholder (`dummy`, `placeholder`) and whose whole value is one (`ignore`, `none`, `x`) SHALL be removed too, and a member of the fiche that has the name and the value of a member of the envelope. A true or a false, and an answer with more than 20 unknown filled members, SHALL repeat nothing. Otherwise the answer SHALL be rejected, unless the member becomes a free section (« A useful member in the wrong place becomes a free section »). The rest of the fiche SHALL be the members that the schema of its type names. A member that this schema names, written beside the fiche, SHALL be removed when the fiche holds it with the same JSON value, nothing folded; filled with another value, or lacking in the fiche, it SHALL reject the answer, as an unknown filled member elsewhere SHALL (RG-35, RG-41).

#### Scenario: A summary borrowed by a recipe is removed
- **GIVEN** a valid `recipe` answer whose fiche also holds `"summary"`, a text whose figures and words are in the fiche
- **WHEN** the user analyses the item now
- **THEN** the item is `analyzed` with the fiche without `summary`, and the AI service received exactly one call

#### Scenario: An unknown member that holds a new fact rejects the answer
- **GIVEN** a valid `resource` answer whose fiche also holds `"remarks"`, a name that no type knows, with a figure found nowhere else in it
- **WHEN** the user analyses the item now
- **THEN** the answer counts an attempt and is asked again

#### Scenario: An unknown member that holds new words rejects the answer
- **GIVEN** in turn a valid `tip` answer whose fiche also holds `"remarks": ["Ne jamais mélanger avec de la javel."]`, a misspelt `"extra_section"`, `"commands": ["git reset HEAD", "make deploy"]`, `"note": "Attendre quarante minutes."` and `"address": "place du Marché, Lille"`, none of it in the fiche
- **WHEN** the user analyses the item now
- **THEN** the answer counts an attempt and is asked again

#### Scenario: A new negation is no repeat
- **GIVEN** a valid `tip` answer that says « Verser la javel dans le bac. » and, elsewhere, « Ce n'est pas long. », whose fiche also holds `"remarks": ["Ne pas verser la javel dans le tambour."]`
- **WHEN** the user analyses the item now
- **THEN** the answer counts an attempt and is asked again

#### Scenario: A value that its letters do not tell rejects the answer
- **GIVEN** in turn a valid `tip` answer whose fiche also holds `"size": "A4"`, `"tool": "C++"` and `"allergens": "none"`, none of them in the fiche
- **WHEN** the user analyses the item now
- **THEN** the answer counts an attempt and is asked again

#### Scenario: An unknown member that holds a new address rejects the answer
- **GIVEN** a valid `tech_article` answer whose fiche also holds `"url"` with an address, or `"summary"` with one written without `https://`, found nowhere else in the fiche
- **WHEN** the user analyses the item now
- **THEN** the answer counts an attempt and is asked again

#### Scenario: An unknown member that holds new code rejects the answer
- **GIVEN** a valid `tip` answer whose fiche also holds `"queries"`, a name that no type knows, with the code block `SELECT id FROM jobs`, found in no code block of the fiche
- **WHEN** the user analyses the item now
- **THEN** the answer counts an attempt and is asked again

#### Scenario: A filled unknown member inside a section rejects the answer
- **GIVEN** a valid `tech_article` answer, one section of which holds `"versions"` with a value found elsewhere in the fiche
- **WHEN** the user analyses the item now
- **THEN** the answer counts an attempt and is asked again

#### Scenario: An unknown member of the envelope that adds nothing is removed
- **GIVEN** a valid answer with the member `"category_dummy": "ignore"` beside `fiche`
- **WHEN** the user analyses the item now
- **THEN** the item is `analyzed`, the AI service received exactly one call, and no log line holds the name nor the value of the member

#### Scenario: An unknown member of the envelope that holds a new fact rejects the answer
- **GIVEN** a valid `tech_article` answer with the member `"summary"` beside `fiche`, whose text holds a figure found neither in the fiche nor in the title
- **WHEN** the user analyses the item now
- **THEN** the answer counts an attempt and is asked again

### Requirement: A useful member in the wrong place becomes a free section
A filled unknown member at the root of a fiche, beside the fiche, or after a fiche written as text, that does not repeat the fiche SHALL become a free section at the end of `extra_sections`, its text kept word for word, when the type of the fiche has free sections, the member is in the table of the headings, whose names are all members of a fiche type, and its value is a text, a list of texts or a list of sections (heading, text, optional code). A text or a list of texts SHALL be one section under the French heading of the table, one text a line; a list of sections SHALL keep its own headings. All such members SHALL move, in the order of the answer, those beside the fiche last, or none: an answer SHALL be rejected when one of them has another name or another shape, holds a single word, or would give the fiche more than four free sections, a heading over 120 characters or twice the same heading. The result SHALL go through the validation, the removal of unknown links, the check against the source and the second pass as any fiche. The log line of the answer SHALL count the moved members in `moved_members`, never their names nor their content (RG-35, RG-41, RG-92, RG-103, ADR-0006, ADR-0027).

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
- **GIVEN** in turn a `resource` answer whose fiche also holds a name that no type knows, `"key_points"` as an object, `"key_points"` beside four free sections, and `"key_points"` beside a section « Points clés »
- **WHEN** the user analyses the item now
- **THEN** the answer counts an attempt and is asked again

### Requirement: A fiche written as text is read
A `fiche` written as a string that starts with one complete JSON object SHALL be read as that object, before the validation, when nothing follows it but the rest of an object, each member of which is empty, or has the name and the value of a member of the envelope, or has the name of a member that the envelope lacks, or has another name and repeats the fiche, or becomes a free section, as an unknown member does. A member that the envelope lacks SHALL take its place there. A member that the object holds already SHALL be left out when it has the same JSON value, nothing folded. The same member with another value, a member twice in the object or twice after it, a member of the envelope with another value, a filled member of the fiche's own type that the object lacks, and any other text SHALL leave the string, which rejects the answer. The stored fiche SHALL be the object, the members left out after it counted among the removed ones and the moved ones apart, and the log line of the answer SHALL count the fiche read as text in `fiche_as_text`, never its content (RG-35, RG-92, ADR-0006, ADR-0027).

#### Scenario: A fiche written as text is stored as an object
- **GIVEN** a valid `resource` answer whose `fiche` is a string: the fiche object, then `, "practical_info": [], "best_time": "", "maps_query": ""}`
- **WHEN** the user analyses the item now
- **THEN** the item is `analyzed` with the fiche object alone, the AI service received exactly one call, and its log line gives `fiche_as_text` 1 and `removed_members` 3, and holds nothing of the text

#### Scenario: The members of the envelope repeated after the fiche are left out
- **GIVEN** a valid `resource` answer whose `fiche` is a string: the fiche object, then `"content_ok"`, `"freshness"` and `"language"` with the values of the envelope, and an empty member
- **WHEN** the batch is applied
- **THEN** the item is `analyzed` with the fiche object alone, and the line of the batch counts one fiche read as text

#### Scenario: The members of the envelope written after the fiche take their place
- **GIVEN** a valid `resource` answer without `language`, `freshness`, `content_ok` nor `content_issue`, whose `fiche` is a string: the fiche object, then these four members
- **WHEN** the user analyses the item now
- **THEN** the item is `analyzed` with the fiche object and the values of these four members, the AI service received exactly one call, and no removed member is logged

#### Scenario: A member of the envelope with another value rejects the answer
- **GIVEN** an answer with `content_ok` true whose `fiche` is a string: a valid fiche object, then `, "content_ok": false}`
- **WHEN** the user analyses the item now
- **THEN** the answer counts an attempt and is asked again

#### Scenario: A second copy of a member of the fiche is left out
- **GIVEN** a valid `resource` answer whose fiche holds `when_to_use`, written a second time with the same value, in turn after a `fiche` written as text and beside `fiche`
- **WHEN** the user analyses the item now
- **THEN** the item is `analyzed` with the fiche alone, and the AI service received exactly one call

#### Scenario: A second copy with another value rejects the answer
- **GIVEN** a `resource` answer whose `fiche` is a string: a valid fiche object that holds `when_to_use`, then `when_to_use` with another text
- **WHEN** the user analyses the item now
- **THEN** the answer counts an attempt and is asked again

#### Scenario: A member of the fiche written only outside it rejects the answer
- **GIVEN** a `resource` answer whose `fiche` is a string: a valid fiche object whose `when_to_use` is null, then `when_to_use` with a text
- **WHEN** the user analyses the item now
- **THEN** the answer counts an attempt and is asked again

#### Scenario: A new fact after a fiche written as text rejects the answer
- **GIVEN** an answer whose `fiche` is a string: a valid fiche object, then a member that no type knows, with a figure found nowhere in it
- **WHEN** the user analyses the item now
- **THEN** the answer counts an attempt and is asked again

#### Scenario: A broken fiche text rejects the answer
- **GIVEN** in turn an answer whose `fiche` is a string that is a cut object, an object broken inside one of its sections, an object followed by a sentence, and an object that holds a member twice
- **WHEN** the user analyses the item now
- **THEN** the answer counts an attempt and is asked again

## MODIFIED Requirements

### Requirement: Each request follows the prompt contract
Each request SHALL carry the item id as `custom_id`, the configured model, the `classify_item` tool with the wire schema as its input schema, offered and not forced, then a system made of the fixed part of the prompt and the référentiel, with a cache point after the référentiel, adaptive thinking whose text is not asked for, at the effort `medium`, then one user message for the item. The output cap SHALL be 12000 tokens, 6000 of them for the thinking, or 18000 for an item whose cut response was already retried once. A model that refuses adaptive thinking SHALL get the forced tool, no thinking, and the caps 6000 and 12000. The référentiel SHALL be identical in every request of a batch. The wire schema SHALL be derived from the bundled schema: the same members, written in the order of their `required` list and required alike, with two exceptions: a member a fiche may lack, its free sections, is required, last; a list that another object may lack and would end on, the `code` of a section or of a step, is required, before its last member. The type of a choice between objects (`fiche`, `type`, `category`) SHALL be said beside its branches; a string or null SHALL be a string, empty when unknown; the lengths, counts and bounds SHALL be said in the descriptions (RG-34, RG-36, RG-52, RG-103, ADR-0005, ADR-0006, ADR-0043).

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

### Requirement: An unknown empty member is removed from a response
A member of a response that its schema does not name and whose value is `null`, `""`, `[]` or `{}` SHALL be removed, at any depth, before the schema validation and from the stored fiche. The fiche SHALL be judged by the schema of its own template. An unknown member with any other value SHALL still reject the whole response, unless it stands at the root of the fiche or beside it, and repeats it (« An unknown member that repeats the fiche is removed ») or becomes a free section. A repeated member SHALL always reject the whole response (RG-35, ADR-0006).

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

## REMOVED Requirements

### Requirement: A fiche is checked against its source without AI
**Reason**: replaced by « A fiche is checked against its source »: its scenario « A resource fiche gets no second pass » no longer holds, since a `resource` fiche now has a place for the facts it lost (RG-39, RG-103).
**Migration**: none; the other scenarios are kept word for word under the new requirement.
