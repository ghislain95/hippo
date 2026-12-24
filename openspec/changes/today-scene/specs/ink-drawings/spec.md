# Delta for ink-drawings

## MODIFIED Requirements

### Requirement: The mascot has four poses and says nothing
The app SHALL draw its mascot in the pose it is asked for: awake, asleep, reading or diving. On a dark ground, in the dark theme or under a dark sky in the light one, its contour SHALL be edged in slate, so that its ink does not melt into the night. It SHALL keep its proportions at any height and be hidden from VoiceOver: it MUST NOT be the only bearer of an information.

#### Scenario: Each pose has its drawing in each theme
- **WHEN** the four poses are shown in the light theme, then in the dark one
- **THEN** eight different drawings are used, each at the proportions of its pose

#### Scenario: VoiceOver does not meet the mascot
- **WHEN** the mascot is shown in any pose
- **THEN** no accessibility element is offered

#### Scenario: The mascot keeps its edge under a night sky
- **GIVEN** the light theme
- **WHEN** the mascot is shown under the sky of the morning, then of the night
- **THEN** its drawing is the one without edge, then the one edged in slate
