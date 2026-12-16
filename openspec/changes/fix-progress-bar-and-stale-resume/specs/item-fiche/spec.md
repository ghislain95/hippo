# item-fiche

## MODIFIED Requirements

### Requirement: The position is measured on the template only
The position SHALL be how far the top of the visible area went from the top of the content towards the point where the end of the template shows, from 0 to 1; what lies below the template (annotations, capture note, original) MUST NOT count; a progress bar SHALL show it, right under the navigation bar whatever the scroll (RG-75, RG-76).

#### Scenario: Scrolling to the end of the template is the whole fiche
- **GIVEN** a fiche whose template ends 3 000 points down a content of 4 000, in a visible area of 800
- **WHEN** it is scrolled to 1 100, then to 2 200, then to 3 200
- **THEN** the progress bar shows 50 %, then 100 %, then 100 %

#### Scenario: The progress bar stays under the native bar
- **GIVEN** a fiche taller than the screen, opened under a native bar
- **WHEN** it is scrolled down
- **THEN** the progress bar is right under the native bar, as before the scroll

### Requirement: Reopening a fiche in progress offers to resume
Opening a fiche « En cours » whose position is 1 % or more SHALL show « Reprendre à N % » at the top of the content, under the progress bar, which scrolls the fiche to that position; its ✕, or any scroll by the user, SHALL remove it, and so SHALL another analysis that replaces the open fiche. The position resumed SHALL be the one recorded, not the rounded percentage shown, in the fiche as it is laid out once the offer is gone: resuming alone MUST NOT mark the fiche « Lu » (RG-62, RG-75, RG-76).

#### Scenario: Reprendre scrolls to the position
- **GIVEN** an item in progress at 40 % with a fiche
- **WHEN** its fiche is opened and « Reprendre à 40 % » is pressed
- **THEN** the fiche is scrolled to 40 % and the offer is gone

#### Scenario: The height of the offer does not move the position resumed
- **GIVEN** an item in progress at 50 % whose fiche is barely taller than the visible area
- **WHEN** its fiche is opened and « Reprendre à 50 % » is pressed
- **THEN** the fiche is at 50 % once the offer is gone

#### Scenario: Resuming near the end does not read the fiche
- **GIVEN** an item in progress at 94.6 % whose fiche is barely taller than the visible area
- **WHEN** its fiche is opened, « Reprendre à 95 % » is pressed and the fiche is left
- **THEN** no position is sent to the server and the item is still « En cours »

#### Scenario: The offer goes with its ✕ or a scroll
- **GIVEN** an item in progress at 40 % opened twice
- **WHEN** the ✕ of the offer is pressed the first time, and the fiche is scrolled the second time
- **THEN** the offer is gone both times, and the fiche was not moved to 40 %

#### Scenario: The offer goes when the fiche is analysed again
- **GIVEN** an item in progress at 40 % whose fiche is open, « Reprendre à 40 % » shown
- **WHEN** a sync brings another analysis of the item, its position back to 0
- **THEN** the offer is gone, and no position is sent to the server when the fiche is left
