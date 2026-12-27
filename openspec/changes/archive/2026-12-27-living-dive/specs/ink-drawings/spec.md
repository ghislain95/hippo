# Spec Delta

## MODIFIED Requirements

### Requirement: The body of the mascot undulates as one drawing
Awake, reading or diving, wherever it moves by itself, the mascot SHALL undulate from the neck to the tail, the more the nearer to the tail, its head keeping its shape; asleep it SHALL not. On the line of « Plonger » it SHALL undulate by the way that the scroll makes it go, and by itself as well for the minute that a decoration lives. It MUST look like one drawing at every moment: no part missing, no step in its outline. It SHALL neither start nor stop with a jump: at rest its body has the shape it has at the start and at the end of a movement, and on a line the one it had when it stopped (ADR-0051, ADR-0056).

#### Scenario: The body undulates and the head does not
- **GIVEN** the mascot awake on the screen shown
- **WHEN** one loop of its movement passes
- **THEN** its tail went to one side then to the other, its middle less than its tail, and its head kept its shape

#### Scenario: The strips meet at every moment
- **GIVEN** the mascot awake, reading, then diving, at each height the app draws it
- **WHEN** its movement is looked at sixty times over a loop
- **THEN** the edge of each strip is on the edge of the next one, to a tenth of a point

#### Scenario: The strips cover the whole drawing
- **WHEN** the mascot is drawn awake, reading, then diving, at each height the app draws it
- **THEN** its strips cover its drawing from one end to the other, without any gap

#### Scenario: The body starts and rests without a jump
- **WHEN** the mascot starts to move, then has moved for a minute
- **THEN** its body has the same shape before the first moment and after the last

#### Scenario: On a line the body stops as it is
- **GIVEN** the mascot on the line of « Plonger », the screen shown
- **WHEN** the screen is scrolled, then left alone until the minute is over
- **THEN** its body goes on undulating from the shape the scroll gave it, then keeps the last one, without a jump
