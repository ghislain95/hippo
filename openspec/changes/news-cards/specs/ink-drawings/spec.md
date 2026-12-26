## MODIFIED Requirements

### Requirement: The mascot keeps to a few places
Outside the launch screen, Aujourd'hui, « Plonger » and the cards of an edition, the mascot SHALL be shown in four places only: awake over a library that holds nothing yet and at the end of a review, asleep over a review with nothing new, diving over a search or filters that find nothing. In Aujourd'hui it SHALL be in the scene and, small, at the tip of the ink thread (`today-thread`). In « Plonger » it SHALL dive along its line, then sleep at its bottom (RG-152). In the cards of an edition it SHALL read at the foot of the event in front, under what is written, and on the last card, where it sleeps once the edition is read; as a card is swiped away its mascot goes under the water before another comes out of it (`story-screen`). It MUST NOT be shown with an error, a refusal or a wait, nor be seen twice at once on one screen, but for the moment it falls asleep in « Plonger ». At the accessibility text sizes these four places, the thread, « Plonger » and the cards of an edition SHALL do without it: the text takes its room.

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

#### Scenario: The mascot reads at the foot of an event and sleeps at the end
- **GIVEN** an edition to read of two events
- **WHEN** the first is opened, the last card reached, then again once the edition is read
- **THEN** the mascot is reading at the foot of the event, reading on the last card, then asleep there

#### Scenario: The cards never show two mascots at once
- **GIVEN** the last event of an edition, scrolled to its foot
- **WHEN** the last card is brought in front by small steps, then back
- **THEN** at each step one mascot at most is out of the water, and the neighbours of the card in front show none

#### Scenario: The cards at the largest texts have no mascot
- **WHEN** an event, then the last card, is shown at an accessibility text size
- **THEN** neither shows the mascot, and their texts and buttons are whole
