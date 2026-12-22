## MODIFIED Requirements

### Requirement: An edit of a type applies its members all or nothing
Editing SHALL apply `name`, `description` and `status` together and answer `200` with the type; an absent member changes nothing, a refused member applies none. A body that changes nothing MUST write nothing. The key of a type never changes (RG-72).

#### Scenario: An active type is renamed
- **WHEN** the user edits `tip` with the name « Astuce rapide »
- **THEN** the answer is `200` with `key` `tip`, the name « Astuce rapide », `active`, and the next référentiel holds the line `tip | Astuce rapide | active | Conseil court et pratique.`

#### Scenario: An edit that changes nothing writes nothing
- **GIVEN** the type `recipe`, whose description the user removed
- **WHEN** the user edits `recipe` with its current name surrounded by spaces, a blank description and the status `active`
- **THEN** the answer is `200` with the type unchanged, and it writes nothing

#### Scenario: A refused member applies none
- **GIVEN** a proposed type `podcast`
- **WHEN** the user edits it with the status `active`, a description and a name of 41 characters
- **THEN** the answer is `400 about:blank` and `podcast` is still `proposed` with its name and without description

### Requirement: A type merge keeps fiches, statuses and corrections
A type merge SHALL leave the fiche, the processing status, the pin, the annotations, the reading status and position, the analysis date and the manual corrections of every item it moves unchanged, MUST NOT queue any item, and lists no item again in the review (RG-60, RG-61, RG-63, RG-70, RG-72).

#### Scenario: A merge queues nothing
- **GIVEN** a proposed type `podcast` with an `analyzed` public item and its `generic` fiche, an `extracted` item, a `failed` item and a `submitted` item, and `resource` with its own template
- **WHEN** the user merges `podcast` into `resource`
- **THEN** each item has the type `resource` and its previous status, the first keeps its `generic` fiche and its reading position, and no item is queued

#### Scenario: A corrected type stays locked on the target
- **GIVEN** an item whose type was corrected by hand to `podcast`, merged into `resource`
- **WHEN** a reanalysis answers the type `tip` with a fiche in the format of `resource`
- **THEN** the item keeps the type `resource`, and `user_edited` still holds `content_type`

#### Scenario: A merge brings nothing back to the review
- **GIVEN** analysed items of `podcast` and a review completed
- **WHEN** the user merges `podcast` into `resource`
- **THEN** the review lists no item
