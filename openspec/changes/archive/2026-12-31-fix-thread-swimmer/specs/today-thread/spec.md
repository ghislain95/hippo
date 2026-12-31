## MODIFIED Requirements

### Requirement: The mascot swims at the tip of the thread
In a room, the mascot SHALL dive at the tip of the thread, turned to where it goes, its body undulating with the way it has made: it stops when the finger does, stays as long as a finger scrolls the page, and leaves while the page is thrown faster than the eye follows. Behind a block it is not seen. It SHALL be there only once the mascot of the scene has gone under the bar, and touching it does nothing (ADR-0051).

#### Scenario: The mascot is on the thread
- **GIVEN** Aujourd'hui scrolled past its scene
- **WHEN** the tip goes through a room by small steps, down then up
- **THEN** the mascot is on the line at each, turned to the side the thread goes to, and is not seen between two rooms

#### Scenario: The mascot of the thread waits for the one of the scene
- **GIVEN** Aujourd'hui at its top, with the edition right under its scene
- **WHEN** the tip goes through the first room while the mascot of the scene is still seen
- **THEN** the thread is drawn there without a mascot

#### Scenario: As a finger scrolls, the mascot is on the thread
- **GIVEN** Aujourd'hui scrolled past its scene
- **WHEN** the page is scrolled through a room at 740 points a second, then at 1,300
- **THEN** the mascot is on the line, whole, at every image where the tip is in the room

#### Scenario: Thrown, the page has no mascot on its thread
- **GIVEN** Aujourd'hui scrolled past its scene
- **WHEN** the page is thrown faster than 1,500 points a second, then slows down
- **THEN** the mascot leaves the thread, which is drawn as before, and is back once the page is slower

#### Scenario: The mascot of the thread rests with the page
- **GIVEN** the mascot in the middle of a room
- **WHEN** the page rests
- **THEN** neither its place nor its body moves
