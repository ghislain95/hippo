## ADDED Requirements

### Requirement: The title is queued and shown at once
A title of the user, and Hippo's put back, SHALL be written to the queue as a field of its own, shown at once by the copy, its lists and its search, and sent by the replay as `PATCH` with `title` alone, with or without network. The copy SHALL show what the server will answer: the title, the one Hippo gave, and whether it was changed; the title Hippo draws from a note changed without network (RG-26) comes with the sync. A kept article with a title of its user SHALL NOT be undone as if it held nothing (RG-102, RG-125, RG-163, ADR-0018).

#### Scenario: A title written without network
- **GIVEN** a copy holding an item, and a server that does not answer
- **WHEN** the user changes its title
- **THEN** the lists and the search of the copy show the new one at once, and the queue holds one pending write with `title`

#### Scenario: The title of Hippo put back without network
- **GIVEN** an item whose title the user changed, and a server that does not answer
- **WHEN** the user puts Hippo's back
- **THEN** the copy shows Hippo's title, not changed by the user, and the pending write is `{"title": null}`

#### Scenario: An older server says nothing of its title
- **GIVEN** a copy whose items were answered by a server without `given_title`
- **WHEN** a fiche is opened
- **THEN** its title is shown as Hippo's

### Requirement: The queue keeps what waits when it learns the title
A queue written by a former version of the app SHALL take titles once opened by this one, every write that waited being kept, in its order (RG-102).

#### Scenario: Writes that waited before the title are still there
- **GIVEN** a queue of the former version holding a pin, a note and a position to send
- **WHEN** this version opens it, and a title is written
- **THEN** the queue holds the three writes in their order, then the title
