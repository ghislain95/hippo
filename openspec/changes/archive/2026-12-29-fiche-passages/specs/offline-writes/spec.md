## ADDED Requirements

### Requirement: A passage is queued and shown at once
A passage written or removed SHALL be queued, shown at once by the copy and sent alone, with or without network. Two passages of one item SHALL be two writes; a new write of the same passage SHALL replace the one that waits (RG-102, RG-164).

#### Scenario: Two passages are two writes
- **GIVEN** no network
- **WHEN** a passage is changed twice, and another annotated
- **THEN** both are shown at once, and when the server answers it receives two requests, the first passage with its last text

#### Scenario: A passage put back before it left
- **GIVEN** a passage changed without network
- **WHEN** it is put back, then the server answers
- **THEN** the text of Hippo was shown at once, and the server holds no record

#### Scenario: Two iPhones overwrite nothing
- **GIVEN** two iPhones without network, each changing another passage of the same item
- **WHEN** both have sent their writes, then synced
- **THEN** both show the two changes

#### Scenario: A server that does not know the passages says so once
- **GIVEN** a server that answers `400` to `passage`
- **WHEN** the write is sent
- **THEN** it leaves the queue, the text of Hippo is shown, and the app says once that a change was refused

#### Scenario: An analysis waits for the passages
- **GIVEN** a passage that waits in the queue
- **WHEN** « Réanalyser maintenant » is confirmed
- **THEN** the server receives the passage, then the analysis

### Requirement: The queue keeps what waits when it learns the passages
A queue written by a former version of the app SHALL take passages once opened by this one, every write that waited being kept, in its order (RG-102).

#### Scenario: Writes that waited before the passages are still there
- **GIVEN** a queue of the former version holding a pin, a title and a position to send
- **WHEN** this version opens it, and two passages are written
- **THEN** the queue holds the three writes in their order, then the two passages
