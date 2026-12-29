## ADDED Requirements

### Requirement: An item carries the passages of its user
`GET /api/items/{item_id}` and `GET /api/sync` SHALL answer, in `passages`, every record of the user, in the order of their last write, empty without any; `fiche` SHALL be the one of Hippo (RG-90, RG-97, RG-164).

#### Scenario: The sync brings a passage to the other iPhone
- **GIVEN** a token of a sync, then a passage changed
- **WHEN** a sync is asked with this token
- **THEN** it answers the item with the record in `passages`, and the fiche of Hippo

### Requirement: The search reads the version of the user
The search SHALL read the fiche as its user reads it: the changed and added passages, the annotations of passages, and the lines gone down under « Noté par toi »; not the text of Hippo that a passage replaced, nor a removed passage (RG-95, RG-164, RG-165).

#### Scenario: A word of the user is found
- **GIVEN** a fiche with a passage changed, one added and one annotated, each with a word of its own
- **WHEN** the user searches each word
- **THEN** the item is found each time

#### Scenario: The replaced text is no longer found
- **GIVEN** a passage of Hippo that alone holds `zanzibar`, then changed without this word
- **WHEN** the user searches `zanzibar`, then puts the passage back and searches again
- **THEN** the item is found the second time only

#### Scenario: A removed passage is not found
- **GIVEN** a passage of Hippo that alone holds `zanzibar`, removed
- **WHEN** the user searches `zanzibar`
- **THEN** no item is found

#### Scenario: Words gone down are found
- **GIVEN** a changed passage that alone holds `zanzibar`
- **WHEN** the item is analysed again, then the user searches `zanzibar`
- **THEN** the item is found

#### Scenario: A library made before the passages is searched as before
- **GIVEN** a database at the migration before the passages, with analysed items, tags and a web supplement
- **WHEN** it is migrated
- **THEN** each search gives what it gave before, and no `change_seq` moved
