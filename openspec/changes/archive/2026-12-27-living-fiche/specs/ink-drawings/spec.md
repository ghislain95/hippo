# Spec delta

## MODIFIED Requirements

### Requirement: The mascot keeps to a few places
Outside the launch screen, Aujourd'hui, « Plonger », the cards of an edition, the sea of the library and the end of a fiche, the mascot SHALL be shown in four places only: awake over a library that holds nothing yet, asleep over a review with nothing new and at the end of a review, where it is awake first when its last card has just been passed (`review-screen`), diving over a search or filters that find nothing. In Aujourd'hui it SHALL be in the scene and, small, at the tip of the ink thread (`today-thread`). In the sea that ends the library it SHALL swim across, behind the near wave (`library-shelves`). In « Plonger » it SHALL dive along its line, then sleep at its bottom (RG-152). At the end of a fiche read for the first time it SHALL look over the bar at its bottom for a moment, then go (`item-fiche`). In the cards of an edition it SHALL read at the foot of the event in front, under what is written, and on the last card, where it sleeps once the edition is read; as a card is swiped away its mascot goes under the water before another comes out of it (`story-screen`). It MUST NOT be shown with an error, a refusal or a wait, nor be seen twice at once on one screen, but for the moment it falls asleep, in « Plonger » or at the end of a review. At the accessibility text sizes these four places, the thread, the sea, « Plonger », the cards of an edition and the end of a fiche SHALL do without it: the text takes its room.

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

### Requirement: A stroke of ink underlines the title of a block
Under « L'édition du matin », « À lire » and « Remonté à la surface », under the title of each section of a fiche and of each block below it, and under the name of a step of « Pas à pas », a short stroke drawn by hand SHALL be in the ink of the thread. On Aujourd'hui, and in a fiche of which nothing was read when its item was opened, it SHALL be drawn from its left end to its right as its title goes up the screen, from the bottom of what is seen to three quarters of it, and go back with the finger; at the end of the page every stroke SHALL be whole, however short the page. In « Pas à pas » it SHALL draw itself when its page is first shown (`step-by-step`). Everywhere else it SHALL be whole and still. It is a decoration: VoiceOver MUST NOT meet it, and it says nothing (ADR-0056).

#### Scenario: The stroke is drawn as its title goes up the screen
- **GIVEN** « À lire » below the visible area
- **WHEN** the user scrolls until its title is halfway of the way, stops for a minute, then scrolls back
- **THEN** half of the stroke stayed drawn, then nothing of it is

#### Scenario: Every stroke is whole at the end of the page
- **GIVEN** a last block whose title never leaves the bottom of the screen, then a page that does not scroll
- **WHEN** each is at its end
- **THEN** every stroke is whole

#### Scenario: Where nothing enters, the stroke is whole and still
- **WHEN** a fiche already read is opened, then scrolled to what is under it
- **THEN** every stroke is whole from the first drawing, and none moves

#### Scenario: VoiceOver does not meet the stroke
- **WHEN** the elements of Aujourd'hui, then of a fiche, are read in order
- **THEN** they are the same as without the strokes

#### Scenario: The scroll draws no stroke again
- **WHEN** Aujourd'hui, then a fiche of fifteen sections at its first reading, is scrolled from its top to its end
- **THEN** no stroke is drawn again by React, and nothing is written for one that is whole or not started
