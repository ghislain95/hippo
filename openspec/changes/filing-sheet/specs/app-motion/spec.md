# app-motion

## MODIFIED Requirements

### Requirement: Nothing moves with reduced motion
When iOS is set to reduce motion, a control SHALL keep its size under the finger, its pressed colour alone answering, without a drop of ink; what enters SHALL only fade in; what comes in a row that is already there, as a category under the cards of the review, SHALL be there at once; a title SHALL be at its place, and a stroke of ink whole, at once; and what follows the scroll SHALL stay still. The setting SHALL be followed while the app runs (ADR-0051).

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

#### Scenario: With reduced motion no ink spreads, rises nor is drawn
- **GIVEN** iOS set to reduce motion
- **WHEN** Aujourd'hui is opened and scrolled to its end, and a card is held
- **THEN** no drop is there, every title is at its place from the first drawing, and every stroke is whole

### Requirement: Content enters once
What enters together SHALL rise by 8 points and fade in, in 240 ms, one element after another, 40 ms apart, the first time it is drawn, and never again: a line that a list draws anew, or that comes later, SHALL be shown at once. Only what comes in a row that is already there, as a category under the cards of the review, SHALL grow into its place instead, in 240 ms. A text opened for the first time SHALL come from further and more slowly: 24 points, in 400 ms, 60 ms apart. What enters MUST be visible by default: a movement that does not start hides nothing (ADR-0051).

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
