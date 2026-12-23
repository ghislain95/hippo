## ADDED Requirements

### Requirement: The other categories of an item are not given to the AI
No request to the AI SHALL depend on the other categories of an item, public or private; a valid answer SHALL file the item as before, in its main category only, and SHALL leave the categories of an item corrected by hand as they are (RG-12, RG-50, RG-60, RG-61).

#### Scenario: Other categories change nothing that is sent
- **GIVEN** a public item queued again in « IA », and a private item in « Maison »
- **WHEN** the pass prepares the batch, then again once « Infra » is another category of the first and « Jardin » of the second
- **THEN** both requests are the same, byte for byte, and hold nothing of the private item

#### Scenario: A reanalysis keeps the categories given by hand
- **GIVEN** an `analyzed` item in « IA », and in « Infra » as another category given by hand, queued again
- **WHEN** the batch answers a valid response filing it in « Dev »
- **THEN** the item has its new fiche, is in « IA », and « Infra » is still its other category
