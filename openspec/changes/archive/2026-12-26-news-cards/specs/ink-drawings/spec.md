## MODIFIED Requirements

### Requirement: The mascot keeps to a few places
Outside the launch screen, Aujourd'hui, « Plonger », the cards of an edition and the sea of the library, the mascot SHALL be shown in four places only: awake over a library that holds nothing yet, asleep over a review with nothing new and at the end of a review, where it is awake first when its last card has just been passed (`review-screen`), diving over a search or filters that find nothing. In Aujourd'hui it SHALL be in the scene and, small, at the tip of the ink thread (`today-thread`). In the sea that ends the library it SHALL swim across, behind the near wave (`library-shelves`). In « Plonger » it SHALL dive along its line, then sleep at its bottom (RG-152). In the cards of an edition it SHALL read at the foot of the event in front, under what is written, and on the last card, where it sleeps once the edition is read; as a card is swiped away its mascot goes under the water before another comes out of it (`story-screen`). It MUST NOT be shown with an error, a refusal or a wait, nor be seen twice at once on one screen, but for the moment it falls asleep, in « Plonger » or at the end of a review. At the accessibility text sizes these four places, the thread, the sea, « Plonger » and the cards of an edition SHALL do without it: the text takes its room.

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

#### Scenario: The library has one mascot, in its sea
- **GIVEN** a library with fiches
- **WHEN** the shelves are shown, then a text that nothing contains is searched
- **THEN** the mascot is swimming in the sea, alone, then diving over « Aucun résultat », alone

#### Scenario: The mascot swims only while the sea is seen
- **GIVEN** the shelves at their top
- **WHEN** they are scrolled to the sea, a minute goes by, then they are scrolled back and to the sea again
- **THEN** the mascot and the waves were still, then moved for a minute at most, then rest, the mascot where it started, then are still again, then move from the same place
