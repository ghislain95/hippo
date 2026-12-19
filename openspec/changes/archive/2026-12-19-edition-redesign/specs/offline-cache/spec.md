# Spec Delta

## ADDED Requirements

### Requirement: The copy holds the state of the events of each edition
Each refresh of the editions SHALL store, for every edition held, the state of its events as the list answers it, without asking the edition again, and show it with the marks still in the queue. An edition held SHALL be shown with no event read nor dismissed until its state is known (RG-97, RG-123, RG-133).

#### Scenario: A dismissal made on the other iPhone arrives with the list
- **GIVEN** a copy that holds the edition of the day, and a server whose list gives its second event dismissed
- **WHEN** the app syncs
- **THEN** the copy gives that event dismissed and read, and the edition was not asked again

#### Scenario: A mark waiting is shown over the list
- **GIVEN** an event marked unread without network, and a server whose list gives it read
- **WHEN** a refresh ends before the mark is sent
- **THEN** the event is shown unread

### Requirement: The copy holds the swipe setting
After each sync the server answered, but for a refused token, the app SHALL ask the swipe setting and store it; a failure SHALL keep the one held, and change nothing of the sync. Without any setting held, the defaults SHALL be used. A copy opened for another server or token SHALL lose it; a full resync SHALL keep it (RG-90, RG-134).

#### Scenario: The setting chosen on the other iPhone arrives
- **GIVEN** a copy with the defaults, and a server whose setting is `{"right":"keep","left":"none"}`
- **WHEN** the app syncs
- **THEN** the copy holds `{"right":"keep","left":"none"}`

#### Scenario: Without network the last setting is kept
- **GIVEN** a copy that holds `{"right":"follow","left":"dismiss"}`, and a server that does not answer
- **WHEN** the app is opened again
- **THEN** the setting is still `{"right":"follow","left":"dismiss"}`

#### Scenario: Another token loses the setting
- **GIVEN** a copy that holds `{"right":"follow","left":"none"}`
- **WHEN** it is opened with another token
- **THEN** the setting is the defaults

### Requirement: The editions of an older copy are asked again for their identifiers
A copy of the former version SHALL be migrated with its library, its sync token, its editions and their read marks kept, and the next refresh SHALL ask each edition again, for the identifiers of its events. Until then, its events SHALL open, without read, unread nor dismissal offered (RG-97, RG-122, RG-124).

#### Scenario: A copy of the former version gets its editions again
- **GIVEN** a copy of schema version 6 with an item, its sync token and an edition read
- **WHEN** the app opens it without network, then syncs
- **THEN** the item and the edition were shown without network, the sync went on from its token, and the edition is held again, still read, with an identifier for each event
