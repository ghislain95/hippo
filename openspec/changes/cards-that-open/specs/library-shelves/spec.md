# Delta for library-shelves

## ADDED Requirements

### Requirement: The neighbours of a tile make room
When a page grows from a tile, the tile beside it SHALL slide away to its side, the lines above go up and those below down, with what they unfold, the nearest by some 30 points and the others by less, fading to a quarter, in 460 ms. The tile touched SHALL keep its place, wherever a sync puts it while its page is open. All SHALL come back as the shelves do, and be at their place and whole whenever the shelves are what the user can touch. Nothing SHALL move with reduced motion, nor when a tile unfolds (RG-131, ADR-0051).

#### Scenario: The neighbours part as a tile opens
- **GIVEN** three lines of two tiles
- **WHEN** the left tile of the second line, a category without subcategory, is touched
- **THEN** the tile beside it goes to the right, the first line up, the third down, all fading, and the tile touched does not move

#### Scenario: The neighbours come back with the shelves
- **GIVEN** the page opened from that tile
- **WHEN** the user starts to go back
- **THEN** each neighbour comes back to its place, whole, before the return is over

#### Scenario: The tile touched keeps its place when a sync puts another one before it
- **GIVEN** the page opened from the first tile, and a sync that brings a category shown before it
- **WHEN** the user starts to go back
- **THEN** the tile touched is whole and at its place, and its neighbours of now come back to theirs

#### Scenario: The neighbours are never left apart
- **GIVEN** a tile whose page does not open, and a page left without iOS telling of any movement
- **WHEN** a second has passed, and the shelves are shown
- **THEN** every tile is at its place, whole

#### Scenario: A tile that unfolds moves no neighbour
- **WHEN** a tile with subcategories is touched, twice
- **THEN** no other tile is given a movement

#### Scenario: The neighbours stay still with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** a tile opens its page
- **THEN** no tile moves nor fades
