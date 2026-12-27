# card-opening Specification

## Purpose
How a card opens what it shows: its screen grows out of it by the native zoom of iOS and goes back into it, or into none once it has gone; a touch right after a return is kept; the card that gets its screen back settles. What the tiles around it do is in `library-shelves`, what a fiche does once pulled in `item-fiche`, the page of a category in `library`.

## Requirements

### Requirement: A card opens by growing from its place
A card of « À lire », « Remonté à la surface », « Reprendre la lecture », « Plonger » and the review, the tile of a category that opens its page, and the line of an event of an edition, SHALL open their screen by the zoom of iOS, which grows from them (iOS 18 and later; an ordinary push before, and with reduced motion). Any other row of a list, an access, « Ouvrir » of a menu and a link SHALL keep the push. The screen, its tab and the touch that opens it MUST be the same either way (RG-75, RG-100, RG-101, RG-122, RG-131, RG-151, RG-152, ADR-0051).

#### Scenario: Each card opens its screen by growing from itself
- **GIVEN** an item in progress, two to read, a forgotten one, « Plonger », and Cuisine, a category without subcategory
- **WHEN** the card of each, then the tile of Cuisine, is touched
- **THEN** the fiche of each item, then the page of Cuisine, is shown in the tab it was touched in, and grew from what was touched

#### Scenario: What is not a card opens by a push
- **GIVEN** the same items, and Tech, a category with Dev under it
- **WHEN** a row of a list, an access, « Ouvrir » of the menu of a card, and « Tout Tech » are touched
- **THEN** each screen opens by a push, and Tech, touched, unfolds in place and opens nothing

#### Scenario: A card that grows keeps its gestures
- **GIVEN** a card of « À lire »
- **WHEN** it is swiped beyond a third, one of its two buttons pressed, then « Épingler » chosen in its menu
- **THEN** each action was done, and no fiche was opened

#### Scenario: Two touches open one screen
- **WHEN** a card of « À lire », then the tile of Cuisine, is touched twice in a row
- **THEN** each opens once: one step back shows Aujourd'hui, then the shelves, and nothing opens again by itself

#### Scenario: With reduced motion a card opens by a push
- **GIVEN** iOS set to reduce motion
- **WHEN** a card of « À lire » is touched
- **THEN** its fiche opens by a push

#### Scenario: The line of an event grows into its card
- **GIVEN** the edition of the day and the one of a previous morning
- **WHEN** the line of an event of each is touched
- **THEN** its card is shown in the tab it was touched in, and grew from that line

#### Scenario: A line that grows keeps its gestures
- **GIVEN** the line of an unread event
- **WHEN** it is swiped beyond a third, then « Suivre » chosen in its menu, then « Ouvrir »
- **THEN** the first two actions were done without opening anything, and « Ouvrir » opened the event by a push

### Requirement: A screen goes back into its own card or into none
Closed by the back button, from the left edge or by a pull, a screen SHALL go back into the card it was opened from while that card shows the same thing, and MUST NOT go into the card of another. When its card has gone, as that of an item to read once opened, it SHALL close to the middle of the screen, over a page already up to date. The cards of an edition SHALL go back into the line touched while its event is the one in front; from any other card, they SHALL close to the middle, over the list brought to the line of the event read last (`edition-screen`), and into no line. While a card grows, the page it is on SHALL keep what it shows, and take what changed once the screen covers it, or 1.5 s later at the latest (RG-75, RG-100, RG-101, RG-122, RG-151).

#### Scenario: The card of an item read further takes its fiche back
- **GIVEN** « Reprendre la lecture » on an item at 20 %
- **WHEN** it is opened, read to 40 %, then closed
- **THEN** the fiche went back into the same card, which says 40 %

#### Scenario: A fiche never goes back into the card of another item
- **GIVEN** two items in progress, and two forgotten ones
- **WHEN** the card of « Reprendre la lecture » is opened and read to its end, then that of « Remonté à la surface » is opened, each closed
- **THEN** each block shows another item, on a card that no fiche went back into

#### Scenario: Aujourd'hui is up to date before the fiche closes
- **GIVEN** three items to read
- **WHEN** the first card of « À lire » is touched, and its fiche covers the page
- **THEN** under it, « À lire » shows the second in front, with « 1 sur 2 », and « Reprendre la lecture » is absent; scrolled to 20 %, « Reprendre la lecture » shows it before the fiche is closed, and closing the fiche moves nothing on the page either way

#### Scenario: The page keeps still while a card grows
- **GIVEN** three items to read and none in progress
- **WHEN** the first card of « À lire » is touched, and its fiche is not over the page yet
- **THEN** Aujourd'hui still shows that card in front, with « 1 sur 3 », without « Reprendre la lecture »; it is up to date once the fiche covers it, and 1.5 s after the touch even if iOS tells nothing

#### Scenario: The cards never go back into the line of another event
- **GIVEN** an edition of three events
- **WHEN** the first is touched and closed; then touched, the second brought in front, and closed; then touched, the second brought in front, then the first again, and closed
- **THEN** the screen went back into the line of the first, into none, then into the line of the first

#### Scenario: A dismissed event takes its card back into no line
- **GIVEN** the card of an event, opened from its line
- **WHEN** « Pas pour moi » is touched, its card brought back in front, and the screen closed
- **THEN** the screen went back into no line, and the list is shown without that event

#### Scenario: The edition keeps still while a line grows
- **GIVEN** an unread event
- **WHEN** its line is touched, and its card is not over the page yet
- **THEN** the line still has its dot, and « 3 non lues » is still written; both are up to date once the card covers the page

### Requirement: A touch right after a return is not lost
What opens by growing, touched while iOS has not yet told that the screen before has gone SHALL open as soon as it has, by a push. The last touch alone SHALL count, and none SHALL be kept once another screen is open, nor more than 1.5 s (RG-75, RG-122, RG-131).

#### Scenario: A card touched at the end of a return opens
- **GIVEN** a fiche closed with the finger, whose end iOS has not told
- **WHEN** a second, then a third card is touched, and iOS tells the end
- **THEN** the fiche of the third is open, once, and one step back shows Aujourd'hui

#### Scenario: A return called off keeps no touch
- **GIVEN** a fiche pulled half way, then let go
- **WHEN** it is closed for good, and nothing is touched
- **THEN** Aujourd'hui is shown, and nothing opens

#### Scenario: A touch is forgotten after a while, whatever brings the page back
- **GIVEN** a card touched while a fiche closes, then another fiche opened by a link over it
- **WHEN** both are left a minute later
- **THEN** Aujourd'hui is there, and no fiche opens by itself

#### Scenario: A line touched at the end of a return opens
- **GIVEN** the cards of an edition closed with the finger, whose end iOS has not told
- **WHEN** another line is touched, and iOS tells the end
- **THEN** the card of that event is open, once

### Requirement: A card settles when its screen is back in it
« Reprendre la lecture », a card of « Plonger », a tile, and the line of the event read last SHALL settle once the screen that grew has closed on them: down to 98 % of their size and back in 300 ms, while one outline of ink, ivory on the water of « Plonger », leaves their edge and fades in 620 ms. It SHALL hold nothing. A card that has gone, one of the review and any card with reduced motion MUST NOT settle. After an opening that grew from the card, VoiceOver SHALL be on it once iOS tells the end of the return; it SHALL never meet the outline (RG-101, RG-122, RG-131, RG-152, ADR-0051).

#### Scenario: A card settles once
- **GIVEN** « Reprendre la lecture », a card of « Plonger » and the tile of Cuisine, each opened
- **WHEN** each screen is back in its card
- **THEN** the card settles once with its outline, a second later nothing of either is left, and neither was there before

#### Scenario: A card settles when it lands, not when the finger lets go
- **GIVEN** the page of Cuisine, opened from its tile
- **WHEN** it is closed by its button, then again with the finger from the left edge
- **THEN** the tile settles as the transition ends the first time, a quarter of a second after the finger let go the second time, and once each time

#### Scenario: A card that settles can be touched
- **WHEN** a card is touched while it settles
- **THEN** its screen opens

#### Scenario: What did not come back settles nothing
- **GIVEN** a fiche pulled half way and let go, one whose card has gone, one of the review, and one closed with reduced motion
- **WHEN** the movement of each is over
- **THEN** no card settles and no outline is drawn

#### Scenario: VoiceOver is on the card again
- **WHEN** the fiche of « Reprendre la lecture » is closed, and iOS tells the end
- **THEN** VoiceOver is on that card, reads it as before, and the outline is not read

#### Scenario: The line of the event read last settles
- **GIVEN** an edition of three events
- **WHEN** the first is touched, the third brought in front, and the screen closed
- **THEN** the line of the third settles once, alone, and VoiceOver is on it

#### Scenario: The cards closed on no event settle nothing
- **GIVEN** the cards of an edition
- **WHEN** they are closed on the last card, then, opened again, on an event dismissed there, then, opened by « Ouvrir » of a menu, on another event
- **THEN** no line settles, and no outline is drawn
