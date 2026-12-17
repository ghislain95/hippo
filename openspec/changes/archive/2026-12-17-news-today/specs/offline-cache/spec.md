# offline-cache Delta

Further terms used below: an **edition** is an answer of `GET /api/editions/{date}`; the **list** is the answer of `GET /api/editions` (`edition-reading`); the requests about the editions are counted apart from those of `GET /api/sync`.

## ADDED Requirements

### Requirement: The copy holds the editions of the last seven days
After each sync the server answered, but for a refused token, the app SHALL ask the list, then each listed edition that the copy does not hold as it was made, the latest first, and show each as soon as it is stored. An edition that the copy holds SHALL not be asked again. One that the list does not hold SHALL leave the copy (RG-97, RG-124).

#### Scenario: A first sync brings the editions
- **GIVEN** an empty copy, and a server with three editions
- **WHEN** the app syncs
- **THEN** the app asked the list once, then the three editions, the latest first, and the copy holds them

#### Scenario: A later sync asks only for what is new
- **GIVEN** a copy that holds the editions of 14 and 15 December, and a server that lists them with the one of 16 December
- **WHEN** the app syncs twice
- **THEN** the edition of 16 December was asked once, the two others never

#### Scenario: An edition made again replaces the one held
- **GIVEN** a copy that holds the edition of the day, and a server put back from a backup that made it again at another time
- **WHEN** the app syncs
- **THEN** the copy holds the new one only

#### Scenario: An edition no longer listed leaves the copy
- **GIVEN** a copy that holds two editions, and a server that lists the second only
- **WHEN** the app syncs
- **THEN** the copy holds the second only

#### Scenario: An edition read on another iPhone is read here
- **GIVEN** a copy that holds the edition of the day, not read, and a server that now lists it with a `read_at`
- **WHEN** the app syncs
- **THEN** the copy gives it as read, without asking for it again

### Requirement: The editions never prevent the library from syncing
The library, its sync when a screen asks for one, and the replay of the writes SHALL not wait for the editions: a sync ends with the library, and one asked meanwhile starts at once. A list or an edition that cannot be read SHALL leave the copy as it was and the state of the sync unchanged, and be asked again after the next sync. An edition that the server answers by an error or by anything else than an edition SHALL not prevent the others from being asked; without answer, the rest SHALL be left to the next sync. A library that fails to sync for another reason than the network or the token SHALL not keep the editions away (RG-97).

#### Scenario: A failure of the editions keeps the sync up to date
- **GIVEN** a copy with an edition, and a server whose sync answers an item and whose list answers `500`
- **WHEN** the app syncs
- **THEN** the item is in the copy, the state is up to date, and the edition is still there

#### Scenario: An edition cut by the network comes at the next sync
- **GIVEN** a server that lists three editions, answers the latest, then nothing for the second
- **WHEN** the app syncs, then syncs again with a server that answers
- **THEN** the copy holds the latest after the first sync, whose third edition was not asked, the three after the second, and the latest was asked once

#### Scenario: An edition the server cannot give does not hold back the others
- **GIVEN** a server that lists two editions, and answers the latest by `500`, by `404`, by JSON that is not an edition, then by a body that is not JSON
- **WHEN** the app syncs, then syncs again with a server that answers
- **THEN** the copy holds the other one after the first sync, both after the second, and the other was asked once

#### Scenario: The library does not wait for the editions
- **GIVEN** a server that lists an edition and does not answer it
- **WHEN** a screen asks for a sync, then an item is pinned
- **THEN** the sync ended with the library up to date, the pin was sent, and the sync that followed cancelled the request of the edition, then asked it again

#### Scenario: A failed library still brings the edition
- **GIVEN** a server whose `GET /api/sync` answers `500` and which lists an edition
- **WHEN** the app syncs
- **THEN** the state is failed and the copy holds the edition

#### Scenario: A server without editions changes nothing
- **GIVEN** a server older than the app, which answers `404` to the list
- **WHEN** the app syncs
- **THEN** the state is up to date, the copy holds no edition and no error is shown

#### Scenario: An answer that is not an edition is not stored
- **GIVEN** a server that lists an edition and answers it without its sections, or with an event, an article or a sentence that is not one
- **WHEN** the app syncs
- **THEN** the copy does not hold it, and the state is up to date

#### Scenario: Going to the background stops the editions
- **GIVEN** a sync whose library is up to date and whose edition has not been answered
- **WHEN** the app goes to the background
- **THEN** that request is cancelled and the state stays up to date

### Requirement: An edition leaves the iPhone after its seven days
When the copy is opened, and at each sync, the editions older than the six days before today, in Paris, SHALL be deleted from it, with or without network. The app SHALL never show one (RG-124).

#### Scenario: An old copy loses its editions without network
- **GIVEN** a copy that holds the editions of 10 to 16 December, and a server that does not answer
- **WHEN** the app is opened on 20 December, then on 24 December
- **THEN** the copy holds those of 14 to 16 December, then none, and no file of the copy opened again gives a title of the others

### Requirement: The editions follow the life of the copy
A copy of the former version SHALL be migrated with its rows and its token kept. A full resync of the library SHALL keep the editions, and a copy opened for another server or token SHALL lose them (RG-90, RG-98).

#### Scenario: A copy of the former version gains the editions
- **GIVEN** a copy of schema version 2 with an item and its sync token, and another one whose full resync was interrupted after a page
- **WHEN** the app opens each, then syncs
- **THEN** both kept their item when opened, the first synced from its token, the resync of the second went on from its cursor, and each holds the edition listed

#### Scenario: A full resync keeps the editions
- **GIVEN** a copy that holds an edition, and a server that refuses its token with `410`
- **WHEN** the app syncs
- **THEN** the edition was readable all along, and was not asked again

#### Scenario: Another token empties the editions
- **GIVEN** a copy that holds an edition
- **WHEN** it is opened with another token
- **THEN** it holds no edition
