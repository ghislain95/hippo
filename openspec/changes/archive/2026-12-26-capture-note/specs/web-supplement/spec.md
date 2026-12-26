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

### Requirement: A sentence is kept only when it cites its page
The supplement SHALL keep at most six sentences, of 300 characters at most, in the order of the answer. A sentence SHALL be kept only when the AI service gave it at least one citation, when what it says outside its citations holds no fact, and when each figure, version, date, command and name it writes is in a cited passage, the title or the site of a cited page, the question, the title or the fiche, an amount of money in its page only. A passage of the page copied after a sentence SHALL be taken away, and its citation SHALL carry the sentence, only when the extract given by the AI service shows that passage. When a sentence without citation is followed, on its line, by a whole French sentence that cites its page and starts by the same name, which the page writes with a capital, followed at once by one of the usual verbs that Hippo knows, that one SHALL be kept as a line of its own, under the same checks, and the first left out. A word that names no product, « Version », « Plan » or « Personne », SHALL be no such name. A first sentence that ends by a dash, a bracket, a colon, a quotation mark or a word that calls for what follows, « si » or « selon », SHALL leave both out. A sentence that writes a web address, or that cites only the page of the item itself, SHALL be left out. Nothing SHALL be corrected nor asked again (RG-37, RG-143).

#### Scenario: A sentence without citation is left out
- **GIVEN** an answer of two sentences, one of which cites a page
- **WHEN** the analyses are followed
- **THEN** the supplement holds the sentence that cites a page only

#### Scenario: A fact added outside the citation drops its sentence
- **GIVEN** a line whose cited part says « Orane est gratuit » and whose rest, without citation, says « et Tyl coûte 12 € »
- **WHEN** the analyses are followed
- **THEN** the supplement does not hold this line

#### Scenario: The passage copied after a sentence is taken away
- **GIVEN** a line « Orane est publié sous licence Apache 2.0 », without citation, followed by « Orane is licensed under the Apache License, Version 2.0. », which cites a page whose extract holds these words
- **WHEN** the analyses are followed
- **THEN** the supplement holds « Orane est publié sous licence Apache 2.0. » with this page, and nothing of the English passage

#### Scenario: A whole sentence cited after one without citation is kept alone
- **GIVEN** a line « Tyl, un outil libre, garde ses copies en clair et ne demande rien », without citation, followed by « Tyl est un outil libre (MIT) qui range les copies dans un dossier. », which cites a page that says so
- **WHEN** the analyses are followed
- **THEN** the supplement holds the second sentence with its page, and nothing of the first
- **AND** after the same first sentence, « Il coûte 12 € par mois. » or « Le prix est de 12 € par mois. » is not kept, though it cites its page

#### Scenario: A cited sentence that does not name its subject is left out
- **GIVEN** a line « Désormais Dorvik a un concurrent payant assez connu » without citation, then « Désormais, il coûte 12 € par mois. », which cites its page
- **WHEN** the answer is read
- **THEN** neither is kept
- **AND** nor are « Prix en hausse chez Dorvik cette année », then « Prix de 12 € par mois pour une personne. »

#### Scenario: A copied passage without a final point is taken away too

- **WHEN** a sentence without a final point gives a price, and the cited block after it holds that price alone
- **THEN** the sentence is kept with a final point and without the copied price

#### Scenario: A sentence is not proved by its neighbour

- **WHEN** a line holds two sentences and is followed by one cited passage, which speaks of the second only
- **THEN** nothing of that line is kept

#### Scenario: A copied passage that its page does not show drops its sentence
- **GIVEN** the same line, followed by « Orane is released under the MIT License. », which cites a page whose extract does not hold these words
- **WHEN** the analyses are followed
- **THEN** the supplement holds neither the sentence nor the passage

#### Scenario: A name the page does not hold drops its sentence
- **GIVEN** a sentence that says « Orane est sous licence MIT » and one that says « Orane 3.0 est la dernière version », each cited from a page that names neither, and a fiche whose title starts with « Trois »
- **WHEN** the analyses are followed
- **THEN** the supplement holds neither of them

#### Scenario: A price comes from its page only
- **GIVEN** a fiche that says « 9 modules », and a sentence that says « Orane coûte 9 € par mois » and cites a passage without this price
- **WHEN** the analyses are followed
- **THEN** the supplement does not hold this sentence

#### Scenario: A figure the page does not hold drops its sentence
- **GIVEN** a sentence that says « 15 € par mois » and cites a passage that says « 12 € par mois »
- **WHEN** the analyses are followed
- **THEN** the supplement does not hold this sentence

#### Scenario: A figure of the fiche may be written again
- **GIVEN** a fiche that names « Orane 9 », and a sentence that says « Orane 9 est la dernière version » and cites a passage without the figure
- **WHEN** the analyses are followed
- **THEN** the supplement holds the sentence

#### Scenario: A seventh sentence is left out
- **GIVEN** an answer of seven sentences that each cite a page
- **WHEN** the analyses are followed
- **THEN** the supplement holds the first six

#### Scenario: A sentence out of its form is left out
- **WHEN** the AI service answers a sentence of 301 characters, one with a web address, one with a control character and one in English, each with a citation
- **THEN** the item answers no supplement

#### Scenario: A page that is the item itself brings nothing
- **GIVEN** a sentence whose only citation is the page of the item
- **WHEN** the analyses are followed
- **THEN** the supplement does not hold this sentence

#### Scenario: An answer that gives nothing shows nothing
- **WHEN** the AI service answers that it found nothing, an answer without citation, an answer cut by its output cap, a refusal, or an answer that pauses
- **THEN** the item answers no supplement, the real cost counts, and the item is not searched again for this analysis
