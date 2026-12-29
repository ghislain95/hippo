## ADDED Requirements

### Requirement: What the user writes in a fiche never leaves
What Hippo sends to an AI service or to the web SHALL be read from the fiche Hippo wrote, never from the passages of its user, whether changed, added, annotated or gone down under « Noté par toi » (RG-12, RG-92, RG-164, ADR-0062).

#### Scenario: A reanalysis receives no passage
- **GIVEN** a public link whose fiche has a passage changed, one added, one annotated and one of a former fiche, each with a word of its own
- **WHEN** it is analysed again by the night batch, then at once
- **THEN** no byte the AI service received holds any of these words

#### Scenario: A second pass receives the fiche of Hippo
- **GIVEN** an analysis that calls for a second pass, by night then at once, passages being written on the item before the second pass is sent
- **WHEN** the second pass is sent
- **THEN** it holds the text of Hippo, and no word of the user

#### Scenario: An automatic comparison receives the fiches of Hippo
- **GIVEN** two public fiches of the same subject, each with passages that hold a word of its own
- **WHEN** the analyses are followed
- **THEN** the comparison sent holds the text of Hippo of both, and neither word

#### Scenario: A comparison a note asks for receives the fiches of Hippo
- **GIVEN** the same two fiches
- **WHEN** one is compared with the other at the request of its note
- **THEN** the comparison sent holds the text of Hippo of both, and neither word

#### Scenario: A web search receives the fiche of Hippo
- **GIVEN** a link with a question to search, and another whose note asks for a search, each with passages that hold a word of its own
- **WHEN** the analyses are followed
- **THEN** both searches hold the text of Hippo, and neither word

#### Scenario: A private item with passages sends nothing
- **GIVEN** an analysed item with passages, then made private
- **WHEN** a night runs
- **THEN** no AI service received anything of it

### Requirement: An analysis keeps the words of the user and brings back what was removed
An analysis that replaces a fiche SHALL keep every changed, added and annotated passage with its words, and SHALL drop the removals. A second pass, which is not a reanalysis, SHALL keep them all (RG-39, RG-61, RG-165).

#### Scenario: A reanalysis keeps the words
- **GIVEN** an item with a passage changed, one added, one annotated and one removed
- **WHEN** it is analysed again, at once then by the night batch
- **THEN** `passages` still holds the first three, with their words, and not the removal

#### Scenario: A failed analysis changes nothing
- **GIVEN** the same item
- **WHEN** its reanalysis gets a rejected response
- **THEN** `passages` holds the four records

#### Scenario: A second pass keeps the passages in their place
- **GIVEN** passages written between an analysis and its second pass, one of them removed
- **WHEN** the second pass inserts a line above them
- **THEN** each is still on the same words of Hippo, the removal included
