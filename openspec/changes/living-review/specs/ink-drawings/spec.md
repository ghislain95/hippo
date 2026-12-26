## MODIFIED Requirements

### Requirement: The mascot keeps to a few places
Outside the launch screen, Aujourd'hui and « Plonger », the mascot SHALL be shown in four places only: awake over a library that holds nothing yet, asleep over a review with nothing new and at the end of a review, where it is awake first when its last card has just been passed (`review-screen`), diving over a search or filters that find nothing. In Aujourd'hui it SHALL be in the scene and, small, at the tip of the ink thread (`today-thread`). In « Plonger » it SHALL dive along its line, then sleep at its bottom (RG-152). It MUST NOT be shown with an error, a refusal or a wait, nor be seen twice at once on one screen, but for the moment it falls asleep, in « Plonger » or at the end of a review. At the accessibility text sizes these four places, the thread and « Plonger » SHALL do without it: the text takes its room.

#### Scenario: The mascot is in its four places
- **WHEN** « Encore rien à ranger », « Tout est vu » on a review opened there, « Rien de neuf » and « Aucun résultat » are shown
- **THEN** the mascot is awake, asleep, asleep, then diving, once on each screen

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
