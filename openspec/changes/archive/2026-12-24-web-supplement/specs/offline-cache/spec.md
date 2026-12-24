# offline-cache

## ADDED Requirements

### Requirement: The copy searches the supplement
A search of the copy SHALL find an item by a word of its supplement, as the server does, and SHALL follow each change of it. A copy of the former version SHALL be migrated with its rows and its token, the supplements it already holds being searched at once (RG-95, RG-97, RG-143).

#### Scenario: A word that only the web gave finds the item offline
- **GIVEN** a copy that holds an item whose supplement alone holds `zanzibar`
- **WHEN** the copy is searched for `zanzibar`
- **THEN** the item is found

#### Scenario: A supplement removed is no longer found
- **GIVEN** the same copy
- **WHEN** a sync answers the item without supplement, and the copy is searched for `zanzibar`
- **THEN** no item is found

#### Scenario: A supplement stored by the former app is searched after its update
- **GIVEN** a copy of the former schema version with its token, that holds an item synced with a supplement that alone holds `zanzibar`
- **WHEN** the copy is opened without network and searched for `zanzibar`
- **THEN** the item is found, and the next sync goes on from the token

#### Scenario: An item of an older server is searched as before
- **GIVEN** a copy that holds an item without the `web_supplement` member, whose fiche holds `sourdough`
- **WHEN** the copy is searched for `sourdough`
- **THEN** the item is found
