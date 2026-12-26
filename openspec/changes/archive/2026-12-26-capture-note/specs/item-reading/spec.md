# item-reading Delta

## ADDED Requirements

### Requirement: The detail of an item carries the two texts of its note
The complete `Item` SHALL carry `note_left_out`, what its capture note made its analysis leave out, and `note_added`, what the note adds to its content, each null without any. An item summary SHALL NOT carry them, and the full-text search SHALL NOT look into them: the note itself is searched already (RG-95, RG-145, RG-155, ADR-0017).

#### Scenario: An item answers the two texts of its note
- **GIVEN** an analysed link whose `note_left_out` is « le bootcamp » and whose `note_added` is « Fictor déjà testé »
- **WHEN** the user reads it
- **THEN** the answer holds both texts

#### Scenario: An item without them answers null
- **WHEN** the user captures a link with a capture note, then reads it before any analysis
- **THEN** both answers hold `note_left_out` and `note_added` as null

#### Scenario: The lists do not carry the two texts
- **GIVEN** an item with both texts
- **WHEN** the user lists the items
- **THEN** no entry has a `note_left_out` nor a `note_added` member

#### Scenario: A word that only the two texts hold finds nothing
- **GIVEN** an item whose `note_left_out` alone holds the word `zanzibar`
- **WHEN** the user searches `zanzibar`
- **THEN** the answer lists no item

### Requirement: The detail of an item carries the requests of its note
The complete `Item` SHALL carry `requests`, one at most of each kind, `web` first, empty without any. Each SHALL give its `kind`; its `state`, one of `waiting`, `postponed`, `nothing`, `no_fiche`, `not_sent` and `answered`, with the date it began; `asked`, the question or the words to compare with, null once the note no longer asks; and `answer`, null without any, with its own question, its date, and the sentences with their pages, or for each fiche compared its identifier and its rows. A removed answer SHALL NOT be told. An item summary SHALL NOT carry them (RG-145, RG-158, ADR-0017).

#### Scenario: An item answers its requests
- **GIVEN** an item with an answered search, and a comparison that waits
- **WHEN** the user reads it
- **THEN** `requests` holds the search with its question, its date and its sentences, then the comparison, `waiting`, with an `answer` null

#### Scenario: A former answer stays beside a new request
- **GIVEN** an item answered for a question, whose new question waits
- **WHEN** the user reads it
- **THEN** its request is `waiting` with the new question in `asked`, and its `answer` holds the former question, date and sentences

#### Scenario: An item without request answers an empty list
- **WHEN** the user captures a link with the note « cherche le prix », then reads it before any analysis
- **THEN** both answers hold `requests` empty

#### Scenario: The lists do not carry the requests
- **GIVEN** an item with an answered request
- **WHEN** the user lists the items
- **THEN** no entry has a `requests` member

### Requirement: What was found at the request of the note is searched
The full-text search SHALL look into the sentences found for a request, as it does into those of the supplement, and SHALL follow each change of either. Neither the question, the names of the sites, the addresses nor the rows of a comparison SHALL be searched (RG-95, RG-158).

#### Scenario: A word that only a requested search gave finds the item
- **GIVEN** an item with a supplement that alone holds `quokka` and an answered search that alone holds `zanzibar`
- **WHEN** the user searches each word, then removes the answer and searches each again
- **THEN** both find the item, then `quokka` only

#### Scenario: A removed supplement leaves the requested sentences searched
- **GIVEN** the same item
- **WHEN** the user removes its supplement and searches each word
- **THEN** `zanzibar` finds the item, and `quokka` nothing

#### Scenario: A row of a comparison finds nothing
- **GIVEN** an item whose comparison alone holds the word `zanzibar`
- **WHEN** the user searches `zanzibar`
- **THEN** the answer lists no item
