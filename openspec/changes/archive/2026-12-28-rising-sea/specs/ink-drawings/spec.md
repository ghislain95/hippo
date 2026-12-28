## MODIFIED Requirements

### Requirement: The mascot keeps to a few places
Outside the launch screen, Aujourd'hui, « Plonger », the cards of an edition, the sea of the library, the end of a fiche, the ink of a hundredth item and the sea that rises to the review, the mascot SHALL be shown in four places only: awake over a library that holds nothing yet, asleep over a review with nothing new and at the end of a review, where it is awake first when its last card has just been passed (`review-screen`), diving over a search or filters that find nothing. In Aujourd'hui it SHALL be in the scene and, small, at the tip of the ink thread (`today-thread`). In the sea that ends the library it SHALL swim across, behind the near wave (`library-shelves`). In « Plonger » it SHALL dive along its line, then sleep at its bottom (RG-152). At the end of a fiche read for the first time it SHALL look over the bar at its bottom for a moment, then go (`item-fiche`). Over the ink of a hundredth item it SHALL dive across once, then be gone (`hundredth-item`). In the sea that rises to the review it SHALL dive across once, over the near wave, then be gone with it (`rising-sea`). In the cards of an edition it SHALL read at the foot of the event in front, under what is written, and on the last card, where it sleeps once the edition is read; as a card is swiped away its mascot goes under the water before another comes out of it (`story-screen`). It MUST NOT be shown with an error, a refusal or a wait, nor be seen twice at once on one screen, but for the moment it falls asleep, in « Plonger » or at the end of a review, or that, with reduced motion, the ink of a hundredth item takes to come over the night, and for the moment the sea takes to cover the scene of Aujourd'hui, whose mascot stays at its place. At the accessibility text sizes these four places, the thread, the sea, « Plonger », the cards of an edition, the end of a fiche and the ink of a hundredth item SHALL do without it: the text takes its room. The sea that rises keeps it: nothing is written there.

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

#### Scenario: The mascot crosses the ink alone
- **GIVEN** the night at the end of a review, its mascot asleep
- **WHEN** a hundred is celebrated, and nothing touched
- **THEN** no mascot is over the ink while it spreads, one dives across once the ink covers the night, from beyond the left edge to beyond the right one, and none is there any more before the ink fades

#### Scenario: The mascot of the sea is alone once the sea covers
- **GIVEN** the scene of Aujourd'hui, its mascot awake
- **WHEN** « Faire la revue » is pressed, the sea covers, then falls over a review with cards, at the standard text size and at the largest
- **THEN** a second mascot, diving, was there from the touch on, alone over the sea once it covers, and none is left over the review
