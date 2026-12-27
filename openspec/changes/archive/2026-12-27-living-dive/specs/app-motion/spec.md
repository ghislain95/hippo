# Spec Delta

## MODIFIED Requirements

### Requirement: What follows the scroll moves with it
A drawing that follows the scroll of a screen SHALL move by a fixed share of the distance scrolled, and be at its place when the screen is at its top; or, where the page has a line drawn for it, keep to that line at one height of the screen, as the mascot of « Plonger » does; or be drawn as the page goes, as the ink thread of Aujourd'hui and the stroke under the title of a block are. It SHALL stop with the finger, and go back the same way. What follows the speed of a scroll instead, as the blocks of the shelves and those of Aujourd'hui do, SHALL be back at its place within half a second once the scroll stops. What only floats behind a page and marks no place of it, as the dust of « Plonger », MAY be carried by the way the scroll makes instead of standing at a share of it: each step held to that of a fast finger, back the same way under a finger, and never shaken by a list sent elsewhere (ADR-0051).

#### Scenario: A drawing follows the scroll by its share
- **GIVEN** a drawing that follows a screen by a quarter
- **WHEN** the screen is scrolled by 200 points, then back to its top
- **THEN** the drawing moves by 50 points, then is back at its place

#### Scenario: Under a native bar, a drawing is at rest at the top of the screen
- **GIVEN** a drawing that follows by a quarter a screen whose top is 100 points above zero, under a native bar
- **WHEN** the screen is at its top, then scrolled by 200 points
- **THEN** the drawing is at its place, then moved by 50 points

#### Scenario: What floats is not shaken by a list sent elsewhere
- **GIVEN** what floats behind a list, carried by its scroll
- **WHEN** a finger scrolls by 40 points and back, then the app sends the list 5 000 points away in one image
- **THEN** it moves with the finger and is back where it was, then moves by what a fast finger does in one image, no more
