# Delta for ink-drawings

## ADDED Requirements

### Requirement: The mascot keeps to a few places
Outside the launch screen and the scene of Aujourd'hui, the mascot SHALL be shown in four places only: awake over a library that holds nothing yet and at the end of a review, asleep over a review with nothing new, diving over a search or filters that find nothing. It MUST NOT be shown with an error, a refusal or a wait, nor twice on one screen. At the accessibility text sizes these four places SHALL do without it: the text takes its room.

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

#### Scenario: At the accessibility text sizes the text comes alone
- **WHEN** « Encore rien à ranger », « Tout est vu », « Rien de neuf » and « Aucun résultat » are shown at an accessibility text size
- **THEN** none of them shows the mascot, and their texts and buttons are whole
