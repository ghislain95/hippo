## ADDED Requirements

### Requirement: The copy searches the version of the user
A search of the copy SHALL find what the server finds in the passages of the user, the writes that wait included. A copy of the former version SHALL be migrated with its rows and its token, the passages it already holds being searched at once (RG-95, RG-97, RG-164).

#### Scenario: A passage written offline is found offline
- **GIVEN** a copy without network
- **WHEN** a passage that alone held `zanzibar` is changed to one that alone holds `paprika`
- **THEN** a search for `paprika` finds the item, and one for `zanzibar` does not

#### Scenario: Passages stored by the former app are searched after its update
- **GIVEN** a copy of the former schema version with its token, that holds an item synced with an annotation that alone holds `zanzibar`
- **WHEN** the copy is opened without network and searched for `zanzibar`
- **THEN** the item is found, and the next sync goes on from the token

#### Scenario: An item of an older server has no passage
- **GIVEN** a copy that holds an item without the `passages` member
- **WHEN** its fiche is opened
- **THEN** it is shown as Hippo wrote it

### Requirement: The server and the app lay the passages in the same way
For the same fiche and the same records, the server and the app SHALL give the same fiche and the same lines under « Noté par toi », proved on the same cases (RG-164, RG-165, ADR-0062).

#### Scenario: The shared cases give the same answer
- **GIVEN** the shared cases: each kind of record on a list, a text and an ingredient; a passage moved by a second pass, rewritten by it, or of a former analysis; two versions of one passage; two additions after the same one; an annotation on a removed passage; a text of which nothing is left; an unknown passage and an unknown format
- **WHEN** the server and the app each lay the records
- **THEN** both give the fiche and the lines each case expects
