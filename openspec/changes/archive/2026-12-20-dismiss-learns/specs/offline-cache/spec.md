## ADDED Requirements

### Requirement: The copy holds the proposals of less room
Each refresh of the editions SHALL store the proposals of less room as the list answers them, replacing those held; a failure SHALL keep those held. A proposal answered by the server SHALL leave the copy at once. A copy opened for another server or token SHALL lose them; a full resync SHALL keep them (RG-90, RG-141).

#### Scenario: A proposal arrives with the list
- **GIVEN** a copy without proposal, and a server whose list proposes « Java et JVM »
- **WHEN** the app syncs
- **THEN** the copy holds that proposal

#### Scenario: A proposal declined on the other iPhone leaves
- **GIVEN** a copy that holds a proposal, and a server whose list no longer holds it
- **WHEN** the app syncs
- **THEN** the copy holds no proposal

#### Scenario: Without network the proposals are kept
- **GIVEN** a copy that holds a proposal, and a server that does not answer
- **WHEN** the app is opened again
- **THEN** the copy still holds it

#### Scenario: Another token loses the proposals
- **GIVEN** a copy that holds a proposal
- **WHEN** it is opened with another token
- **THEN** the copy holds no proposal

### Requirement: The copy holds the close events with their edition
An edition held SHALL keep its close events as the server answered them, readable offline, and an edition answered without them SHALL be read with none (RG-124, RG-140).

#### Scenario: Close events are read offline
- **GIVEN** a copy that holds an edition with a close event, and a server that does not answer
- **WHEN** Aujourd'hui is shown
- **THEN** the line of that close event is shown, with its articles

#### Scenario: An edition of a former server has no close event
- **GIVEN** a server of the former version, whose editions have no close events
- **WHEN** the app syncs and shows its edition
- **THEN** the edition is shown, without any close line
