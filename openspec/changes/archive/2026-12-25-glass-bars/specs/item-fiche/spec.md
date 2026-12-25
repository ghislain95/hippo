# Spec Delta

## MODIFIED Requirements

### Requirement: The position is measured on the template only
The position SHALL be how far the top of the visible area went from the top of the content towards the point where the end of the template shows, from 0 to 1; what lies below the template (annotations, capture note, original) MUST NOT count; the ring of the reading bar (`fiche-contents`) SHALL show it or, in a fiche that has none, a thin progress bar right under the navigation bar whatever the scroll, never both (RG-75, RG-76, RG-149).

#### Scenario: Scrolling to the end of the template is the whole fiche
- **GIVEN** a fiche whose template ends 3 000 points down a content of 4 000, in a visible area of 800
- **WHEN** it is scrolled to 1 100, then to 2 200, then to 3 200
- **THEN** the progress bar shows 50 %, then 100 %, then 100 %

#### Scenario: The progress bar stays under the native bar
- **GIVEN** a fiche of two sections, without a reading bar, taller than the screen, opened under a native bar
- **WHEN** it is scrolled down
- **THEN** the progress bar is right under the native bar, as before the scroll

#### Scenario: One progress at a time
- **GIVEN** a fiche of two sections, then one of five
- **WHEN** each is scrolled to 50 %
- **THEN** the first shows 50 % under the native bar, and the second 50 % on the ring of its reading bar alone

### Requirement: Reopening a fiche in progress offers to resume
Opening a fiche « En cours » whose position is 1 % or more SHALL show « Reprendre à N % » over the bottom of the fiche, above its reading bar and the bar of the review when they are there, covering neither; it scrolls the fiche to that position. Its ✕, any scroll by the user, or a jump of the « Sommaire » SHALL remove it, and so SHALL another analysis that replaces the open fiche. Its coming and its leaving MUST NOT move the content. The position resumed SHALL be the one recorded, not the rounded percentage shown: resuming alone MUST NOT mark the fiche « Lu ». What the fiche passes by on its way there MUST NOT be read: the position kept stays the one resumed until the fiche is there or, when a finger stops it on its way, until the user has scrolled a screen from where it stopped, as after a jump (RG-62, RG-75, RG-76, RG-149).

#### Scenario: Reprendre scrolls to the position
- **GIVEN** an item in progress at 40 % with a fiche
- **WHEN** its fiche is opened and « Reprendre à 40 % » is pressed
- **THEN** the fiche is scrolled to 40 % and the offer is gone

#### Scenario: The height of the offer does not move the position resumed
- **GIVEN** an item in progress at 50 % whose fiche is barely taller than the visible area
- **WHEN** its fiche is opened and « Reprendre à 50 % » is pressed
- **THEN** the fiche is at 50 % once the offer is gone

#### Scenario: Resuming near the end does not read the fiche
- **GIVEN** an item in progress at 94.6 % whose fiche is barely taller than the visible area
- **WHEN** its fiche is opened, « Reprendre à 95 % » is pressed and the fiche is left
- **THEN** no position is sent to the server and the item is still « En cours »

#### Scenario: Leaving while the fiche goes back keeps the position
- **GIVEN** an item in progress at 40 % whose « Reprendre à 40 % » was just pressed
- **WHEN** the fiche is left while it scrolls by 5 %
- **THEN** no position is sent, and the item is still at 40 %

#### Scenario: A finger that stops the way back reads from there after a screen
- **GIVEN** an item in progress at 40 %, its fiche ten screens long, whose « Reprendre à 40 % » was just pressed
- **WHEN** a finger stops the fiche at 4 % and scrolls it by less than a screen, then by a whole one
- **THEN** the position is still 40 % the first time, and the second time the one shown

#### Scenario: The offer goes with its ✕ or a scroll
- **GIVEN** an item in progress at 40 % opened twice
- **WHEN** the ✕ of the offer is pressed the first time, and the fiche is scrolled the second time
- **THEN** the offer is gone both times, and the fiche was not moved to 40 %

#### Scenario: The offer goes when the fiche is analysed again
- **GIVEN** an item in progress at 40 % whose fiche is open, « Reprendre à 40 % » shown
- **WHEN** a sync brings another analysis of the item, its position back to 0
- **THEN** the offer is gone, and no position is sent to the server when the fiche is left

#### Scenario: Nothing moves when the offer leaves
- **GIVEN** a fiche opened with « Reprendre à 40 % »
- **WHEN** the user scrolls it by a few points
- **THEN** the offer is gone, and every part of the fiche has the same place in the content as before

### Requirement: A scroll does not redraw the fiche
The whole fiche SHALL be drawn at its opening, whatever its length, so that its text can be selected, read by VoiceOver, measured and gone to. While it is scrolled, only the progress, the percentage said by its header, the reading bar and the title of the native bar SHALL be drawn again, each only when what it says changes; no part of the fiche SHALL be (RG-41, RG-75, RG-149).

#### Scenario: Scrolling redraws no section
- **GIVEN** a fiche of fifteen sections, open
- **WHEN** it is scrolled by the user in sixty steps from 0 to 100 %
- **THEN** none of its sections was drawn again, and its ring shows 100 %

#### Scenario: A fiche of 40,000 characters is whole
- **GIVEN** a `generic` fiche of 40 000 characters in thirty sections
- **WHEN** it is opened
- **THEN** every text of the thirty sections is on the screen, and its « Sommaire » lists the thirty

### Requirement: A fiche opened from a card of the review can be settled there
A fiche opened from a card of the review SHALL show « Corriger » and « Bien rangé » in a bar at its bottom, whatever the scroll, as long as the copy holds the item; at the accessibility text sizes, the bar SHALL end the fiche instead of covering it; opened from anywhere else, the list of the review included, it MUST NOT show them. « Bien rangé » SHALL close the fiche, then, once it is closed, pass its card (`review-screen`), without waiting more than a second for iOS to tell it; « Corriger » SHALL open the sheet « Corriger » above the fiche, which stays open and is not left for it; pressed while that sheet opens, « Bien rangé » SHALL do nothing. Two quick presses on what opens a sheet, here or anywhere in a fiche, SHALL open it once. The bar MUST NOT hide the end of the fiche, which SHALL be counted as seen only above it. Nothing else changes: the whole fiche is there, opening it starts its reading, closing it records its position (RG-60, RG-75, RG-76, RG-148).

#### Scenario: Bien rangé in the fiche closes it and passes the card
- **GIVEN** a review showing the card of Helm, then Tarte tatin, and the fiche of Helm opened from its card
- **WHEN** « Bien rangé » is pressed in the fiche
- **THEN** the review is shown again on the card of Tarte tatin, and the server received no `POST /api/review/done`

#### Scenario: The card leaves once the fiche is closed
- **GIVEN** the fiche of Helm opened from its card, Tarte tatin being next
- **WHEN** « Bien rangé » is pressed, and the fiche has started to close
- **THEN** the card of Helm is still the one shown, then Tarte tatin once the fiche is closed, or within a second when iOS does not tell it

#### Scenario: Corriger in the fiche opens the sheet and keeps the fiche
- **GIVEN** the fiche of Helm opened from its card, and a server that accepts writes
- **WHEN** « Corriger » is pressed, the type changed to Article technique, and « OK » pressed
- **THEN** the fiche of Helm is still shown, with « Article technique » and its two buttons, and going back shows the card of Helm with « Article technique »

#### Scenario: Bien rangé pressed while Corriger opens does nothing, and answers once it is closed
- **GIVEN** the fiche of Helm opened from its card
- **WHEN** « Corriger » then « Bien rangé » are pressed before the sheet covers them, the sheet closed with « Annuler », and « Bien rangé » pressed again
- **THEN** the sheet « Corriger » was shown, then the fiche of Helm, then the review on its next card

#### Scenario: Two presses on Corriger open one sheet
- **GIVEN** the card of Helm, then its fiche opened from it
- **WHEN** « Corriger » is pressed twice in a row on each, and « Annuler » once
- **THEN** each time, the screen « Corriger » was pressed on is shown again

#### Scenario: Corriger in a short fiche does not mark it as read, going back does
- **GIVEN** the fiche of an item to read, opened from its card, whose end shows without scrolling
- **WHEN** « Corriger » is pressed, the sheet closed with « Annuler », then « Bien rangé » pressed
- **THEN** the item was still in progress once the sheet was closed, and is read once the fiche is

#### Scenario: At the largest text sizes the bar ends the fiche instead of covering it
- **GIVEN** the fiche of Helm opened from its card
- **WHEN** it is shown at a standard text size, then at an accessibility size
- **THEN** « Corriger » and « Bien rangé » are over the bottom of the screen, their height left free under the fiche, then are the last lines of the fiche, nothing being covered

#### Scenario: A fiche opened from elsewhere has no such bar
- **GIVEN** the same item in « À lire », in the Bibliothèque and in the list of the review
- **WHEN** its fiche is opened from each
- **THEN** « Bien rangé » is absent from the three

#### Scenario: The fiche opened from a card is whole
- **GIVEN** the example fiche of each content type, in a review
- **WHEN** each is opened from its card
- **THEN** each shows every section it shows when opened from the Bibliothèque

#### Scenario: The bar does not count as fiche already seen
- **GIVEN** a fiche opened from its card, whose template ends 3 000 points down a content of 4 000, in a visible area of 800 of which the bar covers 80
- **WHEN** it is scrolled to 2 200, then to 2 280
- **THEN** the progress shown is less than 100 %, then 100 %

#### Scenario: An item whose last analysis failed is settled the same way
- **GIVEN** a review showing the card of an item whose last analysis failed after an earlier one, with « Échec »
- **WHEN** its card is touched
- **THEN** its earlier fiche is shown whole with its notice, « Corriger » and « Bien rangé » at its bottom

#### Scenario: An item the copy does not hold yet has no bar
- **GIVEN** a review showing the card of an item the copy does not hold yet
- **WHEN** its card is touched
- **THEN** its screen says that it is not in the copy, without « Corriger » nor « Bien rangé », and going back shows the same card

#### Scenario: Opening a fiche from a card starts its reading
- **GIVEN** a review showing the card of an item to read, with a fiche
- **WHEN** the card is touched, then the user goes back
- **THEN** the item is in progress, and the card alone, before the touch, had changed nothing
