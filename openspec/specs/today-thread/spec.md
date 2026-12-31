# today-thread Specification

## Purpose
The ink thread that links the blocks of Aujourd'hui under its scene: where it is drawn, how the scroll draws it, and the mascot that swims at its tip. It carries no information.

## Requirements

### Requirement: An ink thread links the blocks of Aujourd'hui
Under the scene, an ink thread SHALL cross the page in the room before the edition, between its sections, then before « Reprendre la lecture », « À lire » and the item that comes back up, from one side to the other in turn, so that it reads as one line that passes behind the blocks. It MUST NOT be drawn behind a text. It SHALL be there only between blocks that are shown, change neither their order nor what they say, be hidden from VoiceOver, and not be on the previous mornings (RG-122, RG-124, RG-151).

#### Scenario: The thread crosses from side to side
- **GIVEN** an edition with « Tu suis » and its two sections, an item in progress, items to read and an item that comes back up
- **WHEN** Aujourd'hui is shown
- **THEN** the thread is in the six rooms before them, each one starting on the side where the one before ended

#### Scenario: A block that is not there leaves no thread
- **GIVEN** no item in progress and no edition
- **WHEN** Aujourd'hui is shown with items to read, then one of them is started
- **THEN** the thread is before « À lire » only, then before « Reprendre la lecture » and « À lire », still from side to side

#### Scenario: The thread is never behind a text
- **WHEN** Aujourd'hui is shown with all its blocks, on the narrowest and the widest iPhone
- **THEN** no text is in a room of the thread, and the thread is in no block

#### Scenario: The previous mornings have no thread
- **WHEN** an edition is opened from « Matins précédents »
- **THEN** its sections follow each other as before, without any thread

#### Scenario: VoiceOver does not meet the thread
- **WHEN** the elements of Aujourd'hui are read in order
- **THEN** they are those of its blocks, and nothing of the thread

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

### Requirement: The thread gives way to the text and to stillness
With reduced motion the thread SHALL be drawn whole and still, without a mascot. At the accessibility text sizes there SHALL be no thread, and the blocks SHALL keep the distance they had without it (ADR-0051).

#### Scenario: With reduced motion the thread is whole and still
- **GIVEN** iOS set to reduce motion
- **WHEN** Aujourd'hui is shown, then scrolled to its end
- **THEN** every crossing is whole from the first drawing, nothing of it moves, and no mascot swims there

#### Scenario: At the accessibility text sizes there is no thread
- **WHEN** Aujourd'hui is shown at an accessibility text size
- **THEN** no room is kept for the thread, and the blocks follow each other as before
