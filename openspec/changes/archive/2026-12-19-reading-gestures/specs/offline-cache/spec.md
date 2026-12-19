# Spec Delta

## ADDED Requirements

### Requirement: The copy holds the swipe setting of « À lire »
After each sync the server answered, but for a refused token, the app SHALL ask the swipe setting of « À lire » and store it, after the setting of the edition; a failure of either SHALL keep the one held and not keep the other from being asked, and change nothing of the sync. Without any setting held, the defaults SHALL be used (`read` on the right, `pin` on the left). A read that started before Réglages kept a change SHALL not store over it. A copy opened for another server or token SHALL lose it; a full resync SHALL keep it (RG-90, RG-97, RG-137).

#### Scenario: The setting of « À lire » chosen on the other iPhone arrives
- **GIVEN** a copy with the defaults, and a server whose setting of « À lire » is `{"right":"annotate","left":"none"}`
- **WHEN** the app syncs
- **THEN** the copy holds `{"right":"annotate","left":"none"}` for « À lire », and the setting of the edition is unchanged

#### Scenario: Without network the last setting of « À lire » is kept
- **GIVEN** a copy that holds `{"right":"pin","left":"read"}` for « À lire », and a server that does not answer
- **WHEN** the app is opened again
- **THEN** the setting of « À lire » is still `{"right":"pin","left":"read"}`

#### Scenario: A failure of the setting of the edition does not keep the other from arriving
- **GIVEN** a copy with the defaults, and a server that answers `500` to the setting of the edition and `{"right":"correct","left":"pin"}` to the setting of « À lire »
- **WHEN** the app syncs
- **THEN** the copy holds `{"right":"correct","left":"pin"}` for « À lire », and the defaults for the edition

#### Scenario: A server without the setting of « À lire » leaves the defaults
- **GIVEN** a copy with the defaults, and a server that answers `404` to `/api/item-gestures`
- **WHEN** the app syncs
- **THEN** the sync succeeded, and the setting of « À lire » is still the defaults

#### Scenario: A read older than a change of « À lire » does not overwrite it
- **GIVEN** a sync whose read of the setting of « À lire » waits, the server holding `{"right":"read","left":"pin"}`
- **WHEN** Réglages keeps `{"right":"none","left":"pin"}` from the server, then the read answers
- **THEN** the copy holds `{"right":"none","left":"pin"}`

#### Scenario: Another token loses the setting of « À lire »
- **GIVEN** a copy that holds `{"right":"annotate","left":"none"}` for « À lire »
- **WHEN** it is opened with another token
- **THEN** the setting of « À lire » is the defaults

### Requirement: An older copy keeps the swipe setting of the edition it holds
A copy of the former version SHALL be migrated with the swipe setting of the edition it holds, its library and its sync token kept; it SHALL hold no setting of « À lire » until the next sync brings one (RG-97, RG-134, RG-137).

#### Scenario: A copy of the former version keeps its setting of the edition
- **GIVEN** a copy of schema version 7 that holds `{"right":"follow","left":"dismiss"}` for the edition, with an item and its sync token
- **WHEN** the app opens it without network
- **THEN** the setting of the edition is still `{"right":"follow","left":"dismiss"}`, the setting of « À lire » is the defaults, and the item is shown
