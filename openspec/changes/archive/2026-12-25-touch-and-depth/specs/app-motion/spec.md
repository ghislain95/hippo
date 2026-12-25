# Delta for app-motion

## ADDED Requirements

### Requirement: What opens something answers with a drop of ink
When a finger holds a control that gives way and has a surface, or is a row, a drop of ink SHALL spread from where it is touched to the furthest corner, darkest under the finger and lighter as it spreads, then fade, all in less than half a second. It SHALL stay within the control and its corners, be of the ink of the theme, or of the colour written on a filled surface, and wait for nothing nor hold anything. It SHALL be there from the touch only: nothing of it is mounted before, nor after. A control that answers by fading (a text alone, an icon alone, a row without a pressed colour) and one of a bar on glass MUST NOT have one (ADR-0051, ADR-0057).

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

## MODIFIED Requirements

### Requirement: What is pressed gives way under the finger
A button, a card or a row that opens something SHALL be drawn at 97 % of its size while a finger holds it, and come back to its size once let go (ADR-0051). The press SHALL show 130 ms after the touch, in size and in colour, so that a scroll which takes the touch before then shows nothing, that of a thumb that rests a moment before it moves included; a shorter tap SHALL still be seen, as the finger is lifted. A touch that follows another at once SHALL let the control go first, whatever becomes of it. A disabled control, and one that is ticked or touched many times in a row (a tick, a choice of a sheet, a switch, a segmented choice, a swatch), MUST NOT move.

#### Scenario: A button gives way under the finger
- **WHEN** a finger holds a button, then lets it go
- **THEN** the button is drawn at 97 % of its size, in 140 ms, then at its full size

#### Scenario: A card and a row that open something give way
- **GIVEN** an item shown as a card of « À lire » and as a row of a list of the library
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

### Requirement: Nothing moves with reduced motion
When iOS is set to reduce motion, a control SHALL keep its size under the finger, its pressed colour alone answering, without a drop of ink; what enters SHALL only fade in; a title SHALL be at its place, and a stroke of ink whole, at once; and what follows the scroll SHALL stay still. The setting SHALL be followed while the app runs (ADR-0051).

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

### Requirement: What follows the scroll moves with it
A drawing that follows the scroll of a screen SHALL move by a fixed share of the distance scrolled, and be at its place when the screen is at its top; or, where the page has a line drawn for it, keep to that line at one height of the screen, as the mascot of « Plonger » does; or be drawn as the page goes, as the ink thread of Aujourd'hui and the stroke under the title of a block are. It SHALL stop with the finger, and go back the same way (ADR-0051).

#### Scenario: A drawing follows the scroll by its share
- **GIVEN** a drawing that follows a screen by a quarter
- **WHEN** the screen is scrolled by 200 points, then back to its top
- **THEN** the drawing moves by 50 points, then is back at its place

#### Scenario: Under a native bar, a drawing is at rest at the top of the screen
- **GIVEN** a drawing that follows by a quarter a screen whose top is 100 points above zero, under a native bar
- **WHEN** the screen is at its top, then scrolled by 200 points
- **THEN** the drawing is at its place, then moved by 50 points
