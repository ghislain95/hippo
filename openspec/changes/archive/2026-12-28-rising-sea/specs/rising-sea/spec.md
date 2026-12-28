# rising-sea Specification

## Purpose
How the review opens from the scene of Aujourd'hui: the sea of the scene rises, covers the screen, and leaves the review as it falls. What it covers, what it holds back and for how long, and when there is none. What the review then shows is in `review-screen`. Every scenario runs in jest; what only a device can show is listed in the design of the change.

## ADDED Requirements

### Requirement: The sea rises over the whole screen, then leaves the review
Pressed in the scene of Aujourd'hui, « Faire la revue » SHALL make a sea of three waves rise from under the bottom of the screen until it covers all of it, the native bars, the tabs and a message included; the review SHALL open under it, then the sea SHALL fall under the bottom of the screen and be gone. The mascot SHALL dive across it once, from beyond an edge to beyond the other, leaving bubbles. The sea SHALL be a decoration, not read by VoiceOver, and nothing of it SHALL be there before the button is pressed nor once it has fallen. Nothing else SHALL make it rise: « Reprendre », a link, the widget and a notification open what they open as before (RG-70, ADR-0051).

#### Scenario: The sea rises, covers the screen, and leaves the review
- **GIVEN** a copy with an item analysed since the last review, and a server that answers it
- **WHEN** « Faire la revue » is pressed, and two seconds pass
- **THEN** Aujourd'hui was still the screen shown while the sea rose, the review opened once it covered, the sea then fell over it, and nothing of the sea is left

#### Scenario: The mascot dives across the sea, once
- **WHEN** « Faire la revue » is pressed
- **THEN** a diving mascot goes from beyond the left edge of the window to beyond the right one, with its bubbles, and none is left with the sea gone

#### Scenario: Only « Faire la revue » makes the sea rise
- **GIVEN** a scene that offers « Reprendre »
- **WHEN** « Reprendre » is pressed, then the review is opened by its link
- **THEN** no sea was drawn, and each screen opened at once

### Requirement: The sea is that of the hour
The three waves SHALL have the colours of the sea of the scene at the moment of the touch, in the theme shown, and keep them until the sea is gone. The clock and the battery SHALL keep the colour they had at the touch as long as the sea rises and covers, whatever the screen under it asks, and take the one that screen asks as soon as the sea starts to fall. The sea SHALL cover the screen whatever its size, and at every text size (ADR-0051).

#### Scenario: The sea has the colours of the scene
- **WHEN** « Faire la revue » is pressed at 09:00 in the light theme, then at 23:00 in the dark one
- **THEN** each wave has, both times, the colour of the same wave of the scene

#### Scenario: The clock is readable over the sea
- **GIVEN** the light theme, at 09:00, then at 23:00
- **WHEN** the sea rises, covers, then falls
- **THEN** at 09:00 the clock is dark from the touch to the end; at 23:00 it is ivory over the scene and as long as the sea rises and covers, then dark as soon as it falls

#### Scenario: The sea covers the smallest and the largest screens
- **WHEN** the sea is up on a window of 375 by 667 points, of 440 by 956, and of 1024 by 1366, at the largest text size
- **THEN** the lowest point of the furthest wave is above the top of the window, and the water goes down under its bottom

### Requirement: The review opens without its slide, and closes with it
Under the sea the review SHALL be shown without the slide of iOS. Once shown, or a second after the sea covered at the latest, it SHALL have it back: the back button and the swipe from the left edge SHALL leave it as they did before this change, while the sea falls as after, and without any sea. A swipe to the right elsewhere than from the edge SHALL still pass a card and not go back (RG-148, ADR-0057).

#### Scenario: The review gives up its slide for its opening alone
- **WHEN** the review opens under the sea, then iOS tells that it is shown
- **THEN** its screen had no animation when it was pushed, has the one of iOS since, and its gesture on the whole screen is still off

#### Scenario: A review completed by a hundredth item closes with its slide
- **GIVEN** a review opened under the sea
- **WHEN** it is completed, and its hundredth item is shown
- **THEN** the screen that then closes has the animation of iOS

#### Scenario: The review opened by a link keeps its slide
- **WHEN** the review is opened by its link
- **THEN** its screen has the animation of iOS from its first drawing

#### Scenario: The review is left while the sea falls
- **GIVEN** the sea that falls over the review
- **WHEN** the user goes back, then presses « Faire la revue » before the sea is gone
- **THEN** Aujourd'hui was shown, the review opened again at once with the animation of iOS, and no second sea was drawn

### Requirement: Nothing holds the sea up
The sea SHALL fall by the clock: as soon as the review is shown with what it was answered, and 260 ms after it covered the screen at the latest, whatever the server, iOS or the review do. Once covered, Aujourd'hui MUST NOT be seen again before the review: until iOS shows the review, what the sea uncovers SHALL be a page of its colour, gone with the sea at the latest. The review then SHALL show what it would have shown without it: its wait, its cards, « Rien de neuf », no network or a refused access. An app put aside meanwhile SHALL be found on the review, without the sea (RG-70, ADR-0018).

#### Scenario: A late answer does not hold the sea
- **GIVEN** a server that answers the review after three seconds
- **WHEN** « Faire la revue » is pressed
- **THEN** the sea falls 260 ms after it covered, over « Chargement de la revue… », and the cards come with the answer

#### Scenario: An answer that is there lets the sea fall sooner
- **GIVEN** a server that answers at once
- **WHEN** the sea covers, and iOS tells that the review is shown
- **THEN** the sea falls then, before the 260 ms

#### Scenario: Aujourd'hui is not seen again once the sea has covered it
- **GIVEN** an iPhone that tells that the review is shown only after the sea started to fall
- **WHEN** the sea falls
- **THEN** a page of the colour of the review is under it until then, and the review is there once it is told

#### Scenario: Without the server the sea falls on what the review says
- **WHEN** « Faire la revue » is pressed without any network, then with an access that the server refuses
- **THEN** the sea is gone each time, and the review says what it says today, with « Réessayer »

#### Scenario: An app put aside is found on the review
- **WHEN** « Faire la revue » is pressed, the app put aside while the sea rises, covers or falls, then brought back a minute later, its late timers all given at once
- **THEN** the review is shown, and nothing of the sea is left

### Requirement: The sea opens one review, or none
While it rises and covers, and as it falls until iOS shows the review, the sea SHALL take every touch, so that nothing that is not seen is pressed; gone, it takes none. A second touch on « Faire la revue » while it rises or covers SHALL do nothing. When Aujourd'hui is no longer the screen shown once the sea covers, because a notification or a link brought another one, the review MUST NOT open, its read SHALL be abandoned, and the sea SHALL fall on the screen that came. One that comes over the review while the sea covers SHALL be what the sea falls on too, the review under it; so SHALL be Aujourd'hui, if the review is taken away meanwhile. A sync that takes the button away meanwhile SHALL change nothing (RG-70, RG-71).

#### Scenario: A second touch opens one review
- **WHEN** « Faire la revue » is pressed twice in a row, then a third time while the sea rises
- **THEN** one sea was drawn, the server received one `GET /api/review`, and one step back shows Aujourd'hui

#### Scenario: The sea takes the touches until it falls
- **GIVEN** an iPhone that shows the review while the sea covers
- **WHEN** the sea rises, covers, then falls
- **THEN** it takes the touches in the first two, and lets them through from the start of the third

#### Scenario: The sea keeps the touches until iOS shows the review
- **GIVEN** a sea that has started to fall, and an iPhone that does not show the review yet
- **WHEN** a finger touches the screen, then iOS shows the review
- **THEN** the sea takes the first touch, and lets the next ones through; had iOS told nothing, it would be gone at its time all the same

#### Scenario: Another screen came while the sea rose
- **GIVEN** « Faire la revue » pressed, with a server that has not answered
- **WHEN** a link opens an item before the sea covers
- **THEN** the item stays the screen shown, the review is not opened, its read is aborted, and the sea falls and is gone

#### Scenario: A screen that comes over the review while the sea covers is what the sea falls on
- **GIVEN** a review that has just opened under the sea, which iOS does not show yet
- **WHEN** a link opens an item
- **THEN** nothing stands between the sea and the item, on which the sea falls in its time, and one step back shows the review

#### Scenario: A review taken away while the sea covers leaves Aujourd'hui seen, and touched
- **GIVEN** the sea that covers, the review just opened under it
- **WHEN** the notification of the morning brings Aujourd'hui back
- **THEN** nothing hides Aujourd'hui any more under the sea, which falls in its time and lets the touches through

#### Scenario: A sync that empties the scene does not stop the review
- **GIVEN** « Faire la revue » pressed
- **WHEN** a sync brings the date of a review completed elsewhere before the sea covers
- **THEN** the review opens all the same

### Requirement: The cards come up out of the water, and answer at once
When the review is answered before the sea falls, its cards SHALL come up together from under their place as it falls, once, and take a finger and their buttons from the moment it starts to fall, once iOS shows them. Cards that come later SHALL be at their place at once, and so SHALL be every card that comes in front afterwards (RG-148, ADR-0051).

#### Scenario: The cards come up with the sea that falls
- **GIVEN** a server that answers at once
- **WHEN** the review opens under the sea
- **THEN** the pile of cards comes up from under its place as the sea starts to fall, not before, once, and the next card, « Bien rangé » pressed, is at its place

#### Scenario: A card is passed while the sea still falls
- **GIVEN** the sea that has just started to fall over a review of two items
- **WHEN** « Bien rangé » is pressed
- **THEN** the second card is in front before the sea is gone

#### Scenario: Cards that come after the sea are simply there
- **GIVEN** a server that answers after three seconds
- **WHEN** the answer comes
- **THEN** the cards are at their place, without any movement

### Requirement: Without movement, the review opens as before
With reduced motion, or while a screen reader runs, « Faire la revue » SHALL open the review at once, without any sea, with the animation of iOS, and read it once its screen is there. A setting turned on while the sea is up SHALL change nothing to its end (ADR-0051).

#### Scenario: With reduced motion the review opens at once
- **GIVEN** iOS set to reduce motion
- **WHEN** « Faire la revue » is pressed
- **THEN** the review is shown at once, no sea nor mascot was drawn, and its cards do not move

#### Scenario: With VoiceOver the review opens at once
- **GIVEN** VoiceOver on
- **WHEN** « Faire la revue » is pressed
- **THEN** the review is shown at once, and no sea was drawn

#### Scenario: Reduced motion turned on while the sea is up
- **WHEN** iOS is set to reduce motion while the sea rises
- **THEN** the review opens, and nothing of the sea is left after its time
