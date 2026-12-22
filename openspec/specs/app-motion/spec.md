# app-motion Specification

## Purpose
Says what moves in the app and what does not: a control that gives way under the finger, content that enters once, a drawing that follows the scroll, and how each behaves when iOS is set to reduce motion. No information is carried by a movement alone. Every scenario runs in jest; what only a device can show is listed in the design of the change.

## Requirements

### Requirement: What is pressed gives way under the finger
A button, a card or a row that opens something SHALL be drawn at 97 % of its size while a finger holds it, and come back to its size once let go (ADR-0051). The press SHALL show 50 ms after the touch, in size and in colour, so that a scroll which takes the touch before then shows nothing; a shorter tap SHALL still be seen. A disabled control, and one that is ticked or touched many times in a row (a tick, a choice of a sheet, a switch, a segmented choice, a swatch), MUST NOT move.

#### Scenario: A button gives way under the finger
- **WHEN** a finger holds a button, then lets it go
- **THEN** the button is drawn at 97 % of its size, in 140 ms, then at its full size

#### Scenario: A card and a row that open something give way
- **GIVEN** an item shown as a card of « À lire » and as a row of a list of the library
- **WHEN** a finger holds each of them
- **THEN** each is drawn at 97 % of its size

#### Scenario: A scroll that starts on a control does not make it give way
- **WHEN** a finger is put on a control, and a scroll takes the touch 40 ms later
- **THEN** the control never changes size nor colour, and its action does not run

#### Scenario: A quick tap is still seen
- **WHEN** a finger is put on a button and lifted 20 ms later
- **THEN** the button is drawn at 97 % of its size for 130 ms, then at its full size

#### Scenario: A disabled button does not move
- **WHEN** a finger is put on a disabled button
- **THEN** the button keeps its size

#### Scenario: What is ticked does not move
- **WHEN** a finger holds a row to tick of the shopping list, a choice of a sheet, and an option of a group
- **THEN** each keeps its size

### Requirement: Nothing moves with reduced motion
When iOS is set to reduce motion, a control SHALL keep its size under the finger, its pressed colour alone answering; what enters SHALL only fade in; and what follows the scroll SHALL stay still. The setting SHALL be followed while the app runs (ADR-0051).

#### Scenario: A pressed control keeps its size with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** a finger holds a button
- **THEN** the button keeps its size and takes its pressed colour

#### Scenario: The setting is followed while the app runs
- **GIVEN** a button that gives way
- **WHEN** iOS is set to reduce motion, then set back
- **THEN** the button no longer changes size, then does again

#### Scenario: Content fades in without moving with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** lines enter together
- **THEN** each fades in at once, at its place, without waiting for its turn

#### Scenario: A drawing that follows the scroll stays still with reduced motion
- **GIVEN** iOS set to reduce motion and a drawing that follows the scroll of a screen
- **WHEN** the screen is scrolled
- **THEN** the drawing does not move

### Requirement: Content enters once
What enters together SHALL rise by 8 points and fade in, one element after another, the first time it is drawn, and never again: a line that a list draws anew, or that comes later, SHALL be shown at once (ADR-0051).

#### Scenario: The first lines enter one after the other
- **WHEN** three lines enter together
- **THEN** each starts 8 points below its place and unseen, the first is ahead of the second and the second ahead of the third, and all end at their place

#### Scenario: The last lines never wait more than 200 ms
- **WHEN** thirty lines enter together
- **THEN** the last one is at its place 440 ms later

#### Scenario: A line that comes back does not enter again
- **GIVEN** lines that have entered
- **WHEN** the list removes one, as when it is scrolled away, then draws it again
- **THEN** it is shown at once

#### Scenario: A line that comes later is shown at once
- **GIVEN** lines that have entered
- **WHEN** a new line comes
- **THEN** it is shown at once

### Requirement: What follows the scroll moves with it
A drawing that follows the scroll of a screen SHALL move by a fixed share of the distance scrolled, and be at its place when the screen is at its top (ADR-0051).

#### Scenario: A drawing follows the scroll by its share
- **GIVEN** a drawing that follows a screen by a quarter
- **WHEN** the screen is scrolled by 200 points, then back to its top
- **THEN** the drawing moves by 50 points, then is back at its place

#### Scenario: Under a native bar, a drawing is at rest at the top of the screen
- **GIVEN** a drawing that follows by a quarter a screen whose top is 100 points above zero, under a native bar
- **WHEN** the screen is at its top, then scrolled by 200 points
- **THEN** the drawing is at its place, then moved by 50 points

### Requirement: A movement never holds an action nor an information
An action SHALL run as soon as the finger lets go, whatever moves, and what enters SHALL be on the screen, readable by VoiceOver, before it has finished entering. No information SHALL be carried by a movement alone (ADR-0051).

#### Scenario: An action does not wait for the movement
- **WHEN** a button is pressed and let go
- **THEN** its action has run before the button is back to its size

#### Scenario: What enters is there before it has finished entering
- **WHEN** lines start to enter
- **THEN** the text of every line is already on the screen
