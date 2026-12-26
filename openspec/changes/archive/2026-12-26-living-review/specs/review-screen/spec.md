## ADDED Requirements

### Requirement: The card held leans towards the finger
While a finger rests on the card in front, of an item or of a proposal, the card SHALL lean towards it, what is under the finger going down, by 6.5 degrees at its edges, come a little closer and cast a deeper shadow; taken sideways, it SHALL lean on with the finger. It SHALL start 130 ms after the touch, or at once when it is taken sideways, so that a scroll which starts on it shows nothing, and be flat again once the finger lets go, the scroll or iOS takes the touch, or the card leaves. On its picture a light SHALL follow the finger while it is held, the icon keeping a contrast of 3:1 at least, and the curves of a picture without an image SHALL slide against the drag. A tall card SHALL lean less. Leaning MUST NOT write, open nor close anything, nor take a press from a button of the card. With reduced motion the card SHALL stay flat, and answer by its pressed colour alone (RG-148, ADR-0051).

#### Scenario: The card leans towards the corner that is held
- **GIVEN** the card of Helm
- **WHEN** a finger rests near its top left corner, then lets go
- **THEN** the card leaned towards that corner, a little larger, over its shadow of what is held, then is flat again at its level

#### Scenario: A scroll that starts on the card does not make it lean
- **WHEN** a finger is put on the card, and the scroll takes the touch 100 ms later
- **THEN** the card never leaned

#### Scenario: A card taken sideways leans on with the finger
- **GIVEN** the card of Helm
- **WHEN** a finger takes it to the right, then lets it go before the third
- **THEN** it leaned more the further it went, never by more than 16 degrees, and is flat again at its place

#### Scenario: The light and the curves follow the finger
- **GIVEN** the card of an item without an image
- **WHEN** a finger holds it, then takes it to the right
- **THEN** a light is on its picture, under the finger, and moves with it, and its curves slide to the left, by 24 points at most

#### Scenario: A button of a leaning card keeps its press
- **GIVEN** the card of the proposed category Kubernetes
- **WHEN** a finger holds « Accepter » until the card leans, then lets go
- **THEN** the server received the acceptance, once

#### Scenario: A tall card leans less
- **WHEN** a card as tall as two screens is held near its bottom
- **THEN** its edge does not come nearer than the one of a card that fits the screen

#### Scenario: A light leaves the icon readable
- **WHEN** the light, at its strongest, is laid over each colour of the palette
- **THEN** the icon of the kind keeps a contrast of 3:1 at least

#### Scenario: With reduced motion the held card stays flat
- **GIVEN** iOS set to reduce motion
- **WHEN** a finger holds the card of an item, then takes it to the right
- **THEN** it does not lean nor change its shadow, no light shows, and its pressed colour answers

### Requirement: The place of the card and the counts roll
The place of the card shown SHALL roll to its new number each time the card changes, and the count of a category as the card lands in it (`app-motion`). VoiceOver SHALL read them as before (RG-148).

#### Scenario: The place rolls from a card to the next
- **GIVEN** a review of twelve items on « 9 sur 12 »
- **WHEN** a card is passed, then « Précédente » pressed
- **THEN** « 10 sur 12 », then « 9 sur 12 » are on the screen at once, the digits rolling up, then down, « sur 12 » staying as it is

#### Scenario: The count of a category rolls as the card lands
- **GIVEN** the row showing Tech with 1
- **WHEN** another card of Tech is passed
- **THEN** its count is 2, whose digit rolls as the card lands and not before

### Requirement: The night rises at the end of the review
Once the last card has landed, the last page SHALL rise over the whole screen as a sea at night, from its lower edge: the sky, stars, three waves and the mascot, with what the last page says written on the water, readable at 4.5:1 at least. The native bar, the clock, the count and « Précédente » and « Tout voir » SHALL stay where they are, and turn to the colours of the night as it passes under them. « Précédente », « Tout voir » and « Terminer » SHALL answer all along: « Précédente », pressed at any time, SHALL bring the last card back, the night going down. The night itself MUST NOT take a touch while it moves, nor, with reduced motion, in the half second after the last card was passed: its button may be where « Bien rangé » was. VoiceOver, which touches only what it has reached, does not wait. Reached for the first time since the review was opened, the mascot SHALL be awake, stretch, then fall asleep; any other time it SHALL be asleep. The night SHALL be there at once when the review opens on its last page or comes back from the list, with VoiceOver on, which goes to « Tout est vu », and with reduced motion, still. It moves for a minute at most, only while it is shown. At the accessibility text sizes the last page SHALL stay a page, without the night. Left by « Tout voir », the bar and the clock SHALL be those of the theme again (RG-71, RG-148, ADR-0051, ADR-0056).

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
- **WHEN** « Tout voir » is pressed; another time, « Terminer »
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
- **WHEN** « Tout voir » is pressed, then « En cartes »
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

## MODIFIED Requirements

### Requirement: The last page says what is left and completes the review
After the last card, a page SHALL say « Tout est vu », how many proposals are left untreated (« 2 propositions non traitées reviendront à la prochaine revue. »), nothing when there is none, and « Tout est juste par défaut : corrige seulement ce qui est faux. », with « Terminer la revue », « Précédente » and « Tout voir ». At the standard text sizes « Terminer la revue », once in place, MUST NOT be where « Bien rangé » was, but on a last page longer than the screen, which scrolls. Reached by a card, for the first time since the review was opened, its texts SHALL enter in a cascade, with a single vibration of success; passing a card SHALL give no other vibration than the one of the threshold under the finger. Reaching it MUST NOT complete the review by itself (RG-71, RG-73, RG-148).

#### Scenario: Reaching the last page completes nothing
- **GIVEN** a review of two items
- **WHEN** both cards are passed
- **THEN** « Tout est vu » and « Terminer la revue » are visible, and the server received no completion

#### Scenario: The last page enters once a review, with one vibration
- **GIVEN** a review of two items
- **WHEN** both cards are passed by their button, then « Précédente », « Bien rangé », « Tout voir » and « En cartes » pressed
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

### Requirement: Few cards are drawn whatever the number of items
The cards SHALL draw the one shown, the next one and the one leaving, and nothing more, whatever the number of items; the one after the next, when there is one, SHALL show by its edge alone, an empty sheet behind the next card, which moves up with the pile as the finger takes the card in front to the right, and back with it. Without a card after the next, with reduced motion and at the accessibility text sizes, there SHALL be no such edge; the list SHALL be drawn only when it is shown (RG-148).

#### Scenario: A thousand items draw three cards at most
- **GIVEN** a review answering a thousand items
- **WHEN** it is opened, then three cards are passed without waiting
- **THEN** no more than three cards were ever drawn at once, and the list never

#### Scenario: The rest of the pile shows by its edge
- **GIVEN** a review of three items on its first card
- **WHEN** the card is taken to the right up to a third of the width, brought back and let go, then passed
- **THEN** two edges showed under the first card, the pile moved up by one place with the finger, then back, and only one edge shows under the second card

#### Scenario: The edge of the pile is silent and leaves its room to large texts
- **GIVEN** a review of three items
- **WHEN** it is shown with VoiceOver, then with reduced motion, then at an accessibility text size
- **THEN** the edge holds nothing to read nor to touch, then is not there, both times

### Requirement: A card passed goes to its category, shown once it received one
Under the cards, a row SHALL show the root categories that received a card, in the order of the library, each with how many of its items were passed, those that received one last when there is no room for all; none at zero SHALL be shown but the one a card is about to go to. A card passed SHALL go to the one its item is filed in, which arrives with it when it was not there, and out by the right when its item has none. The room of the row SHALL be the same whatever it shows: no card moves when a category arrives or leaves. While the finger holds a card past the third to the right, and until it is gone, its category SHALL be in the row, stand out, a little larger, and the others fade. As a card lands, the ink of its category SHALL spread in its tile, once, and its number roll. Every number SHALL stay legible in both themes, over that ink too. As the last card flies, the row SHALL take the place of the buttons; once it has landed, the row SHALL leave as the night rises, and come back with « Précédente ». A write that waits MUST NOT move the card nor the row. The row is a picture of what is written on the cards: it SHALL be hidden from VoiceOver, MUST NOT be touched, and SHALL be absent at the accessibility text sizes and when the card would keep less than 320 points of height (RG-50, RG-132, RG-148).

#### Scenario: Only the categories that received a card are shown
- **GIVEN** a review of a note in À trier, Helm in Kubernetes under Tech, and Tarte tatin in Cuisine
- **WHEN** the cards of the note, then of Helm, are passed
- **THEN** the row showed nothing at first, nothing after the note, then Tech with 1, and never Cuisine

#### Scenario: A category arrives without moving a card
- **GIVEN** the review on its first card, the row empty
- **WHEN** the first card is passed, then brought back
- **THEN** the height of the cards and the place of the buttons are the same all along

#### Scenario: The last ones that received a card are kept when there is no room
- **GIVEN** a review whose items are in seven root categories, on a screen with room for six
- **WHEN** the seven cards are passed
- **THEN** the row shows the last six, in the order of the library

#### Scenario: The category a card would go to appears and stands out
- **GIVEN** the row showing Cuisine with 1, and the card of Helm, in Tech
- **WHEN** it is taken past a third of the width to the right, then let go on its way back
- **THEN** Tech was there with 0 and stood out, Cuisine had faded, then Cuisine alone is shown

#### Scenario: A write that waits moves nothing
- **GIVEN** the card of a proposed category, with the row
- **WHEN** « Accepter » is pressed and the server has not answered yet
- **THEN** « Envoi au serveur… » is shown in place of the count, the card and the row staying where they were

#### Scenario: Précédente takes the card back from its category
- **GIVEN** the row showing Tech with 1
- **WHEN** « Précédente » brings Helm back
- **THEN** the card comes from where Tech was, and Tech is no longer in the row

#### Scenario: A corrected item goes to its new category
- **GIVEN** the card of Helm, in Tech, and a row without Cuisine
- **WHEN** it is given Cuisine from « Corriger »
- **THEN** its card goes to Cuisine, which the row shows with 1, and Tech is not there

#### Scenario: The row leaves its room to the card
- **WHEN** the cards are shown at an accessibility text size, then on a screen too low for 320 points of card
- **THEN** the row is absent from both, and a card is passed as before

#### Scenario: What was alive in the review still is
- **GIVEN** a review of two items, with the real engine of the movements
- **WHEN** the first card is taken past the third by the finger and let go, the second filed from its sheet, and the last page reached
- **THEN** the iPhone vibrated at the threshold, then on the last page, the card held leaned in the light of the finger, the next card rose with it, each card flew to its category, which grew or arrived as it landed, with its ink, the place of the card rolled, and the mascot is on the night of the last page, awake

#### Scenario: With reduced motion a category is there at once
- **GIVEN** iOS set to reduce motion
- **WHEN** a card is passed
- **THEN** its category is in the row at once, without growing, and the others are at their new place at once

#### Scenario: The tile a card would go to grows
- **GIVEN** the row showing Cuisine with 1, and the card of Helm, in Tech
- **WHEN** it is taken past a third of the width to the right, then brought back
- **THEN** the tile of Tech was a little larger and that of Cuisine at its size, then both are at their size

#### Scenario: The ink of a category spreads as a card lands
- **GIVEN** the row showing Tech with 1
- **WHEN** another card of Tech is passed, then « Précédente » pressed
- **THEN** the ink of Tech spread once in its tile, as the card landed, not before, and not as the card came back

#### Scenario: A number is legible over the ink that spreads
- **WHEN** the ink of each colour of the palette, at its strongest, is laid over the ground of a tile, in both themes
- **THEN** the number keeps a contrast of 4.5:1 at least

#### Scenario: The row leaves with the night
- **GIVEN** the last card of a review, in Tech
- **WHEN** it is passed, then « Précédente » pressed
- **THEN** the row was where the buttons were as the card landed in Tech, then went under the edge of the screen, and is at its place again with the card
