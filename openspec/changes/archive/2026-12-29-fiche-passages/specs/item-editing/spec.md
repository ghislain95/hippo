## ADDED Requirements

### Requirement: A passage of a fiche can be changed, annotated, removed or added
`PATCH /api/items/{item_id}` SHALL accept `passage`, one record written whole, for any live item of the user, whatever its status and its privacy, and SHALL keep the fiche of Hippo as it is. A record says what was done (`changed`, `annotated`, `added` or `removed`), on which passage of which analysis, what Hippo had written there, and the words of the user. A record of the same `id` SHALL be replaced; the same one sent again SHALL change nothing. The answer SHALL hold the records in `passages`, in the order of their last write (RG-44, RG-90, RG-164, ADR-0062).

#### Scenario: A changed passage is kept beside the fiche
- **GIVEN** an `analyzed` item of the user with the `tip` example fiche
- **WHEN** the user sends a `passage` that changes its first step
- **THEN** the answer is `200` with this record in `passages`, `fiche` as it was, and `change_seq` advanced once

#### Scenario: Three things done to one passage are kept side by side
- **GIVEN** the same item
- **WHEN** its first step is changed, annotated, then removed
- **THEN** `passages` holds the three records, in this order

#### Scenario: The same write sent twice is one write
- **GIVEN** a passage changed by a record, then another record added
- **WHEN** the first one is sent again
- **THEN** the answer is `200`, `passages` keeps its two records in their order, and `change_seq` is unchanged

#### Scenario: A second text replaces the first
- **GIVEN** a passage the user changed
- **WHEN** a record of the same `id` is sent with another text
- **THEN** `passages` holds one record, with the second text

#### Scenario: Another user's item is not found
- **GIVEN** an item of another user
- **WHEN** the user sends a `passage` for it
- **THEN** the answer is `404`, and that item is unchanged

#### Scenario: A private item takes a passage
- **GIVEN** an item made private after its analysis
- **WHEN** the user annotates a passage of its fiche
- **THEN** the answer is `200` with the annotation, and the item is still private

### Requirement: The text of Hippo is put back by removing the record
`PATCH /api/items/{item_id}` SHALL accept `removed_passage`, the `id` of a record, which SHALL leave `passages`; an unknown one SHALL change nothing. A record that changes a passage into exactly what Hippo wrote there SHALL be removed as well (RG-164).

#### Scenario: The text of Hippo is put back
- **GIVEN** a passage the user changed
- **WHEN** the user sends its `id` in `removed_passage`
- **THEN** the answer is `200` with `passages` empty, and `fiche` as it was

#### Scenario: Writing the text of Hippo again puts it back
- **GIVEN** a passage the user changed
- **WHEN** the same record is sent with the text of Hippo
- **THEN** `passages` is empty

#### Scenario: A record already removed changes nothing
- **GIVEN** a record removed once
- **WHEN** its `id` is sent again in `removed_passage`
- **THEN** the answer is `200`, and `change_seq` is unchanged

### Requirement: The words of a passage are bounded and cleaned
The text of a passage SHALL be trimmed at its edges, its line breaks kept. A text then empty or longer than 10,000 characters, a quantity longer than 200 characters or given to what is not an ingredient, a text given to a removal, and an item that would hold more than 500 records SHALL answer `400` with type `about:blank`, the item unchanged (RG-09, RG-164).

#### Scenario: The edges are trimmed
- **WHEN** the user changes a passage into `  Une ligne.\n\nUne autre.  `
- **THEN** its text is `Une ligne.\n\nUne autre.`

#### Scenario: An empty or too long text is refused
- **WHEN** the user sends a passage of ` \n `, then one of 10,001 characters
- **THEN** both answers are `400` with type `about:blank`, and the item is unchanged

#### Scenario: A quantity goes with an ingredient only
- **WHEN** the user changes an ingredient with a quantity, then a step with a quantity
- **THEN** the first answer is `200`, the second `400`

#### Scenario: A record too many is refused
- **GIVEN** an item with 500 records
- **WHEN** one more is sent, then one of them with another text
- **THEN** the first answer is `400`, the second `200`

### Requirement: Words written on a fiche replaced meanwhile are kept
A record SHALL never be refused for the passage it names. When its analysis is not the one of the item any more, when its passage does not exist, or when the item has no fiche, it SHALL be kept with its words; only a removal of a former analysis SHALL be dropped (RG-62, RG-102, RG-165).

#### Scenario: Words that arrive after a reanalysis are kept
- **GIVEN** an item analysed again since the iPhone read it
- **WHEN** a changed passage and a removed one, written on the former fiche, are sent
- **THEN** both answers are `200`, and `passages` holds the changed one only

#### Scenario: An unknown passage is kept
- **WHEN** the user sends an annotation on `unknown_field/3`
- **THEN** the answer is `200`, and `passages` holds it

### Requirement: Writing a passage changes nothing else of the item
Writing or removing a passage SHALL leave the reading position, the read status, `user_edited`, the review and the processing status as they were, and SHALL queue no analysis (RG-61, RG-62, RG-164).

#### Scenario: The reading goes on
- **GIVEN** an `analyzed` item read to 40 %, reviewed
- **WHEN** the user changes one of its passages
- **THEN** its position, its read status, its status, `user_edited` and its analysis date are unchanged

#### Scenario: The words of a passage are not logged
- **WHEN** the user writes a passage, then one that is refused
- **THEN** no log line holds a word of either
