# app-motion

## ADDED Requirements

### Requirement: What is further down enters once, when it first comes into view
In a screen that asks for it, a part laid out below the visible area at the opening SHALL rise by 8 points and fade in the first time a scroll by the user brings it into view, and never again. It SHALL be simply there, without any movement, when it was visible at the opening, when it is taller than the visible area, when iOS is set to reduce motion, when VoiceOver runs, and when the scroll is faster than the entrance could follow. Any scroll made by the app SHALL first put every part at its place. A part whose place is not known MUST be visible (ADR-0051).

#### Scenario: A part enters when the scroll reaches it
- **GIVEN** a screen whose third part is below the visible area
- **WHEN** the user scrolls until its top is visible
- **THEN** it rises by 8 points and fades in, in 240 ms, and scrolling away and back shows it at once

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
