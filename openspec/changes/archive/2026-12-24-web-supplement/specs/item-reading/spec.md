# item-reading

## ADDED Requirements

### Requirement: The detail of an item carries its supplement
The complete `Item` SHALL carry `web_supplement`, null without any: `searched_at`, the date of the search, and `sentences`, one to six in their order, each with its `text` and its `sources`, one to three pages with `site` and `url`. An item summary SHALL NOT carry it (RG-143, RG-145, ADR-0017).

#### Scenario: An item answers its supplement
- **GIVEN** an item whose web search kept two sentences, the second one with two pages
- **WHEN** the user reads it
- **THEN** `web_supplement` holds the date of the search and the two sentences in their order, with one and two sources

#### Scenario: An item without supplement answers null
- **WHEN** the user captures a link, then reads it
- **THEN** both answers hold `web_supplement` as null

#### Scenario: The lists do not carry the supplement
- **GIVEN** an item with a supplement
- **WHEN** the user lists the items
- **THEN** no entry has a `web_supplement` member

### Requirement: The supplement is searched
The full-text search SHALL look into the sentences of the supplement, with the weight of the fiche, and SHALL follow each change of it. The names of the sites and the addresses SHALL NOT be searched (RG-95, RG-143).

#### Scenario: A word that only the web gave finds the item
- **GIVEN** an item whose supplement alone holds the word `zanzibar`
- **WHEN** the user searches `zanzibar`
- **THEN** the item is found

#### Scenario: A removed supplement is no longer searched
- **GIVEN** the same item, whose supplement the user removed
- **WHEN** the user searches `zanzibar`
- **THEN** no item is found

#### Scenario: A change of tag keeps the supplement searched
- **GIVEN** the same item with its supplement
- **WHEN** a tag is added to it, then renamed, and the user searches `zanzibar`
- **THEN** the item is found

#### Scenario: The name of a site finds nothing
- **GIVEN** an item whose supplement cites the site `quokka.example`, a word no text holds
- **WHEN** the user searches `quokka`
- **THEN** no item is found

#### Scenario: The items of before the update are still found
- **GIVEN** a database of before the update, with an analysed item whose fiche holds `sourdough`
- **WHEN** the service starts with the update and the user searches `sourdough`
- **THEN** the item is found
