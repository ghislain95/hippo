# Delta

## MODIFIED Requirements

### Requirement: The last page says what is left and completes the review
After the last card, when none was laid aside, a page SHALL say « Tout est vu », how many proposals are left untreated (« 2 propositions non traitées reviendront à la prochaine revue. »), nothing when there is none, and « Tout est juste par défaut : corrige seulement ce qui est faux. », with « Terminer la revue », « Précédente » and « Liste ». At the standard text sizes « Terminer la revue », once in place, MUST NOT be where « Bien rangé » was, but on a last page longer than the screen, which scrolls. Reached by a card, for the first time since the review was opened, it SHALL give a single vibration of success; its texts SHALL enter in a cascade the first time it is seen so, the night starting to rise (« The night rises at the end of the review »); passing a card SHALL give no other vibration than the one of the threshold under the finger. Reaching it MUST NOT complete the review by itself (RG-71, RG-73, RG-148).

#### Scenario: Reaching the last page completes nothing
- **GIVEN** a review of two items
- **WHEN** both cards are passed
- **THEN** « Tout est vu » and « Terminer la revue » are visible, and the server received no completion

#### Scenario: The last page enters once a review, with one vibration
- **GIVEN** a review of two items
- **WHEN** both cards are passed by their button, then « Précédente », « Bien rangé », « Liste » and « Cartes » pressed
- **THEN** the iPhone vibrated once in all, when the last page was first shown

#### Scenario: A review opened again on its last page does not vibrate
- **GIVEN** a review whose cards were all passed, then left
- **WHEN** it is opened again
- **THEN** « Tout est vu » is shown without any vibration

#### Scenario: The proposals left are counted
- **GIVEN** a review answering three proposals, one accepted and two passed with « Plus tard »
- **WHEN** the last page is shown, then one of the two accepted in the list and the last page shown again
- **THEN** « 2 propositions non traitées reviendront à la prochaine revue. » was visible, then « 1 proposition non traitée reviendra à la prochaine revue. »

#### Scenario: The last card comes back from the last page
- **GIVEN** the last page of a review of two items
- **WHEN** « Précédente » is pressed
- **THEN** the second card is shown, « 2 sur 2 »

#### Scenario: Terminer la revue is not where Bien rangé was
- **GIVEN** the last card of a review
- **WHEN** it is passed, and the last page shown
- **THEN** the room « Bien rangé » had at the bottom of the screen is left empty under « Terminer la revue », but for the message of an action

### Requirement: The night rises at the end of the review
Once the last card has landed, the last page SHALL rise over the whole screen as a sea at night, from its lower edge: the sky, stars, three waves and the mascot, with what the last page says written on the water, readable at 4.5:1 at least. The native bar, the clock, the count and « Précédente » and « Liste » SHALL stay where they are, and turn to the colours of the night as it passes under them. « Précédente », « Liste » and « Terminer » SHALL answer all along: « Précédente », pressed at any time, SHALL bring the last card back, the night going down. The night itself MUST NOT take a touch while it moves, nor, with reduced motion, in the half second after the last card was passed: its button may be where « Bien rangé » was. VoiceOver, which touches only what it has reached, does not wait. The first time it rises since the review was opened, but on a review opened on its last page, the mascot SHALL be awake, stretch, then fall asleep; any other time it SHALL be asleep. A night called back or left before it starts to rise was not seen: it SHALL count for nothing. The night SHALL be there at once when the review opens on its last page or comes back from the list, with VoiceOver on, which goes to « Tout est vu », and with reduced motion, still. It moves for a minute at most, only while it is shown. At the accessibility text sizes the last page SHALL stay a page, without the night. Left by « Liste », the bar and the clock SHALL be those of the theme again (RG-71, RG-148, ADR-0051, ADR-0056).

#### Scenario: The night rises once the last card has landed
- **GIVEN** a review of two items, on its last card
- **WHEN** it is passed
- **THEN** the night is below the screen until the card has landed, then it rises to the top of the screen, and the count and the two actions, then the bar and the clock, are in the colours of the night as its edge passes them

#### Scenario: A press while the night rises completes nothing
- **GIVEN** a finger that goes on pressing where « Bien rangé » was, as the last card is passed
- **WHEN** « Terminer la revue » passes under it, the night on its way up, then on its way down
- **THEN** the server received no completion, and « Terminer la revue » answers once the night is in place

#### Scenario: With reduced motion a second tap on Bien rangé completes nothing
- **GIVEN** iOS set to reduce motion, and a last page longer than the screen
- **WHEN** the last card is passed, and « Terminer la revue » pressed at once where « Bien rangé » was
- **THEN** the server received no completion, and « Terminer la revue » answers half a second later

#### Scenario: The actions of the top answer while the night rises
- **GIVEN** the night on its way up
- **WHEN** « Liste » is pressed; another time, « Terminer »
- **THEN** the list is shown in the colours of the theme, without the night; the review is completed

#### Scenario: With VoiceOver on the night is there at once
- **GIVEN** VoiceOver on
- **WHEN** the last card is passed
- **THEN** the night is at its place without rising, and « Tout est vu » has the focus

#### Scenario: Précédente brings the night down
- **GIVEN** the night on its way up, then a second time once it is there
- **WHEN** « Précédente » is pressed
- **THEN** each time the last card is shown, the night goes down and is gone, and the bar and the clock are those of the theme

#### Scenario: The mascot stretches, then falls asleep
- **GIVEN** a review of two items
- **WHEN** both cards are passed, then « Précédente » and « Bien rangé » pressed
- **THEN** the mascot was awake, stretched, then asleep the first time, and asleep from the start the second time

#### Scenario: A review opened on its last page shows the night at once
- **GIVEN** a review whose cards were all passed, then left
- **WHEN** it is opened again
- **THEN** the night is at its place without rising, and the mascot asleep

#### Scenario: The list takes the colours of the night away
- **GIVEN** the night, in the light theme
- **WHEN** « Liste » is pressed, then « Cartes »
- **THEN** the bar and the clock are those of the theme over the list, then those of the night, which did not rise again

#### Scenario: With reduced motion the night is there at once
- **GIVEN** iOS set to reduce motion
- **WHEN** the last card is passed
- **THEN** the night fades in at its place, the mascot is asleep, and nothing moves

#### Scenario: What is written on the night is readable
- **WHEN** the texts of the last page, the count, « Envoi au serveur… » and the actions are compared to what is under them, in both themes
- **THEN** each keeps 4.5:1 at least

#### Scenario: A last page longer than the screen scrolls
- **GIVEN** the largest standard text size and proposals left
- **WHEN** the last page is shown on a small screen
- **THEN** the whole of it can be scrolled to, « Terminer la revue » included, and what goes under the native bar is kept apart from its title

#### Scenario: The night moves for a minute at most
- **GIVEN** the night at its place
- **WHEN** a minute goes by, or a fiche or a sheet covers the review
- **THEN** nothing of it moves by itself any more

#### Scenario: Large texts keep a plain last page
- **WHEN** the last page is shown at an accessibility text size
- **THEN** its texts and buttons are whole on the page, without the night nor the mascot

#### Scenario: The end called back before the night rises still plays when it does
- **GIVEN** the last card just passed, the night still under the edge of the screen
- **WHEN** « Précédente » is pressed, then « Bien rangé »
- **THEN** the texts of the night enter as it rises and the mascot is awake, without a second vibration; once it has started to rise, a night called back then reached again plays nothing

#### Scenario: The end left for the list before the night rises still plays when it does
- **GIVEN** the last card just passed, the night still under the edge of the screen
- **WHEN** « Liste », « Cartes », « Précédente », then « Bien rangé » are pressed
- **THEN** the night was there at once with « Cartes », the mascot asleep, then its texts enter as it rises and the mascot is awake, without a second vibration
