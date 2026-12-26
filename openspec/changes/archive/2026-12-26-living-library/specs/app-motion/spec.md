# Delta: app-motion

## MODIFIED Requirements

### Requirement: A movement never holds an action nor an information
An action SHALL run as soon as the finger lets go, whatever moves, and what enters SHALL be on the screen, readable by VoiceOver, before it has finished entering. No information SHALL be carried by a movement alone: a number that rolls is told whole to VoiceOver from its first image, and is there for the eye in less than two seconds, or at once with reduced motion (ADR-0051).

#### Scenario: An action does not wait for the movement
- **WHEN** a button is pressed and let go
- **THEN** its action has run before the button is back to its size

#### Scenario: What enters is there before it has finished entering
- **WHEN** lines start to enter
- **THEN** the text of every line is already on the screen

### Requirement: What follows the scroll moves with it
A drawing that follows the scroll of a screen SHALL move by a fixed share of the distance scrolled, and be at its place when the screen is at its top; or, where the page has a line drawn for it, keep to that line at one height of the screen, as the mascot of « Plonger » does; or be drawn as the page goes, as the ink thread of Aujourd'hui and the stroke under the title of a block are. It SHALL stop with the finger, and go back the same way. What follows the speed of a scroll instead, as the blocks of the shelves do, SHALL be back at its place within half a second once the scroll stops (ADR-0051).

#### Scenario: A drawing follows the scroll by its share
- **GIVEN** a drawing that follows a screen by a quarter
- **WHEN** the screen is scrolled by 200 points, then back to its top
- **THEN** the drawing moves by 50 points, then is back at its place

#### Scenario: Under a native bar, a drawing is at rest at the top of the screen
- **GIVEN** a drawing that follows by a quarter a screen whose top is 100 points above zero, under a native bar
- **WHEN** the screen is at its top, then scrolled by 200 points
- **THEN** the drawing is at its place, then moved by 50 points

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

### Requirement: What opens something answers with a drop of ink
When a finger holds a control that gives way and has a surface, or is a row, a drop of ink SHALL spread from where it is touched to the furthest corner, darkest under the finger and lighter as it spreads, whole in 120 ms, then only fade, all in less than half a second. It SHALL stay within the control and its corners, be of the ink of the theme, or of the colour written on a filled surface, and wait for nothing nor hold anything. It SHALL be there from the touch only: nothing of it is mounted before, nor after. A control that answers by fading (a text alone, an icon alone, a row without a pressed colour) and one of a bar on glass MUST NOT have one (ADR-0051, ADR-0057).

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

## ADDED Requirements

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
