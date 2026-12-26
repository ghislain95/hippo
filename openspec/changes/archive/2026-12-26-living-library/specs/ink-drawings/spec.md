# Delta: ink-drawings

## MODIFIED Requirements

### Requirement: The mascot moves only while it is seen
Shown on a screen, the mascot SHALL move slowly in its place: awake it rises, sinks and undulates, asleep it breathes, reading it sways and undulates less, diving it undulates; where the scroll alone moves it, it goes only where its screen takes it. In the sea of the library it swims across the window, from its left to its right, and again. With its eyes open it SHALL blink from time to time. It SHALL come to rest, and cost nothing, when its screen is no longer the one shown, when the app leaves the foreground, when it is scrolled out of sight, and after one minute; it moves again when it is next shown. With reduced motion it MUST NOT move nor blink.

#### Scenario: The awake mascot moves and blinks
- **GIVEN** the mascot awake on the screen shown
- **WHEN** six seconds pass
- **THEN** it was moving, and its eye was closed once, for a fifth of a second at most

#### Scenario: The asleep mascot breathes without blinking
- **GIVEN** the mascot asleep on the screen shown
- **WHEN** ten seconds pass
- **THEN** it was moving, and no eyelid was drawn

#### Scenario: The mascot rests when another screen is shown
- **GIVEN** the mascot awake on a screen
- **WHEN** another screen is opened above it, then closed
- **THEN** it is at rest in between, and moves again after

#### Scenario: The mascot rests while the app is in the background
- **GIVEN** the mascot awake on the screen shown
- **WHEN** the app leaves the foreground, then comes back
- **THEN** it is at rest in between, and moves again after

#### Scenario: The mascot rests once scrolled out of sight
- **GIVEN** the mascot awake at the top of a screen that scrolls
- **WHEN** the screen is scrolled past it, then back to its top
- **THEN** it is at rest in between, and moves again after

#### Scenario: The mascot rests after a minute
- **GIVEN** the mascot awake on the screen shown
- **WHEN** one minute passes
- **THEN** it is at rest, its body too, in the place it has without movement, and does not blink any more

#### Scenario: The mascot is still with reduced motion
- **GIVEN** the mascot awake on the screen shown
- **WHEN** reduced motion is turned on
- **THEN** it is at rest in its place, its body too, and does not blink

### Requirement: The mascot keeps to a few places
Outside the launch screen, Aujourd'hui, « Plonger » and the sea of the library, the mascot SHALL be shown in four places only: awake over a library that holds nothing yet and at the end of a review, asleep over a review with nothing new, diving over a search or filters that find nothing. In Aujourd'hui it SHALL be in the scene and, small, at the tip of the ink thread (`today-thread`). In the sea that ends the library it SHALL swim across, behind the near wave (`library-shelves`). In « Plonger » it SHALL dive along its line, then sleep at its bottom (RG-152). It MUST NOT be shown with an error, a refusal or a wait, nor be seen twice at once on one screen, but for the moment it falls asleep in « Plonger ». At the accessibility text sizes these four places, the thread, the sea and « Plonger » SHALL do without it: the text takes its room.

#### Scenario: The mascot is in its four places
- **WHEN** « Encore rien à ranger », « Tout est vu », « Rien de neuf » and « Aucun résultat » are shown
- **THEN** the mascot is awake, awake, asleep, then diving, once on each screen

#### Scenario: No error shows the mascot
- **WHEN** the library without any copy, the review, « Ta veille » and the shopping list are shown with a server that does not answer, then with a refused access
- **THEN** none of them shows the mascot

#### Scenario: Aujourd'hui has one mascot
- **GIVEN** a copy synced without any item
- **WHEN** Aujourd'hui is shown with « Rien à lire »
- **THEN** the mascot is in its scene only

#### Scenario: Aujourd'hui never shows two mascots at once
- **GIVEN** an edition to read, an item in progress and items to read
- **WHEN** Aujourd'hui is scrolled by small steps from its top to its end, then back
- **THEN** at each step one mascot at most is seen, in the scene or on the thread

#### Scenario: At the accessibility text sizes the text comes alone
- **WHEN** « Encore rien à ranger », « Tout est vu », « Rien de neuf » and « Aucun résultat » are shown at an accessibility text size
- **THEN** none of them shows the mascot, and their texts and buttons are whole

#### Scenario: « Plonger » has one mascot
- **GIVEN** a copy with fiches from several months
- **WHEN** « Plonger » is shown at its top, then at its bottom, then on a copy without any fiche
- **THEN** the mascot is diving, then asleep, alone each time, then is not there

#### Scenario: The library has one mascot, in its sea
- **GIVEN** a library with fiches
- **WHEN** the shelves are shown, then a text that nothing contains is searched
- **THEN** the mascot is swimming in the sea, alone, then diving over « Aucun résultat », alone

#### Scenario: The mascot swims only while the sea is seen
- **GIVEN** the shelves at their top
- **WHEN** they are scrolled to the sea, a minute goes by, then they are scrolled back and to the sea again
- **THEN** the mascot and the waves were still, then moved for a minute at most, then rest, the mascot where it started, then are still again, then move from the same place
