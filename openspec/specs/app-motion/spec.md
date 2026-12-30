# app-motion Specification

## Purpose
Says what moves in the app and what does not: a control that gives way under the finger and answers with a drop of ink, content that enters once, at the opening or when it first comes into view, a title that rises from behind its line, a drawing that follows the scroll, what unfolds and folds with what is below it, a row that makes or gives back its room, a choice that slides or turns to its colour, a message that leaves the way it came, a number that rolls to its new value, one whose digits all turn as it comes with its screen, the one movement that holds a screen back, and how each behaves when iOS is set to reduce motion. No information is carried by a movement alone. Every scenario runs in jest; what only a device can show is listed in the design of the change.

## Requirements

### Requirement: What is pressed gives way under the finger
A button, a card or a row that opens something SHALL be drawn at 97 % of its size while a finger holds it, and come back to its size once let go (ADR-0051). The card in front of a pile, that of the review or of « À lire », held as a sheet, SHALL lean instead (`review-screen`). The press SHALL show 130 ms after the touch, in size and in colour, so that a scroll which takes the touch before then shows nothing, that of a thumb that rests a moment before it moves included; a shorter tap SHALL still be seen, as the finger is lifted. A touch that follows another at once SHALL let the control go first, whatever becomes of it. A disabled control, and one that is ticked or touched many times in a row (a tick, a choice of a sheet, a switch, a segmented choice, a swatch), MUST NOT move.

#### Scenario: A button gives way under the finger
- **WHEN** a finger holds a button, then lets it go
- **THEN** the button is drawn at 97 % of its size, in 140 ms, then at its full size

#### Scenario: A card and a row that open something give way
- **GIVEN** an item shown as the card of « Reprendre la lecture » and as a row of a list of the library
- **WHEN** a finger holds each of them
- **THEN** each is drawn at 97 % of its size

#### Scenario: A scroll that starts on a control does not make it give way
- **WHEN** a finger is put on a control, and a scroll takes the touch 110 ms later
- **THEN** the control never changes size nor colour, and its action does not run

#### Scenario: A quick tap is still seen
- **WHEN** a finger is put on a button and lifted 20 ms later
- **THEN** the button is drawn at 97 % of its size for 130 ms, then at its full size

#### Scenario: The press shows 130 ms after the touch
- **WHEN** a finger is put on a button and stays
- **THEN** the button has its size at 129 ms, and is drawn at 97 % of it at 130

#### Scenario: A scroll right after a quick tap leaves nothing pressed
- **WHEN** a finger is lifted from a control 70 ms after it was put down, put back 60 ms later, and a scroll takes the touch
- **THEN** the control has its size and its colour of rest

#### Scenario: A disabled button does not move
- **WHEN** a finger is put on a disabled button
- **THEN** the button keeps its size

#### Scenario: What is ticked does not move
- **WHEN** a finger holds a row to tick of the shopping list, a choice of a sheet, and an option of a group
- **THEN** each keeps its size

#### Scenario: A card of the review keeps its size under the finger
- **WHEN** a finger holds the card of an item in the review
- **THEN** the card is not drawn at 97 % of its size nor turned grey: it leans, and a drop of ink spreads in it

#### Scenario: The card in front of « À lire » keeps its size under the finger
- **WHEN** a finger holds the card in front of « À lire »
- **THEN** the card is not drawn at 97 % of its size nor turned grey: it leans, and a drop of ink spreads in it

### Requirement: Nothing moves with reduced motion
When iOS is set to reduce motion, a control SHALL keep its size under the finger, its pressed colour alone answering, without a drop of ink; what enters SHALL only fade in; what comes in a row that is already there, as a category under the cards of the review, SHALL be there at once; a title SHALL be at its place, and a stroke of ink whole, at once; a number SHALL be there without rolling; and what follows the scroll SHALL stay still. The setting SHALL be followed while the app runs (ADR-0051).

#### Scenario: A pressed control keeps its size with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** a finger holds a button
- **THEN** the button keeps its size and takes its pressed colour

#### Scenario: The setting is followed while the app runs
- **GIVEN** a button that gives way
- **WHEN** iOS is set to reduce motion, then set back
- **THEN** the button no longer changes size, then does again

#### Scenario: Content fades in without moving with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** lines enter together
- **THEN** each fades in at once, at its place, without waiting for its turn

#### Scenario: A drawing that follows the scroll stays still with reduced motion
- **GIVEN** iOS set to reduce motion and a drawing that follows the scroll of a screen
- **WHEN** the screen is scrolled
- **THEN** the drawing does not move

#### Scenario: With reduced motion no ink spreads, rises nor is drawn
- **GIVEN** iOS set to reduce motion
- **WHEN** Aujourd'hui is opened and scrolled to its end, and a card is held
- **THEN** no drop is there, every title is at its place from the first drawing, and every stroke is whole

### Requirement: Content enters once
What enters together SHALL rise by 8 points and fade in, in 240 ms, one element after another, 40 ms apart, the first time it is drawn, and never again: a line that a list draws anew SHALL be shown at once, and one that comes later MUST NOT enter so: it makes its own room (« A row that comes or leaves makes or gives back its room »). What comes in a row of tiles that is already there, as a category under the cards of the review, SHALL grow into its place instead, in 240 ms. A text opened for the first time SHALL come from further and more slowly: 24 points, in 400 ms, 60 ms apart. What enters MUST be visible by default: a movement that does not start hides nothing (ADR-0051).

#### Scenario: The first lines enter one after the other
- **WHEN** three lines enter together
- **THEN** each starts 8 points below its place and unseen, the first is ahead of the second and the second ahead of the third, and all end at their place

#### Scenario: The last lines never wait more than 200 ms
- **WHEN** thirty lines enter together
- **THEN** the last one is at its place 440 ms later

#### Scenario: A line that comes back does not enter again
- **GIVEN** lines that have entered
- **WHEN** the list removes one, as when it is scrolled away, then draws it again
- **THEN** it is shown at once

#### Scenario: A line that comes later is shown at once
- **GIVEN** lines that have entered
- **WHEN** a new line comes
- **THEN** it is shown at once: it neither rises nor waits for its turn, and in a list that folds its rows only the room it takes unfolds

#### Scenario: A text opened for the first time comes from further, and more slowly
- **WHEN** three parts of a text opened for the first time enter together
- **THEN** each starts 24 points below its place, takes 400 ms, and comes 60 ms after the one before

### Requirement: What follows the scroll moves with it
A drawing that follows the scroll of a screen SHALL move by a fixed share of the distance scrolled, and be at its place when the screen is at its top; or, where the page has a line drawn for it, keep to that line at one height of the screen, as the mascot of « Plonger » does; or be drawn as the page goes, as the ink thread of Aujourd'hui and the stroke under the title of a block are. It SHALL stop with the finger, and go back the same way. What follows the speed of a scroll instead, as the blocks of the shelves and those of Aujourd'hui do, SHALL be back at its place within half a second once the scroll stops. What only floats behind a page and marks no place of it, as the dust of « Plonger », MAY be carried by the way the scroll makes instead of standing at a share of it: each step held to that of a fast finger, back the same way under a finger, and never shaken by a list sent elsewhere (ADR-0051).

#### Scenario: A drawing follows the scroll by its share
- **GIVEN** a drawing that follows a screen by a quarter
- **WHEN** the screen is scrolled by 200 points, then back to its top
- **THEN** the drawing moves by 50 points, then is back at its place

#### Scenario: Under a native bar, a drawing is at rest at the top of the screen
- **GIVEN** a drawing that follows by a quarter a screen whose top is 100 points above zero, under a native bar
- **WHEN** the screen is at its top, then scrolled by 200 points
- **THEN** the drawing is at its place, then moved by 50 points

#### Scenario: What floats is not shaken by a list sent elsewhere
- **GIVEN** what floats behind a list, carried by its scroll
- **WHEN** a finger scrolls by 40 points and back, then the app sends the list 5 000 points away in one image
- **THEN** it moves with the finger and is back where it was, then moves by what a fast finger does in one image, no more

### Requirement: A movement never holds an action nor an information
An action SHALL run as soon as the finger lets go, whatever moves, and what enters SHALL be on the screen, readable by VoiceOver, before it has finished entering. One movement alone SHALL hold a screen back: the sea that rises from « Faire la revue » shows the review once it covers the window, less than half a second after the touch, and what the review reads SHALL NOT wait for it (`rising-sea`). No information SHALL be carried by a movement alone: a number that rolls is told whole to VoiceOver from its first image, and is there for the eye in less than two seconds, or at once with reduced motion (ADR-0051).

#### Scenario: An action does not wait for the movement
- **WHEN** a button is pressed and let go
- **THEN** its action has run before the button is back to its size

#### Scenario: What enters is there before it has finished entering
- **WHEN** lines start to enter
- **THEN** the text of every line is already on the screen

#### Scenario: The sea holds the review for less than half a second
- **WHEN** « Faire la revue » is pressed on a window of 375 by 667 points, then of 440 by 956
- **THEN** the server has received the read of the review at once, and the review is opened less than 500 ms after the touch, each time

### Requirement: What is further down enters once, when it first comes into view
In a screen that asks for it, a part laid out below the visible area at the opening SHALL rise by 24 points and fade in the first time a scroll by the user brings it into view, and never again. It SHALL be simply there, without any movement, when it was visible at the opening, even behind the bars at the bottom, when it is taller than the visible area, when iOS is set to reduce motion, when VoiceOver runs, and when the scroll goes over 1 500 points a second. Any scroll made by the app SHALL first put every part at its place. A part whose place is not known MUST be visible. A part that the user passed MUST be visible at the latest when the finger lets the screen go, then when the screen stops, even if the engine of the movements was told nothing of the scroll (ADR-0051).

#### Scenario: A part enters when the scroll reaches it
- **GIVEN** a screen whose third part is below the visible area
- **WHEN** the user scrolls until its top is visible
- **THEN** it rises by 24 points and fades in, in 400 ms, and scrolling away and back shows it at once

#### Scenario: What was visible at the opening does not move
- **WHEN** a screen opens with two parts in its visible area
- **THEN** both are drawn at their place, fully visible, and stay so

#### Scenario: A part taller than the screen is simply there
- **GIVEN** a part of 2 000 points in a visible area of 800
- **WHEN** the scroll reaches it
- **THEN** it is drawn at its place, fully visible, from the first frame

#### Scenario: A scroll made by the app plays nothing
- **GIVEN** a screen with five parts below the visible area
- **WHEN** the app scrolls to the last one
- **THEN** the five are fully visible before the scroll starts, and none moves

#### Scenario: With reduced motion or VoiceOver nothing waits to be seen
- **GIVEN** iOS set to reduce motion, then VoiceOver running
- **WHEN** a screen opens with parts below the visible area
- **THEN** every part is fully visible at once, and none moves when scrolled into view

#### Scenario: A part not laid out is visible
- **GIVEN** a part whose layout was never told
- **WHEN** the screen is drawn
- **THEN** it is fully visible

#### Scenario: A scroll that only JavaScript is told of leaves nothing hidden behind it
- **GIVEN** a screen with parts below the visible area, whose scroll the engine of the movements is never told of
- **WHEN** the user scrolls by 700 points, then lets go
- **THEN** every part whose top is above the lower edge of the visible area is at its place, fully visible

### Requirement: What opens something answers with a drop of ink
When a finger holds a control that gives way and has a surface, or is a row, or the card in front of a pile, which leans, a drop of ink SHALL spread from where it is touched to the furthest corner, darkest under the finger and lighter as it spreads, whole in 120 ms, then only fade, all in less than half a second. It SHALL stay within the control and its corners, be of the ink of the theme, or of the colour written on a filled surface, and wait for nothing nor hold anything. It SHALL be there from the touch only: nothing of it is mounted before, nor after. A control that answers by fading (a text alone, an icon alone, a row without a pressed colour) and one of a bar on glass MUST NOT have one (ADR-0051, ADR-0057).

#### Scenario: A drop spreads from the finger
- **WHEN** a finger is held near a corner of a card, then of a button
- **THEN** a drop starts where the finger is and grows to the furthest corner, lighter there than where it started, while the control gives way at 97 % as before

#### Scenario: Without a place, the drop starts from the middle
- **WHEN** a control is pressed by something that tells no place
- **THEN** the drop starts from its middle

#### Scenario: A drop stays in what is touched
- **WHEN** a finger holds a card, then the first and the last row of a band
- **THEN** the drop is cut at the edges and by the round corners of each, and moves nothing in it

#### Scenario: A scroll that starts on a control leaves no drop
- **WHEN** a finger is put on a card, and a scroll takes the touch 110 ms later
- **THEN** no drop was there

#### Scenario: Nothing of a drop is left at rest
- **GIVEN** a list and Aujourd'hui, which no finger touches
- **WHEN** a control is tapped and half a second goes by
- **THEN** there was no drop before the tap, one during it, and none after

#### Scenario: A second touch takes the place of the first drop
- **WHEN** a control is tapped twice in 200 ms
- **THEN** it has one drop, the one of the second tap, and its action has run twice

#### Scenario: What has no surface has no drop
- **WHEN** a finger holds a text that acts, an icon that acts, a followed event, a button of a glass bar, and a tick
- **THEN** none has a drop, and each answers as before

#### Scenario: A drop leaves what is under it readable
- **WHEN** a drop that has spread is laid over the texts of a card, of a row, of each tile and of the main button, all pressed, in both themes
- **THEN** a title keeps 4.5:1 on a surface of the theme and on the button, and every other text more than 3:1

#### Scenario: VoiceOver does not meet the drop
- **WHEN** a control is held
- **THEN** VoiceOver reads the same elements as before, and the drop takes no touch

#### Scenario: A drop is dark for a moment only
- **WHEN** a control is tapped
- **THEN** its drop has its whole circle after 120 ms, and has lost three quarters of its strength 100 ms later

### Requirement: The title of a block rises from behind its line
Where a part enters as the scroll reaches it, its title SHALL rise from behind the lower edge of its own line, by its height, with its part and a little after it, once. The title of the edition SHALL do so when the edition is first shown. A title that was simply there at the opening SHALL stay so. It MUST stay one text: read as one by VoiceOver, before it has risen, whole at every text size, its accents included, and at its place if the movement does not start (ADR-0051).

#### Scenario: The title of a part rises as the part enters
- **GIVEN** « À lire » below the visible area
- **WHEN** the user scrolls to it, away, then back
- **THEN** its title rose once from behind its line, still on its way when its block is nearly at its place, and is at its place at the end of the entrance

#### Scenario: The title of the edition rises when it is first shown
- **WHEN** the app opens on an edition to read
- **THEN** « L'édition du matin » rises once from behind its line, and neither a scroll nor a minute makes it rise again

#### Scenario: A title is one text, there before it has risen
- **WHEN** a title starts to rise
- **THEN** its whole text is one header for VoiceOver, on the screen already

#### Scenario: A title whose movement does not start is at its place
- **WHEN** a screen is drawn and no movement is played
- **THEN** every title is whole and at its place

#### Scenario: A title that rises keeps its accents and its place
- **GIVEN** the title « À lire », at the standard text size then at the largest
- **WHEN** it has risen
- **THEN** the frame that hid it is as high as the text with the room of its accents, and the title is where one that does not rise would be

### Requirement: A number rolls to its new value
Where the app asks for it, a number that changes under the eye SHALL roll: only its digits that change move, each behind the edges of its line, from below when the number grows and from above otherwise, the units first. The new number SHALL be on the screen, whole and readable by VoiceOver as one text, from the moment it changes, and nothing around it SHALL move while it rolls. A number that rolls when it changes MUST NOT roll when it is first drawn: there is nothing yet to roll from. With reduced motion it SHALL change at once (ADR-0051).

#### Scenario: Only the digits that change roll
- **GIVEN** 12 on the screen
- **WHEN** it becomes 13, then 9
- **THEN** the 2 left upwards for the 3, the 1 staying still, then the 3 left downwards for the 9, the 1 gone at once with nothing in its place

#### Scenario: A number is there before it has rolled
- **WHEN** a number starts to roll
- **THEN** its new value is one text on the screen, read once, and its old digits are hidden from VoiceOver

#### Scenario: A number that changes while it rolls ends at the last value
- **WHEN** a number goes from 3 to 4, then to 5 before the end of the first roll
- **THEN** 5 is on the screen at once, and nothing is left of the 3 nor of the 4 at the end

#### Scenario: With reduced motion a number changes at once
- **GIVEN** iOS set to reduce motion
- **WHEN** a number changes
- **THEN** no digit moves

### Requirement: A number that lives rolls
Where a screen asks for it, a number SHALL roll to its value, each digit in its own column, in 800 ms, the one to its right 80 ms later: from 0 when it is first drawn with its screen, from its last value when it changes. It SHALL have at rest the shape its text has anywhere else, at every text size. VoiceOver MUST read the sentence it is in as one text, with its true value, whatever moves (ADR-0051).

#### Scenario: Each digit rolls in its column
- **GIVEN** « 12 éléments », first drawn with its screen
- **WHEN** 800 ms go by, then 80 more
- **THEN** its tens went from 0 to 1, then its units from 0 to 2, and nothing around moved

#### Scenario: Only the digits that change roll
- **WHEN** a number goes from 129 to 131
- **THEN** its hundreds stay, its tens and its units roll from 2 to 3 and from 9 to 1

#### Scenario: A number gains and loses a digit
- **WHEN** a number goes from 9 to 10, then back to 9
- **THEN** it has two columns, the tens rolling from 0, then one

#### Scenario: A number that changes on its way goes on from there
- **GIVEN** a number halfway from 0 to 8
- **WHEN** it becomes 2
- **THEN** it goes to 2 from where it is, without a jump

#### Scenario: VoiceOver reads one text
- **WHEN** « Tech · 12 éléments » is drawn and rolls
- **THEN** VoiceOver meets one element, « Tech · 12 éléments », from the first image

#### Scenario: A number does not roll with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** a number is drawn, then changes
- **THEN** each value is there at once

### Requirement: What unfolds pushes what is below, and folds with it
What unfolds in a page that is there SHALL grow from under what opens it to its whole height, in 340 ms, what is below going down with it; folded again, it SHALL close in 260 ms, what is below coming back. A touch on the way SHALL take it back from where it is, without a jump. What unfolds SHALL be readable by VoiceOver from its first image, and what folds MUST NOT be read nor touched from the moment it is folded. An arrow that says it is unfolded SHALL turn with it. What is open when its screen is drawn SHALL be simply there, and what is unfolded for the app to bring it into sight SHALL be there at once, so that its place is known. With reduced motion, both SHALL be done at once (ADR-0051).

#### Scenario: What unfolds grows to its height
- **GIVEN** a category of the shelves with three under it, folded
- **WHEN** it is touched
- **THEN** those under it are on the screen at once for VoiceOver, their block goes from no height to its own in 340 ms, and what is below is pushed as it grows

#### Scenario: What folds leaves with what it held
- **WHEN** the category is touched again
- **THEN** VoiceOver no longer reads those under it, their block closes in 260 ms with its rows still drawn, and nothing of it is left

#### Scenario: A touch halfway takes it back from where it is
- **GIVEN** a block that has done half of its way
- **WHEN** what opens it is touched
- **THEN** it closes from the height it had

#### Scenario: What is open at the opening is simply there
- **WHEN** a screen is drawn with a part already unfolded
- **THEN** that part has its height from the first image

#### Scenario: What is unfolded with reduced motion is there at once
- **GIVEN** iOS set to reduce motion
- **WHEN** a category is unfolded, then folded
- **THEN** its block has its height at once, then is gone at once

### Requirement: A row that comes or leaves makes or gives back its room
In a list that is there, a row that leaves (ticked, removed, filed elsewhere, sent) SHALL fold in its place, and a row that comes SHALL unfold in its own, the others following. A row that leaves MUST NOT be read by VoiceOver nor touched from the moment it has left, and nothing that is counted or said SHALL wait for it. Another list altogether, as another filter, another search or what a first read brings, SHALL take the place of the first at once, and so SHALL a change that moves more than eight rows, as a sync that brings a lot; in « Organiser », where one touch unfolds a whole branch, more than thirty (ADR-0051).

#### Scenario: A row that leaves folds in its place
- **GIVEN** three rows
- **WHEN** the second leaves
- **THEN** it closes between the first and the third, unread by VoiceOver, and is gone

#### Scenario: A row that comes unfolds in its place
- **WHEN** a row comes between two others
- **THEN** it opens between them, and they are drawn as before

#### Scenario: A row that comes back while it leaves stays
- **WHEN** a row leaves, then comes back 80 ms later, as with « Annuler »
- **THEN** it opens again from where it is

#### Scenario: Another list is there at once
- **WHEN** a list gives its place to another that shares no row with it
- **THEN** the second is whole at the first image

#### Scenario: A sync that brings a lot does not move
- **GIVEN** a list of three rows
- **WHEN** nine others come to it together
- **THEN** all are there at once

### Requirement: What is chosen is seen to change
A state that changes under the finger SHALL go from one look to the other: the plate of a segmented choice SHALL slide to the option chosen, a tick SHALL be drawn, a colour that says « chosen » SHALL turn in its place. The new state SHALL be told to VoiceOver, and its action done, at once. What is already chosen when its screen is drawn SHALL be simply so. With reduced motion, the new look SHALL be there at once (ADR-0051).

#### Scenario: The plate of a segmented choice slides
- **GIVEN** a choice of three, the first chosen
- **WHEN** the third is touched
- **THEN** it is told as chosen at once, and the plate slides from the first to the third

#### Scenario: A tick is drawn
- **WHEN** a row to tick is touched
- **THEN** its circle fills and its check is drawn, while the row keeps its size

#### Scenario: What was already ticked does not play
- **WHEN** a screen opens on ticked rows and a chosen option
- **THEN** each has its final look from the first image

#### Scenario: A choice changes at once with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** another option is chosen, then a row ticked
- **THEN** each has its new look at once

### Requirement: A message leaves the way it came
The message that says what an action did SHALL come up to its place, and go back down once its time is over or its button is pressed, without fading. Its button MUST NOT act once it leaves. Another message that takes its place SHALL come at once. With reduced motion it SHALL be there, then gone, at once (ADR-0051).

#### Scenario: A message goes down once its time is over
- **WHEN** the message of an action has been there for its time
- **THEN** it goes down out of sight, VoiceOver no longer meets it, then nothing of it is left

#### Scenario: Another message takes its place
- **GIVEN** a message that is leaving
- **WHEN** another action says what it did
- **THEN** the new message is there, for its whole time

### Requirement: One sign says that something is waited for
Wherever the app waits for an answer, it SHALL show one sign, a stroke of ink that runs along a swell, in the colour of the text it is with: small in a line or a button, larger on a whole screen. It MUST NOT move what is beside it when it comes or goes. It SHALL be read by VoiceOver as a progress where nothing beside it says the wait, and be silent elsewhere. With reduced motion, the swell SHALL be whole and only fade and come back. The pull that syncs a list keeps the wheel of iOS (ADR-0051).

#### Scenario: The sign runs while something is waited for
- **GIVEN** a button whose action is being done
- **WHEN** it is shown
- **THEN** a stroke of ink runs along the swell, in the colour of its text, and the button keeps its size and its name

#### Scenario: The sign of a wait keeps still with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** the sign is shown
- **THEN** its swell is whole, nothing of it goes sideways, and it fades and comes back

#### Scenario: The sign is read only where nothing else says it
- **WHEN** the sign is shown with a label, then without
- **THEN** VoiceOver reads the first as a progress, and does not meet the second
