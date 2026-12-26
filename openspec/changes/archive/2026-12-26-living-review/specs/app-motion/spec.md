## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: What is pressed gives way under the finger
A button, a card or a row that opens something SHALL be drawn at 97 % of its size while a finger holds it, and come back to its size once let go (ADR-0051). A card of the review, held as a sheet, SHALL lean instead (`review-screen`). The press SHALL show 130 ms after the touch, in size and in colour, so that a scroll which takes the touch before then shows nothing, that of a thumb that rests a moment before it moves included; a shorter tap SHALL still be seen, as the finger is lifted. A touch that follows another at once SHALL let the control go first, whatever becomes of it. A disabled control, and one that is ticked or touched many times in a row (a tick, a choice of a sheet, a switch, a segmented choice, a swatch), MUST NOT move.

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

#### Scenario: A card of the review keeps its size under the finger
- **WHEN** a finger holds the card of an item in the review
- **THEN** the card is not drawn at 97 % of its size nor turned grey: it leans, and a drop of ink spreads in it

### Requirement: What opens something answers with a drop of ink
When a finger holds a control that gives way and has a surface, or is a row, or the card of the review, which leans, a drop of ink SHALL spread from where it is touched to the furthest corner, darkest under the finger and lighter as it spreads, then fade, all in less than half a second. It SHALL stay within the control and its corners, be of the ink of the theme, or of the colour written on a filled surface, and wait for nothing nor hold anything. It SHALL be there from the touch only: nothing of it is mounted before, nor after. A control that answers by fading (a text alone, an icon alone, a row without a pressed colour) and one of a bar on glass MUST NOT have one (ADR-0051, ADR-0057).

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
