## MODIFIED Requirements

### Requirement: The thread is drawn by the scroll
The thread SHALL be drawn as the page is scrolled, its tip at one height of the screen, stop when the page stops, and go back up with it. At the end of the page the whole thread SHALL be drawn, however little is under its last room. No image SHALL be made nor drawn again by the scroll, and nothing SHALL move once the page is still, save when a block that comes under its end makes it longer: the tip then goes to its new place by itself, in less than a third of a second; and save what a fast scroll moved (`today`), back at its place within half a second. A room SHALL move with the block under it, and the first one SHALL draw nothing above its own place (ADR-0051).

#### Scenario: The tip stops with the finger and goes back with it
- **GIVEN** Aujourd'hui scrolled until the tip is in the middle of a room
- **WHEN** the page rests for a minute, then is scrolled back by the height of the room
- **THEN** half of the crossing stayed drawn, then nothing of it is

#### Scenario: The whole thread is there at the end of the page
- **GIVEN** a page whose last block is shorter than half the screen, then a page shorter than the screen
- **WHEN** each is shown at its end
- **THEN** every crossing is drawn whole

#### Scenario: A page that grows under its end takes the tip back gently
- **GIVEN** Aujourd'hui at its end, the whole thread drawn
- **WHEN** one more block, or many, come under the last one
- **THEN** the tip goes back up in less than a third of a second, not in one image, and as gently however much came; no mascot is seen on its way

#### Scenario: The scroll draws no room again
- **GIVEN** Aujourd'hui with all its blocks
- **WHEN** it is scrolled from its top to its end by forty steps
- **THEN** no block and no room of the thread was rendered again

#### Scenario: A fast scroll takes the thread with its blocks
- **GIVEN** Aujourd'hui with all its blocks
- **WHEN** it is thrown down, then up, at 3 000 points a second
- **THEN** at each image no room goes over the block above it nor the one under it, and nothing of the first room is drawn above its place
