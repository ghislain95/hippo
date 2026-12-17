## ADDED Requirements

### Requirement: The changes of the shopping list are queued and shown at once
Each gesture on the shopping list SHALL be written to the queue with its own change id, shown at once, and sent by the replay in the order made, 100 at a time, with or without network; the answered list SHALL replace the one held (RG-102, RG-109, ADR-0018).

#### Scenario: The list is changed without network
- **GIVEN** a list with épinards and lait de coco, and a server that does not answer
- **WHEN** épinards is ticked and « café » added, the app closed and opened again
- **THEN** épinards is ticked and « café » is there; once the server answers, it received both changes in one request, in order

#### Scenario: The answer brings what the other iPhone did
- **GIVEN** a list on which another iPhone ticked lait de coco
- **WHEN** épinards is ticked here, with network
- **THEN** both are shown ticked, and no sync was requested

#### Scenario: The app and the server apply a change alike
- **GIVEN** the cases shared with the server: each kind of change, alone and after another, on ids known, unknown and twice
- **WHEN** each is applied by the app
- **THEN** the list is the one the server answers

### Requirement: The shopping list is read after each sync
After each sync the server answered, the app SHALL ask the shopping list and replace the one it holds; an answer asked before the last accepted change SHALL be ignored; a failure SHALL change nothing, neither the list nor the state of the sync (RG-97, RG-109).

#### Scenario: A slow answer does not bring back an older list
- **GIVEN** a list asked, its answer held, and épinards ticked and accepted meanwhile
- **WHEN** the answer arrives, with épinards not ticked
- **THEN** épinards is still shown ticked

#### Scenario: A failed reading leaves the library up to date
- **GIVEN** a server that answers the sync and `500` for the list
- **WHEN** a sync runs
- **THEN** the state is up to date, the list held is still shown, and the editions are refreshed

### Requirement: A change of the list never blocks the rest of the queue
A change the server refuses with another `4xx` than `401`, `404`, `408` and `429` SHALL be dropped alone and said once; after a `404`, `408`, `429`, `5xx` or an unreadable answer the changes SHALL be kept and the replay SHALL go on with the writes of items and the captures; after a `401` or without answer everything SHALL be kept (RG-102, RG-109).

#### Scenario: One refused change is dropped and said once
- **GIVEN** three pending changes, the second of which the server refuses
- **WHEN** the replay runs twice
- **THEN** the first and the third are applied, « Un changement de la liste de courses n'a pas pu être appliqué. » is shown once, and the queue is empty

#### Scenario: A server without the list keeps its changes
- **GIVEN** a server that answers `404` for the list, a pending change and a pending pin
- **WHEN** the replay runs
- **THEN** the pin is accepted, the change is still in the queue and shown, and nothing is said

### Requirement: The shopping list follows the life of the copy and of the queue
The list held and its pending changes SHALL be kept by a full sync and by a new version of the copy or of the queue, and emptied for another server or token (RG-90, RG-92, RG-109).

#### Scenario: A full sync leaves the list
- **GIVEN** a list held and a pending change
- **WHEN** the server answers `410` and a full sync replaces the copy
- **THEN** the list and the change are still shown

#### Scenario: Another token empties the list
- **GIVEN** a list held and a pending change
- **WHEN** the app is opened with another token
- **THEN** neither is there, and nothing is sent

#### Scenario: An older queue learns the list and keeps what waits
- **GIVEN** a queue of the version before, with a pin, a finished edition and a capture waiting
- **WHEN** the app is opened
- **THEN** the three are still pending, and a change of the list can be queued
