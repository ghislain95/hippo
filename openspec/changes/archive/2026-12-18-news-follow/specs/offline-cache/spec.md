## ADDED Requirements

### Requirement: The copy holds the followed events and their threads
After each refresh of the editions, the app SHALL ask the list of the follows, then the thread of each follow that the copy does not hold or whose number of steps changed, and show each as soon as it is stored. A follow the list does not hold SHALL leave the copy. A server that answers `404` to the list SHALL change nothing (RG-97, RG-128).

#### Scenario: A first refresh brings the follows
- **GIVEN** an empty copy, and a server with two follows
- **WHEN** the app syncs
- **THEN** it asked the list once and each thread once, and the copy holds both

#### Scenario: A thread is asked again only when it grew
- **GIVEN** a copy that holds two follows of 3 and 1 steps, and a server that lists them with 4 and 1 steps, the second now stopped
- **WHEN** the app syncs
- **THEN** only the thread of the first was asked, and the copy shows the second stopped

#### Scenario: A follow no longer listed leaves the copy
- **GIVEN** a copy that holds two follows, and a server that lists the second only
- **WHEN** the app syncs
- **THEN** the copy holds the second only

#### Scenario: A server without follows changes nothing
- **GIVEN** a copy without follows, and a server that answers `404` to their list
- **WHEN** the app syncs
- **THEN** the state is up to date, the copy holds no follow and no error is shown

### Requirement: The follows never prevent the library from syncing
The library and the replay of the writes SHALL not wait for the follows. A list or a thread that cannot be read SHALL leave the copy as it was and the state of the sync unchanged, and be asked again after the next sync; a thread that cannot be read SHALL not prevent the others from being asked (RG-97).

#### Scenario: A failure of the follows keeps the sync up to date
- **GIVEN** a copy with a follow, and a server whose sync answers an item, whose list of follows answers `500`
- **WHEN** the app syncs
- **THEN** the item is in the copy, the state is up to date, and the follow is still there

#### Scenario: A thread the server cannot give does not hold back the others
- **GIVEN** a server that lists two follows, and answers the first thread by `500`, then by JSON that is not a follow
- **WHEN** the app syncs twice
- **THEN** the second follow is held after the first sync, and the first was asked at each

### Requirement: The follows follow the life of the copy
A copy of the former version SHALL be migrated with its rows, its token and its editions kept, and gain the follows at the next sync. A full resync of the library SHALL keep the follows, and a copy opened for another server or token SHALL lose them (RG-90, RG-92, RG-98).

#### Scenario: A copy of the former version gains the follows
- **GIVEN** a copy of schema version 5 with an item, its sync token and an edition
- **WHEN** the app opens it without network, then the server answers with a follow
- **THEN** the item and the edition were shown without network, the sync went on from its token, the edition was not asked again, and the copy holds the follow

#### Scenario: A full resync keeps the follows
- **GIVEN** a copy that holds a follow, and a server that refuses its token with `410`
- **WHEN** the app syncs everything again
- **THEN** the follow was readable all along

#### Scenario: Another token empties the follows
- **GIVEN** a copy that holds a follow
- **WHEN** it is opened with another token
- **THEN** it holds no follow
