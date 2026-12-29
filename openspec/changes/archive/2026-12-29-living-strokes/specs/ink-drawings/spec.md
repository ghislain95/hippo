# Delta

## MODIFIED Requirements

### Requirement: A stroke of ink underlines the title of a block
Under « L'édition du matin », « À lire » and « Remonté à la surface », under the title of each section of a fiche and of each block below it, and under the name of a step of « Pas à pas », a short stroke drawn by hand SHALL be in the ink of the thread: small even waves, then a dot at their right end. On Aujourd'hui, and in a fiche, at every opening and whatever was read of it, it SHALL be drawn from its left end to its right as its title goes up the screen, and go back with the finger as its title goes down, each time: it starts a tenth of what is seen above the bottom, its waves are whole a little above the middle, and its dot grows last, whole when the title is under a quarter of what is seen from the top. At the end of the page every stroke SHALL be whole, however short the page. In « Pas à pas » it SHALL draw itself, its dot last, when its page is first shown (`step-by-step`). Everywhere else it SHALL be whole and still. It is a decoration: VoiceOver MUST NOT meet it, and it says nothing (ADR-0056).

#### Scenario: The stroke is drawn as its title goes up the screen
- **GIVEN** « À lire » below the visible area
- **WHEN** the user scrolls until its title is halfway of the way, stops for a minute, then scrolls back
- **THEN** half of the stroke stayed drawn, then nothing of it is

#### Scenario: The dot comes last
- **GIVEN** a title below the visible area
- **WHEN** the user scrolls until it is in the middle of what is seen, then a fifth from its top
- **THEN** the wave is nearly whole and no dot is there, then the dot is whole

#### Scenario: Every stroke is whole at the end of the page
- **GIVEN** a last block whose title never leaves the bottom of the screen, then a page that does not scroll
- **WHEN** each is at its end
- **THEN** every stroke is whole, its dot included

#### Scenario: A fiche opened again draws its strokes, and takes them back
- **GIVEN** a fiche read up to 40 %, one « Lu », and one opened a moment ago then closed
- **WHEN** each is opened, scrolled to its end, back to its top, then down again
- **THEN** the stroke of a section below the first screen is not started, then whole, then not started, then drawn again

#### Scenario: Where nothing enters, the stroke is whole and still
- **WHEN** a stroke is in a page that draws none, as a previous morning, then in a fiche with reduced motion, scrolled to its end
- **THEN** every stroke is whole from the first drawing, and none moves

#### Scenario: VoiceOver does not meet the stroke
- **WHEN** the elements of Aujourd'hui, then of a fiche, are read in order
- **THEN** they are the same as without the strokes

#### Scenario: The scroll draws no stroke again
- **WHEN** Aujourd'hui, then a fiche of fifteen sections at its first reading, is scrolled from its top to its end
- **THEN** no stroke is drawn again by React, and nothing is written for one that is whole or not started
