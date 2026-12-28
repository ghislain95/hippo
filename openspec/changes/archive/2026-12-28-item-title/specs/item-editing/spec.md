## ADDED Requirements

### Requirement: The title can be corrected and put back
`PATCH /api/items/{item_id}` SHALL accept `title` for any live item of the user, whatever its kind, its status and its privacy. Each run of whitespace SHALL become one space and the edges SHALL be trimmed; a title then empty or longer than 1,000 characters SHALL answer `400` with type `about:blank`. A title different from the current one SHALL become the `title` of the item, `given_title` SHALL keep the one Hippo gave, and `user_edited` SHALL hold `title`. `null`, or a title equal to `given_title`, SHALL put Hippo's back: `given_title` null, `title` out of `user_edited` (RG-60, RG-163, ADR-0060).

#### Scenario: A title of one's own
- **GIVEN** an `analyzed` item of the user titled by the AI `Pain sans pétrissage`
- **WHEN** the user sends `{"title": "  Le pain\ndu dimanche "}` for this item
- **THEN** the answer is `200` with `title` `Le pain du dimanche`, `given_title` `Pain sans pétrissage` and `user_edited` holding `title`

#### Scenario: A second title keeps the one of Hippo
- **GIVEN** an item whose title the user changed once
- **WHEN** the user changes it again
- **THEN** `title` is the second one, and `given_title` is still the one Hippo gave

#### Scenario: The title of Hippo is put back
- **GIVEN** an item whose title the user changed
- **WHEN** the user sends `{"title": null}`
- **THEN** `title` is the one Hippo gave, `given_title` is null and `user_edited` does not hold `title`

#### Scenario: Writing the title of Hippo again puts it back
- **GIVEN** an item whose title the user changed
- **WHEN** the user sends the title Hippo gave
- **THEN** `given_title` is null and `user_edited` does not hold `title`

#### Scenario: The current title sent again changes nothing
- **GIVEN** an item of the user, with `user_edited` empty
- **WHEN** the user sends its title, then `{"title": null}`
- **THEN** both answers are `200` with `user_edited` empty, and its `change_seq` is unchanged

#### Scenario: An empty or too long title is refused
- **WHEN** the user sends `{"title": " \n "}`, then a title of 1,001 characters
- **THEN** both answers are `400` with type `about:blank`, and the item is unchanged

#### Scenario: A private item takes a title
- **GIVEN** a private item never analysed
- **WHEN** the user sends a title for it
- **THEN** the answer is `200` with this title, and the item is still private

### Requirement: Nothing of Hippo replaces a title of the user
While an item has a title of its user, the extraction, an analysis, immediate or of the night, and a changed note SHALL write their title to `given_title` only (RG-26, RG-61, RG-163).

#### Scenario: The extraction leaves the title of the user
- **GIVEN** a link just captured, titled `example.com`, whose title the user changed to `À lire ce soir`
- **WHEN** its page, titled `Tuning SQLite`, is read
- **THEN** `title` is `À lire ce soir` and `given_title` is `Tuning SQLite`

#### Scenario: An analysis leaves the title of the user
- **GIVEN** an `analyzed` item whose title the user changed
- **WHEN** it is analysed again, at once then by the night batch, each answer with another title
- **THEN** `title` is the one of the user each time, and `given_title` the one of the last answer

#### Scenario: A changed note leaves the title of the user
- **GIVEN** a note never analysed, titled `Courses` by its first line, whose title the user changed to `Samedi`
- **WHEN** the user changes its text to `Idées cadeaux`
- **THEN** `title` is `Samedi` and `given_title` is `Idées cadeaux`

### Requirement: The title of the user is the one that is found and exported
The search, the lists, the links between fiches and the export SHALL show and use the title of the user (RG-91, RG-95, RG-163).

#### Scenario: The export carries the title of the user
- **GIVEN** an item whose title the user changed
- **WHEN** the library is exported
- **THEN** the front matter of its file has the title of the user

## MODIFIED Requirements

### Requirement: Only a real change is a manual correction
A content type, category, tags or title set to a value different from the current one SHALL add that field (`content_type`, `category`, `tags`, `title`, the values of `CorrectedField`) to `user_edited` once. A value equal to the current one SHALL add nothing; the main category and the others count as one value, the field `category`, and the other categories, as the tags, are compared as a set. No other member SHALL ever be added to `user_edited`. The title alone leaves it, when Hippo's is put back (RG-60, RG-71, RG-163).

#### Scenario: The current category sent again is not a correction
- **GIVEN** an `analyzed` item of the user in the category « Dev », with `user_edited` empty
- **WHEN** the user sends `{"category_id": <id of « Dev »>}` for this item
- **THEN** the answer is `200` with `user_edited` empty, and the item's `change_seq` is unchanged

#### Scenario: The same tags in another order are not a correction
- **GIVEN** an item of the user carrying the tags `go` and `testing`, with `user_edited` empty
- **WHEN** the user sends `{"tags": ["testing", "Go"]}` for this item
- **THEN** the answer is `200` with `user_edited` empty

#### Scenario: A correction is recorded once
- **GIVEN** an item of the user whose `user_edited` holds `category`
- **WHEN** the user moves it to another category, then to a third one
- **THEN** `user_edited` holds `category` once

#### Scenario: Pin, annotations and note are not corrections
- **WHEN** the user sends `{"is_pinned": true, "annotations": "x", "user_note": "y"}` for one of their links
- **THEN** the answer is `200` with `user_edited` empty

#### Scenario: A corrected category survives a nightly reanalysis
- **GIVEN** an `analyzed` item of the user moved by `PATCH` to the category « Cuisine », then queued again with « Relancer »
- **WHEN** the nightly batch answers a valid response filing it in « Dev »
- **THEN** the item is `analyzed` with its new fiche and still in « Cuisine »

#### Scenario: Another category alone is a correction
- **GIVEN** an `analyzed` item of the user in « IA », with `user_edited` empty
- **WHEN** the user sends `{"secondary_category_ids": [<id of « Infra »>]}` for this item
- **THEN** the answer has `user_edited` holding `category`, and `category_id` still « IA »

#### Scenario: The same other categories in another order are not a correction
- **GIVEN** an item of the user in « IA », and in « Dev » and « Infra » as other categories, all given by fixture, with `user_edited` empty
- **WHEN** the user sends its `category_id` with `secondary_category_ids` holding « Infra », « Dev », « Infra » and « IA »
- **THEN** the answer has `user_edited` empty, and the item's `change_seq` is unchanged

