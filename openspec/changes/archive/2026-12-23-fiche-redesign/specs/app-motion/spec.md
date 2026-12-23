# app-motion

## ADDED Requirements

### Requirement: What is further down enters once, when it first comes into view
In a screen that asks for it, a part laid out below the visible area at the opening SHALL rise by 24 points and fade in the first time a scroll by the user brings it into view, and never again. It SHALL be simply there, without any movement, when it was visible at the opening, even behind the bars at the bottom, when it is taller than the visible area, when iOS is set to reduce motion, when VoiceOver runs, and when the scroll goes over 1 500 points a second. Any scroll made by the app SHALL first put every part at its place. A part whose place is not known MUST be visible. A part that the user passed MUST be visible at the latest when the finger lets the screen go, then when the screen stops, even if the engine of the movements was told nothing of the scroll (ADR-0051).

#### Scenario: A part enters when the scroll reaches it
- **GIVEN** a screen whose third part is below the visible area
- **WHEN** the user scrolls until its top is visible
- **THEN** it rises by 24 points and fades in, in 400 ms, and scrolling away and back shows it at once

#### Scenario: What was visible at the opening does not move
- **WHEN** a screen opens with two parts in its visible area
- **THEN** both are drawn at their place, fully visible, and stay so

#### Scenario: A part taller than the screen is simply there
- **GIVEN** a part of 2 000 points in a visible area of 800
- **WHEN** the scroll reaches it
- **THEN** it is drawn at its place, fully visible, from the first frame

#### Scenario: A scroll made by the app plays nothing
- **GIVEN** a screen with five parts below the visible area
- **WHEN** the app scrolls to the last one
- **THEN** the five are fully visible before the scroll starts, and none moves

#### Scenario: With reduced motion or VoiceOver nothing waits to be seen
- **GIVEN** iOS set to reduce motion, then VoiceOver running
- **WHEN** a screen opens with parts below the visible area
- **THEN** every part is fully visible at once, and none moves when scrolled into view

#### Scenario: A part not laid out is visible
- **GIVEN** a part whose layout was never told
- **WHEN** the screen is drawn
- **THEN** it is fully visible

#### Scenario: A scroll that only JavaScript is told of leaves nothing hidden behind it
- **GIVEN** a screen with parts below the visible area, whose scroll the engine of the movements is never told of
- **WHEN** the user scrolls by 700 points, then lets go
- **THEN** every part whose top is above the lower edge of the visible area is at its place, fully visible

## MODIFIED Requirements

### Requirement: Content enters once
What enters together SHALL rise by 8 points and fade in, in 240 ms, one element after another, 40 ms apart, the first time it is drawn, and never again: a line that a list draws anew, or that comes later, SHALL be shown at once. A text opened for the first time SHALL come from further and more slowly: 24 points, in 400 ms, 60 ms apart. What enters MUST be visible by default: a movement that does not start hides nothing (ADR-0051).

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

#### Scenario: A text opened for the first time comes from further, and more slowly
- **WHEN** three parts of a text opened for the first time enter together
- **THEN** each starts 24 points below its place, takes 400 ms, and comes 60 ms after the one before
