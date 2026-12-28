## ADDED Requirements

### Requirement: The title of the user never leaves
What Hippo sends to an AI service or to the web SHALL hold the title Hippo gave, never the one its user wrote: in an analysis of the night, an immediate one, a second pass, the titles that show what each category holds, a comparison of two fiches, on either side, a web search, and the searches and comparisons a note asks for. What tells whether a word is only the user's SHALL read Hippo's title too (RG-12, RG-92, RG-163, ADR-0060).

#### Scenario: An analysis receives the title of Hippo
- **GIVEN** a public link whose page is titled `Tuning SQLite`, and whose title the user changed to one that holds a word of its own
- **WHEN** it is analysed by the night batch, then at once, each time with a second pass
- **THEN** no byte the AI service received holds this word, and the `<element>` block of the first analysis has `titre_original: Tuning SQLite`

#### Scenario: The examples of a category are the titles of Hippo
- **GIVEN** an `analyzed` public item of the category « Cuisine », whose title the user changed to one that holds a word of its own
- **WHEN** another item is analysed
- **THEN** no byte the AI service received holds this word

#### Scenario: A comparison receives the titles of Hippo
- **GIVEN** two fiches of the same subject, whose titles the user changed, each to one that holds a word of its own
- **WHEN** the analyses are followed, and one is compared with the other at the request of its note
- **THEN** no byte the AI service received holds either word

#### Scenario: A web search receives the title of Hippo
- **GIVEN** a link with a question to search, and another whose note asks for a search, whose titles the user changed, each to one that holds a word of its own
- **WHEN** the analyses are followed
- **THEN** no byte the AI service received holds either word
