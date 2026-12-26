# web-supplement Delta

## ADDED Requirements

### Requirement: What the note left out or adds never leaves for a web search
A web search SHALL hold neither the `note_left_out` nor the `note_added` of its item (RG-12, RG-92, RG-143, RG-155).

#### Scenario: The two texts of the note do not leave for the web
- **GIVEN** a link with a question, whose `note_left_out` and `note_added` each hold a word that nothing else of the item holds
- **WHEN** the analyses are followed
- **THEN** the AI service received its web search, and no byte of it holds either word

## MODIFIED Requirements

### Requirement: A public link that left a question is searched once after its analysis
After an analysis that gave a public link a question, the service SHALL ask the AI service for one web search of two searches at most, in the regular follow-up of the analyses, whether the analysis was made at night or at once. An item without question, a note, an image, a link kept alone and a link whose content could not be read SHALL never be searched for this. A search that a capture note asks for is another one (note-requests): the item searched at its request SHALL NOT be searched for a question of its content (RG-27, RG-34, RG-125, RG-143, RG-158).

#### Scenario: A link with a question gets its supplement
- **GIVEN** a public link analysed with the question « Quelle est la licence d'Orane ? », and an AI service whose answer cites a page
- **WHEN** the analyses are followed
- **THEN** the AI service received one web search, and the item answers a supplement with the sentence, the page and the date of the search

#### Scenario: A night and an immediate analysis are searched alike
- **GIVEN** a link analysed by the batch of the night and another analysed at once, each with a question
- **WHEN** the analyses are followed
- **THEN** both items have a supplement, and the immediate analysis had answered its fiche without waiting for it

#### Scenario: An item without question is not searched
- **GIVEN** a public link analysed without a question
- **WHEN** the analyses are followed
- **THEN** the AI service receives no web search

#### Scenario: A note, an image and a link kept alone are not searched
- **GIVEN** a note, an image and a link kept alone, each made to hold a question in the database
- **WHEN** the analyses are followed
- **THEN** the AI service receives no web search

#### Scenario: A link whose content could not be read is not searched
- **GIVEN** a link to an address of the home network, analysed from its capture note alone, made to hold a question in the database
- **WHEN** the analyses are followed
- **THEN** the AI service receives no web search

#### Scenario: One analysis is searched once
- **GIVEN** a link whose web search found nothing
- **WHEN** the analyses are followed again
- **THEN** the AI service received one web search in all

### Requirement: The capture note never reaches the web
Before a web search for a question of the content leaves, the question SHALL be checked against the capture note as it is then: a question that holds a number or an uncommon word of the note that the content of the link does not hold SHALL NOT be searched. The title and each line of the fiche that hold such a number or word SHALL be left out of what leaves. A capture note changed after the request was built SHALL stop it. What a search asked by the note may hold of it is told in note-requests (RG-12, RG-92, RG-143, RG-158).

#### Scenario: A question that repeats the note is not searched
- **GIVEN** a link whose capture note was changed after its analysis and now holds « Zorglub », a word of its question that its content does not hold
- **WHEN** the analyses are followed
- **THEN** the AI service receives no web search

#### Scenario: A line of the fiche that repeats the note stays home
- **GIVEN** a link whose fiche has a line that holds « Zorglub », a word of its capture note that its content does not hold
- **WHEN** the analyses are followed
- **THEN** the web search holds the other lines of the fiche, and no byte the AI service received for it holds « Zorglub »

#### Scenario: A word of the note that the content also holds can leave
- **GIVEN** a link whose capture note and content both hold « Orane »
- **WHEN** the analyses are followed
- **THEN** the web search holds the lines with « Orane »

#### Scenario: A note changed at the last moment stops the search
- **GIVEN** a web search that was prepared and has not left
- **WHEN** the capture note of the item is changed
- **THEN** nothing leaves, no cost is recorded, and the item is prepared again at the next follow-up
