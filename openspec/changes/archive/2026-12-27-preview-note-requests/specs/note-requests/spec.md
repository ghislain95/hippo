## MODIFIED Requirements

### Requirement: Only the words of the asking passage may leave for the web
A requested search SHALL hold the question, the title of the item, the plain text of its fiche and the date of the day, as a web search does, and nothing else. A question SHALL NOT leave when it holds an uncommon word or a number that only the rest of the note holds, a number that neither the passage nor the content holds (for an image, or a post of Reddit with its shared preview, what the AI read of it), when it is over 200 characters or on several lines, or when it holds a web or an e-mail address; the request SHALL then say that it was not sent. The title and each line of the fiche that hold a word or a number of the rest of the note only SHALL be left out of what leaves. A capture note changed after the request was built SHALL stop it (RG-12, RG-92, RG-158).

#### Scenario: The rest of the note stays home
- **GIVEN** a link with the capture note « Pour l'anniversaire de Nino, cherche s'il y a mieux en 2026 », whose fiche has one line that holds « Nino »
- **WHEN** its analysis asks « Quelles alternatives à Fictor existent en 2026 ? » and the analyses are followed
- **THEN** the AI service received a requested search that holds this question, and no byte of it holds « Nino » nor « anniversaire »

#### Scenario: A question that repeats the rest of the note is not sent
- **GIVEN** the same link
- **WHEN** its analysis asks « Quel cadeau pour Nino en 2026 ? » and the analyses are followed
- **THEN** the AI service receives no search, and the item answers a request `not_sent`

#### Scenario: The name of the fiche to compare does not leave for the web
- **GIVEN** a link with the capture note « Compare avec Parlotte. Cherche le prix. »
- **WHEN** its analysis asks to search « Quel est le prix de Fictor face à Parlotte ? »
- **THEN** the request to search is `not_sent`, and the AI service receives no search

#### Scenario: A note that only compares sends nothing to the web
- **GIVEN** a link with the capture note « Compare avec Parlotte »
- **WHEN** its analysis asks to search « Quel est le prix de Parlotte ? » and the analyses are followed
- **THEN** the item answers no request to search, and the AI service receives no search

#### Scenario: What follows the request in its sentence stays home
- **GIVEN** links whose capture notes are in turn « Cherche le prix ; Tom est malade », « Cherche le prix, c'est pour l'anniv de Tom », « Cherche le prix pour Tom » and « Cherche le prix et envoie-le à Tom »
- **WHEN** its analysis asks « Quel est le prix de Fictor pour Tom ? » and the analyses are followed
- **THEN** each request is `not_sent`, and the AI service receives no search

#### Scenario: A question out of its form is not sent
- **WHEN** an analysis asks in turn a question of 201 characters, one that holds `https://fictor.example`, and one that gives a year that neither the note nor the content holds
- **THEN** each request is `not_sent`, and the AI service receives no search

#### Scenario: Nothing else of the item leaves for a requested search
- **GIVEN** a link that asks for a search, whose annotations, address, category, tags, content, `note_left_out` and `note_added` each hold a word of their own, and another item it is compared with
- **WHEN** the analyses are followed
- **THEN** no byte of the requested search holds any of these words, nor a word of the other item

#### Scenario: A note changed at the last moment stops the requested search
- **GIVEN** a link that asks for a search, whose note changes after its request was built
- **WHEN** the search is about to leave
- **THEN** the AI service receives nothing

#### Scenario: The search of a post of Reddit holds what its preview says
- **GIVEN** a post of Reddit with its shared preview, whose capture note is « Cherche le prix, c'est pour Nino »
- **WHEN** its analysis, whose fiche names « Fictor 4200 » and has a line that holds « Nino », asks « Quel est le prix du Fictor 4200 ? », and the analyses are followed
- **THEN** the AI service received this question, and no byte of the search holds « Nino »

### Requirement: The requests are answered by the follow-up, before what Hippo looks for by itself
The regular follow-up of the analyses SHALL answer the waiting requests, the comparisons at the start of the step that compares fiches and the searches at the start of the step that searches the web, within the time each step already has. A requested comparison SHALL start within that time or wait, and once started SHALL go on to its last pair, unless the service stops or fails or the money runs out: no answer paid is lost to the clock. The requests SHALL be answered for a link whose content was read, for an image, and for a post of Reddit that holds its shared preview (RG-154). Any other link whose content could not be read SHALL say that its requests were not sent, a post of Reddit without its preview included. A request that got no answer after two calls SHALL say the same. An outage SHALL leave the others waiting (RG-27, RG-125, RG-158).

#### Scenario: The requests of a link and of an image are answered
- **GIVEN** a link and an image, each with a capture note that asks for a search
- **WHEN** both are analysed and the analyses are followed
- **THEN** each answers its request with sentences, their pages and the date

#### Scenario: A link that could not be read is not searched
- **GIVEN** a link without any text of its source, whose capture note asks for a search and a comparison
- **WHEN** it is analysed and the analyses are followed
- **THEN** both requests are `not_sent`, and the AI service received nothing for them

#### Scenario: A request goes before the question of another item
- **GIVEN** an item with a question of its content, then an older one whose note asks for a search, and time for one search only
- **WHEN** the analyses are followed
- **THEN** the AI service received the requested search

#### Scenario: A comparison that has started is finished
- **GIVEN** a link that asks to be compared with three fiches, a second link that asks the same, and a step whose time ends during the first call
- **WHEN** the analyses are followed
- **THEN** the first request is `answered` with its three fiches, and the second is still `waiting`

#### Scenario: Two lost answers end a request
- **GIVEN** a link that asks for a search, and an AI service that does not answer
- **WHEN** the analyses are followed three times, 6 hours apart
- **THEN** the AI service received two requested searches, and the request is `not_sent`

#### Scenario: An outage leaves a request waiting
- **GIVEN** two links that each ask for a search, and an AI service that says the web cannot be searched
- **WHEN** the analyses are followed
- **THEN** both requests are still `waiting`, and are answered by a follow-up 6 hours later

#### Scenario: A post of Reddit is asked about once its shared preview is read
- **GIVEN** two posts of Reddit whose capture notes ask for a search and a comparison, one with its shared preview and one without
- **WHEN** a batch that holds both is applied with responses that ask for them
- **THEN** the requests of the first are `waiting`, and those of the second are `not_sent`

#### Scenario: A post of Reddit made private asks nothing, its preview included
- **GIVEN** a post of Reddit with its shared preview, whose requests of a search and of a comparison are `waiting`
- **WHEN** it is made private, and the analyses are followed
- **THEN** the AI service receives nothing (RG-12)

#### Scenario: A text in a shared preview asks nothing
- **GIVEN** a post of Reddit with its shared preview, whose capture note asks for nothing
- **WHEN** its analysis asks for a search and a comparison
- **THEN** the item answers no request
