# offline-cache Delta

## ADDED Requirements

### Requirement: The copy holds and searches the requests of a note
The copy SHALL keep the `requests` of an item as the sync gives them, and a search of the copy SHALL find an item by a word of the sentences found for a request, as the server does. An item without the member, of an older server or an older app, SHALL be read as one without request, and no copy SHALL be emptied nor synced again for it (RG-95, RG-97, RG-158).

#### Scenario: A word that only a requested search gave finds the item offline
- **GIVEN** a copy that holds an item whose requested search alone holds `zanzibar`
- **WHEN** the copy is searched for `zanzibar`, then once a sync answered the item without this answer
- **THEN** the item is found, then nothing is

#### Scenario: An item of an older server has no request
- **GIVEN** a copy that holds an item without the `requests` member
- **WHEN** its fiche is opened
- **THEN** the fiche is shown whole, without « Cherché à ta demande » nor « Comparé à ta demande »
