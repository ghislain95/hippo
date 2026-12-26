## ADDED Requirements

### Requirement: The list follows the card in front
While its cards are open, the list of an edition SHALL be brought, without animation, to the line of the event whose card came to rest in front: in the middle of the screen, or as near as the page allows; to its end for the last card; and, for the event touched, to where its line stood under the finger. What waits for a scroll to enter SHALL first be at its place. It SHALL be so in Aujourd'hui and for a previous morning, however the cards were opened. An event that has no line, dismissed, moves nothing. A list that has gone meanwhile, its edition read, made again or replaced, MUST NOT be moved by them (RG-122, RG-124).

#### Scenario: The list is at the line of the event read last
- **GIVEN** an edition of nine events in Aujourd'hui, then in a previous morning, its first line touched
- **WHEN** four swipes to the left are made
- **THEN** the list was brought each time to the line in front, without animation, and closing the cards moves nothing

#### Scenario: The line touched is where it was left
- **GIVEN** the first line of « Ta veille » touched near the bottom of the screen, below « Voir les 3 autres »
- **WHEN** the card before is brought in front, which shows these others in the list, then the one touched again
- **THEN** the line touched is at the height on the screen it had at the touch

#### Scenario: The list is at its end after the last card
- **GIVEN** the last event of an edition, opened from its line
- **WHEN** the last card is brought in front, then the screen closed
- **THEN** « C'est tout pour ce matin » is in the middle of the screen

#### Scenario: A list folded meanwhile is not moved
- **GIVEN** the cards of an edition to read
- **WHEN** a sync gives the edition as read, then a swipe is made
- **THEN** under them Aujourd'hui stays at its top, with « Édition du matin lue »

### Requirement: The sea rises at the end of the edition
The end of an edition, in its list, SHALL be written over a sea that rises as the page is scrolled to it, stops with the finger and goes back the same way; it moves by nothing else, and shows no mascot. What is written on it, « J'ai terminé » included, SHALL keep a contrast of 4.5:1. With reduced motion the sea SHALL be at its place from the first drawing. It SHALL be hidden from VoiceOver (RG-122, RG-124, ADR-0051).

#### Scenario: The sea rises with the scroll
- **GIVEN** an edition in Aujourd'hui, then in a previous morning
- **WHEN** the page is scrolled until its end comes into view, then to its end, then back
- **THEN** the sea is low, at its place, then low again, and nothing of it moves while the page is still

#### Scenario: With reduced motion the sea is at its place
- **GIVEN** iOS set to reduce motion
- **WHEN** the page is scrolled to the end of the edition
- **THEN** the sea was at its place all along

#### Scenario: What is written on the sea is readable
- **WHEN** the end of an edition is shown in the light theme, then in the dark one
- **THEN** its texts and the label of « J'ai terminé » have 4.5:1 at least on what is under them, and no mascot is there

## MODIFIED Requirements

### Requirement: A surplus is folded, never thrown away
Beyond 6 general events and 4 tech events not dismissed, the others SHALL be folded under « Voir les N autres », which shows them at the end of their section. One event alone SHALL never be folded so. A section SHALL show its others too once the card of one of them has come to rest in front (`story-screen`) (RG-122, RG-133).

#### Scenario: A busy day folds its surplus
- **GIVEN** an edition of 9 general events and 8 tech events
- **WHEN** Aujourd'hui is shown, then « Voir les 3 autres » is touched
- **THEN** 6 general and 4 tech events were shown, with « Voir les 3 autres » and « Voir les 4 autres », then the 9 general ones and still 4 tech ones, and the focus of VoiceOver is on the seventh

#### Scenario: One event more is shown
- **GIVEN** an edition of 7 general events
- **WHEN** Aujourd'hui is shown
- **THEN** the 7 are visible, without « Voir »

#### Scenario: A dismissed event leaves room
- **GIVEN** an edition of 8 general events, two of them dismissed
- **WHEN** Aujourd'hui is shown
- **THEN** the 6 others are visible, without « Voir », and « 2 écartées · Revoir » under them

#### Scenario: A folded event read in its card is shown by the list
- **GIVEN** an edition of 9 general events, 3 of them under « Voir les 3 autres »
- **WHEN** the sixth is touched, the next card brought in front, then the screen closed
- **THEN** the 9 general events are visible, without « Voir », the seventh without its dot

### Requirement: « J'ai terminé » alone makes the edition read
An edition to read SHALL end with « J'ai terminé », in its list and on the last of its cards (`story-screen`). Touching it SHALL make its unread events read, fold the edition into one line, « Édition du matin lue », bring the screen back to its top and record it (`offline-writes`). Nothing else SHALL make an edition read: neither the scroll, nor reaching the last card, nor opening or marking every event. An edition read SHALL be one line wherever it was read; touching that line SHALL show it again in place, without « J'ai terminé », and fold it again (RG-97, RG-123).

#### Scenario: The readings move up once the edition is finished
- **GIVEN** an edition to read, an item to read, and a server that does not answer
- **WHEN** « J'ai terminé » is touched
- **THEN** « Édition du matin lue » is visible, no event is, « À lire » comes next, and the screen is back at its top

#### Scenario: Reaching the end does not make the edition read
- **GIVEN** an edition to read
- **WHEN** every event is opened, the last card reached and the list scrolled to its end, then left and shown again
- **THEN** every event is read, the edition is still to read, and nothing was sent about the edition

#### Scenario: Finishing reads the unread events
- **GIVEN** an edition of three unread events, without network
- **WHEN** « J'ai terminé » is touched, then its line
- **THEN** the three lines have no dot

#### Scenario: An edition read on the other iPhone is one line
- **GIVEN** an edition shown to read
- **WHEN** a sync gives it as read
- **THEN** « Édition du matin lue » is visible, no event is, and the screen is back at its top without animation

#### Scenario: An edition read can be opened again
- **GIVEN** an edition read
- **WHEN** its line is touched, then touched again
- **THEN** its titles were visible without « J'ai terminé », then are not, and nothing was sent
