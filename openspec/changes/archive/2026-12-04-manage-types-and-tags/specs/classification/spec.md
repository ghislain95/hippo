# Delta: classification

## MODIFIED Requirements

### Requirement: A proposed type is created without template and keeps a generic fiche
When a valid response proposes a type whose key no type holds, the backend SHALL create it `proposed` with its key, name and reason and without template, the item keeping its `generic` fiche. When the key is a live type's, the item SHALL be filed under that type with its `generic` fiche; when it is a merged type's whose tombstone is not purged, under the live type its merges end at, with its `generic` fiche, without an attempt counted. Types stay shared by all users (RG-57, RG-72, ADR-0022).

#### Scenario: A proposed type is created
- **GIVEN** a valid response proposing the type `event` « Évènement » with a reason, and a `generic` fiche
- **WHEN** the batch is applied
- **THEN** a type `event` exists, `proposed`, without template, with that name and reason and a `change_seq`, and the item has the type `event` and its `generic` fiche

#### Scenario: Two items of a batch proposing the same type get one
- **GIVEN** a batch whose two valid responses both propose the type `event`
- **WHEN** the batch is applied
- **THEN** one type `event` exists and both items have it

#### Scenario: A proposed type whose key exists is filed under the existing type
- **GIVEN** a valid response proposing the type `recipe` « Recette maison » with a `generic` fiche
- **WHEN** the batch is applied
- **THEN** no type is created, the type `recipe` keeps its name and template, and the item has the type `recipe` and its `generic` fiche

#### Scenario: A proposed type is offered to every user
- **GIVEN** a type `event` proposed from an item of a first user
- **WHEN** the pass sends a second user's batch
- **THEN** the second user's `<types>` block holds the line `event | Évènement | proposed`

#### Scenario: A proposal of a merged type's key is filed under its target
- **GIVEN** `podcast` merged into `resource`, and a `submitted` item whose valid response proposes the type `podcast` « Podcast » with a `generic` fiche
- **WHEN** the batch is applied
- **THEN** no type is created, the item is `analyzed` with the type `resource`, its `generic` fiche and `attempts` 0, and it is not queued

#### Scenario: A proposal of a purged merged type's key creates a new type
- **GIVEN** `podcast` merged into `resource` 31 days ago and purged, and a valid response proposing the type `podcast` « Podcast »
- **WHEN** the batch is applied
- **THEN** a new type `podcast` exists, `proposed`, and the item has it

### Requirement: Tags are reused before they are created
An existing non-deleted tag of the user with the normalised name SHALL be reused; failing that, a former name of one of the user's tags SHALL lead to it as the tag-management spec says; otherwise a tag SHALL be created for that user once, with a `change_seq`. Tags are never shared between users (RG-58, RG-74, RG-90).

#### Scenario: An existing tag is reused
- **GIVEN** a user with the tag `go`, and a valid response with the tags `go` and `testing`
- **WHEN** the batch is applied
- **THEN** the item carries the existing `go` tag and a new `testing` tag, and the user has one tag named `go`

#### Scenario: A new tag of two items of a batch is created once
- **GIVEN** a batch whose two valid responses both carry the new tag `kubernetes`
- **WHEN** the batch is applied
- **THEN** the user has one tag `kubernetes`, carried by both items

#### Scenario: Another user's tag is not reused
- **GIVEN** another user with the tag `go`, and a valid response of the user with the tags `go` and `testing`
- **WHEN** the batch is applied
- **THEN** the user gets their own tag `go`, and the other user's tag carries no item of the user

## ADDED Requirements

### Requirement: The référentiel follows the changes of the types and tags
The next référentiel SHALL list a type under its current name and status, without the types merged, and the `<tags>` block the user's live tags under their current names; a former name of a tag MUST NOT be listed (RG-52, RG-57, RG-72, RG-74).

#### Scenario: A renamed, accepted and merged type reach the référentiel
- **GIVEN** `tip` renamed « Astuce rapide », a proposed `podcast` accepted, and a proposed `audio` merged into `resource`
- **WHEN** the pass sends the user's batch
- **THEN** the `<types>` block holds `tip | Astuce rapide` and `podcast | Podcast` without `| proposed`, and no line `audio`

#### Scenario: A renamed or merged tag is listed under its current name only
- **GIVEN** public items carrying `golang`, renamed `go`, and `k8s`, merged into `kubernetes`
- **WHEN** the pass sends the user's batch
- **THEN** the `<tags>` block holds `go` and `kubernetes`, and neither `golang` nor `k8s`
