# item-fiche

## ADDED Requirements

### Requirement: The title moves to the bar once the header is scrolled past
The native bar of a fiche SHALL show the title of the item once the end of the fiche's header (category path, title, meta line, tags) is under the bar, and SHALL show no title while any of that header is visible below it.

#### Scenario: The title comes to the bar when the header goes under it
- **GIVEN** a fiche opened under a native bar, its header visible
- **WHEN** the fiche is scrolled until the end of the header is level with the bottom of the bar, then one point further
- **THEN** the bar shows no title the first time, and the title of the item the second time

#### Scenario: The title leaves the bar when the header comes back
- **GIVEN** a fiche scrolled past its header, its title in the bar
- **WHEN** the fiche is scrolled back to its top
- **THEN** the bar shows no title

## MODIFIED Requirements

### Requirement: Reopening a fiche in progress offers to resume
Opening a fiche « En cours » whose position is 1 % or more SHALL show a floating « Reprendre à N % », which scrolls the fiche to that position; its ✕, or any scroll by the user, SHALL remove it. The position resumed SHALL be the one recorded, not the rounded percentage shown, in the fiche as it is laid out once the offer is gone: resuming alone MUST NOT mark the fiche « Lu » (RG-75, RG-76).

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
