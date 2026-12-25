# Delta for ink-drawings

## ADDED Requirements

### Requirement: A stroke of ink underlines the title of a block
Under « Ce matin », « À lire » and « Remonté à la surface », and under the title of each section of a fiche, a short stroke drawn by hand SHALL be in the ink of the thread. Where the parts of a screen enter by the scroll, it SHALL be drawn from its left end to its right as its title goes up the screen, from the bottom of what is seen to three quarters of it, and go back with the finger; at the end of the page every stroke SHALL be whole, however short the page. Everywhere else it SHALL be whole and still. It is a decoration: VoiceOver MUST NOT meet it, and it says nothing (ADR-0056).

#### Scenario: The stroke is drawn as its title goes up the screen
- **GIVEN** « À lire » below the visible area
- **WHEN** the user scrolls until its title is halfway of the way, stops for a minute, then scrolls back
- **THEN** half of the stroke stayed drawn, then nothing of it is

#### Scenario: Every stroke is whole at the end of the page
- **GIVEN** a last block whose title never leaves the bottom of the screen, then a page that does not scroll
- **WHEN** each is at its end
- **THEN** every stroke is whole

#### Scenario: Where nothing enters, the stroke is whole and still
- **WHEN** a morning is opened from « Matins précédents », then a fiche already read, and each is scrolled
- **THEN** every stroke is whole from the first drawing, and none moves

#### Scenario: VoiceOver does not meet the stroke
- **WHEN** the elements of Aujourd'hui, then of a fiche, are read in order
- **THEN** they are the same as without the strokes

#### Scenario: The scroll draws no stroke again
- **WHEN** Aujourd'hui, then a fiche of fifteen sections at its first reading, is scrolled from its top to its end
- **THEN** no stroke is drawn again by React, and nothing is written for one that is whole or not started
