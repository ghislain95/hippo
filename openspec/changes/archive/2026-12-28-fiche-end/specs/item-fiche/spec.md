## ADDED Requirements

### Requirement: « J'ai lu » is always at hand at the bottom of a fiche
A fiche SHALL show « J'ai lu » over its bottom, at the right, whatever the scroll: beside the reading bar, or alone without one. It SHALL be round with a check until the end of the fiche shows, then open into the ink button « J'ai lu », and be round again if the user scrolls back up; at once open in a fiche that holds in the screen. It follows what is shown, in a fiche already read too, whose ring is whole from the start. VoiceOver SHALL offer it at the title of the item too, as the reading bar. VoiceOver SHALL read « J'ai lu » in both. With reduced motion it SHALL change at once. At the accessibility text sizes it SHALL be a button of « Et maintenant ? » instead, covering nothing.

Pressed, wherever the reader is, it SHALL mark the item read and forget its place at once, without network too, then close the fiche; nothing SHALL record a position after it. « Lu. » SHALL say it with « Annuler », which gives back the place the fiche had or, without one, makes « À lire » again an item that was so when its fiche was opened, or kept so since. A fiche that had neither SHALL close without a message. A write the iPhone cannot keep SHALL leave the fiche open and say so. Two quick presses SHALL close one screen.

It MUST NOT be shown for an item without a fiche, nor in a fiche opened from a card of the review, which has « Bien rangé » (RG-75, RG-76, RG-102, RG-148, RG-162).

#### Scenario: J'ai lu closes the fiche and forgets its place
- **GIVEN** a fiche in progress, scrolled to 40 %
- **WHEN** « J'ai lu » is pressed
- **THEN** the screen it was opened from is shown with « Lu. », the item is read without a place, and nothing is in « Reprendre la lecture »

#### Scenario: Annuler gives the place back
- **GIVEN** « J'ai lu » pressed at 40 % of a fiche
- **WHEN** « Annuler » is pressed in the message
- **THEN** the item is in « Reprendre la lecture » at 40 %

#### Scenario: Annuler puts back an item that was to read
- **GIVEN** an item « À lire », its fiche opened then scrolled to its end, and « J'ai lu » pressed
- **WHEN** « Annuler » is pressed in the message
- **THEN** the item is « À lire » again, among the cards of Aujourd'hui

#### Scenario: Annuler puts back an item kept to read
- **GIVEN** a fiche in progress, « Garder à lire » pressed, then « J'ai lu »
- **WHEN** « Annuler » is pressed in the message
- **THEN** the item is « À lire » again, among the cards of Aujourd'hui

#### Scenario: A fiche already finished closes without a message
- **GIVEN** a fiche marked « Lu » before it was opened
- **WHEN** « J'ai lu » is pressed without scrolling
- **THEN** the fiche is closed, without a message, and its reading date is the one it had

#### Scenario: The round button opens at the end of the fiche
- **GIVEN** a fiche with a reading bar
- **WHEN** the user scrolls to its end, then a little back
- **THEN** the button is « J'ai lu » in ink beside the reading bar, then round with its check, and VoiceOver reads « J'ai lu » in both

#### Scenario: In a fiche already read the button is round until its end
- **GIVEN** a fiche « Lu » before it was opened, whose ring says 100 %
- **WHEN** it is shown, then scrolled to its end, then back up
- **THEN** the button is round with its check, then « J'ai lu » in ink, then round

#### Scenario: A fiche without a reading bar has J'ai lu alone
- **GIVEN** a fiche of one section
- **WHEN** it is shown
- **THEN** « J'ai lu » floats at the right of its bottom, whose height is left free under the fiche

#### Scenario: J'ai lu works without network
- **GIVEN** no network
- **WHEN** « J'ai lu » is pressed
- **THEN** the fiche closes, the item is read, and the write is sent once the network is back

#### Scenario: Two presses on J'ai lu close one screen
- **GIVEN** a fiche opened from a link of another fiche
- **WHEN** « J'ai lu » is pressed twice in a row
- **THEN** the first fiche is shown

#### Scenario: A write that cannot be kept leaves the fiche open
- **GIVEN** a copy that cannot be written
- **WHEN** « J'ai lu » is pressed
- **THEN** the fiche is still shown, with the message of a gesture that was not kept

#### Scenario: No J'ai lu in the review nor without a fiche
- **GIVEN** a fiche opened from a card of the review, then an item that waits for its analysis
- **WHEN** each is shown
- **THEN** neither has « J'ai lu » nor « Et maintenant ? »

### Requirement: « Et maintenant ? » ends a fiche
At its bottom, after all there is to read and before the lines on its sources and its cost, a fiche SHALL show « Et maintenant ? » with « Épingler », « Annoter » and « Garder à lire », side by side, then the next fiche to read when there is one. « Épingler » and « Garder à lire » SHALL show whether they are done, and a second press SHALL undo them; « Garder à lire » makes the item « À lire » and stops the recording of the position until the fiche is opened again; its undoing marks it read. « Annoter » SHALL open the annotations. They SHALL work without network.

The next fiche SHALL be the first of the block « À lire » of Aujourd'hui that is not this one, with its title and its reading time; pressed, it SHALL take the place of the fiche shown, so that going back leads to where the reading started. At the accessibility text sizes everything SHALL be in one column, « J'ai lu » first. The block is not in the « Sommaire », nor in a fiche opened from a card of the review (RG-75, RG-76, RG-77, RG-78, RG-100, RG-102, RG-149, RG-162).

#### Scenario: Et maintenant offers what to do with the fiche
- **GIVEN** a fiche scrolled to its bottom
- **WHEN** « Épingler » is pressed, then pressed again, then « Annoter » is
- **THEN** the item is pinned and the button says so, then it is not, then the annotations are open over the fiche

#### Scenario: Garder à lire puts the item back
- **GIVEN** an item « À lire » whose fiche was read to its end
- **WHEN** « Garder à lire » is pressed and the fiche closed
- **THEN** the item is « À lire », at the place it had in the block of Aujourd'hui, without a position kept

#### Scenario: The next fiche is the first of À lire
- **GIVEN** three items « À lire », the most recent one opened
- **WHEN** the fiche offered at the bottom is pressed, then the user goes back
- **THEN** the second one was shown from its top, and Aujourd'hui is shown

#### Scenario: Nothing else to read
- **GIVEN** an item « À lire » alone, or others that wait for their first analysis
- **WHEN** its fiche is scrolled to its bottom
- **THEN** the three actions are there without a next fiche

#### Scenario: At the largest text sizes J'ai lu is in the block
- **GIVEN** an accessibility text size
- **WHEN** a fiche is scrolled to its bottom
- **THEN** « J'ai lu », « Épingler », « Annoter », « Garder à lire » and the next fiche are one under the other, nothing being cut nor covered

#### Scenario: The Sommaire does not list Et maintenant
- **WHEN** the « Sommaire » of a fiche of three sections is opened
- **THEN** « Et maintenant ? » is not in it

## MODIFIED Requirements

### Requirement: The end of a fiche is told by its ring and by the mascot
When the reading reaches the end of a fiche, its ring closes and SHALL draw a check in the reading bar, from left to right in 360 ms; the check goes if the user scrolls back up, as the ring opens. The first time the end of a fiche is reached, the mascot SHALL come up over the bar at its bottom, from behind the middle of its ink button (« J'ai lu », or « Bien rangé » in the review), look around, then sink in less than 3 seconds until its crest and its eye alone are above it, and stay there as long as the end is shown: it bobs and blinks for a minute at most, then is still. Where it is cut MUST NOT be seen, neither beside the round ends of that button nor through the glass beside it. It SHALL go under as the user scrolls back up, before the button is round again, and come back to that place, without its greeting, when the end is reached again. When « J'ai lu » is pressed while it is there, it SHALL jump, with bubbles, and the fiche closes once it did, less than a second later; what the button does is done before.

The mascot MUST NOT come in a fiche already finished or marked as read when it was opened, for a fiche whose end shows without scrolling, when the « Sommaire » leads to the end, nor for the first time while the reading is not recorded (an item opened before its analysis, or marked « Non lu » while it is open); « Garder à lire », pressed once it came, does not send it away. Nor MUST it come with reduced motion, nor at the accessibility text sizes. It takes no touch and says nothing: the percentage of the bar and « Lu ✓ » say the end. With reduced motion the check SHALL be there at once (RG-75, RG-149, RG-162, ADR-0051, ADR-0056).

#### Scenario: The mascot looks over the bar once
- **GIVEN** a fiche to read with a reading bar
- **WHEN** the user scrolls to its end, waits, scrolls up and to the end again
- **THEN** the mascot came up whole once, was at the level of its eyes 3 seconds later, went under, then came back at that level without rising higher

#### Scenario: The mascot looks from behind the ink button
- **GIVEN** a fiche with a reading bar, then a fiche opened from a card of the review
- **WHEN** the end of each is reached
- **THEN** the mascot is over the middle of « J'ai lu », then of « Bien rangé », and is cut halfway up that button, which hides it

#### Scenario: The mascot stays, and rests after a minute
- **GIVEN** the end of a fiche reached
- **WHEN** ten minutes pass
- **THEN** the mascot is still there, and has not moved since the first minute

#### Scenario: The mascot jumps when J'ai lu is pressed
- **GIVEN** the mascot over the bar
- **WHEN** « J'ai lu » is pressed
- **THEN** the item is read at once, the mascot jumps with bubbles, and the fiche is closed less than a second later

#### Scenario: Nothing waits where the mascot is not
- **GIVEN** a fiche read halfway, then one with reduced motion at its end
- **WHEN** « J'ai lu » is pressed
- **THEN** each closes at once

#### Scenario: The mascot comes at the end of a fiche resumed
- **GIVEN** a fiche in progress at 40 %
- **WHEN** it is opened, resumed, then scrolled to its end
- **THEN** the mascot looks over the bar

#### Scenario: The mascot does not come for a fiche already finished
- **GIVEN** a fiche « Lu », a fiche whose end shows without scrolling, and one whose last section is chosen in the « Sommaire »
- **WHEN** each shows its end
- **THEN** the mascot does not come

#### Scenario: The mascot comes without a bar, and in the review
- **GIVEN** a fiche of one section, then a fiche opened from a card of the review
- **WHEN** the end of each is reached
- **THEN** the mascot looks over what floats at the bottom of the first, then over the bar of the review, and stays

#### Scenario: Neither reduced motion nor the largest texts show the mascot
- **GIVEN** iOS set to reduce motion, then an accessibility text size
- **WHEN** the end of a fiche is reached
- **THEN** the mascot does not come, and the check of the ring is whole at once in the first

#### Scenario: The ring draws a check as it closes
- **GIVEN** a fiche with a reading bar
- **WHEN** the user scrolls to its end, then a little back
- **THEN** the check is drawn as the ring says 100 %, then goes

#### Scenario: VoiceOver meets neither the check nor the mascot
- **WHEN** the elements of a fiche are read in order at its end
- **THEN** they are the same as without them
