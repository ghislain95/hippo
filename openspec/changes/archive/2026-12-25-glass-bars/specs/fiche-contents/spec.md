# Spec Delta

## MODIFIED Requirements

### Requirement: A fiche of three sections or more offers its table of contents
A fiche whose template shows three titled sections or more, free sections included, its essential and what is below the template not counted, SHALL show a reading bar at its bottom, whatever the scroll: a ring filled as far as the fiche is read, the title of the last section that has reached the top of the visible area, « Début de la fiche » before the first one, and its place, « Sommaire · 2 sur 5 ». Touching it SHALL open the « Sommaire ». Opened from a card of the review, and at the accessibility text sizes, the bar SHALL be the ring alone, round. VoiceOver SHALL name it « Sommaire, N sections, lu à N % » in every case, and give as its value the section reached and its place, « Pièges, 2 sur 5 ». The end of the content SHALL stay clear of it, and what the bar covers from side to side MUST NOT count as seen; the round one is a corner, and hides nothing of the reading. The name SHALL slide to the next as the section changes, and change at once with reduced motion. While the app scrolls the fiche by itself, for a line of the « Sommaire », « Reprendre » or « Revenir », the name SHALL wait, and change once at the end. VoiceOver SHALL also find « Sommaire », and « Reprendre à N % » while it is offered, among the actions of the title of the item. A fiche with fewer sections, a fiche shown by the fallback and an item without fiche MUST NOT show it (RG-42, RG-149).

#### Scenario: Three sections bring the button
- **GIVEN** a `generic` fiche with two sections, then the same with three, neither with « Points clés »
- **WHEN** each is opened
- **THEN** the first has no button « Sommaire », and the second has one, named « Sommaire, 3 sections, lu à 0 % »

#### Scenario: The reading bar names the section reached
- **GIVEN** a fiche of five sections, just opened
- **WHEN** it is scrolled until the title of the second has reached the top, then back to its start
- **THEN** the bar said « Début de la fiche » and « Sommaire », then the title of the second section and « Sommaire · 2 sur 5 », then « Début de la fiche » again

#### Scenario: A jump over several sections changes the name once
- **GIVEN** a fiche of ten sections, just opened
- **WHEN** the ninth is chosen in the « Sommaire », and the fiche scrolls to it
- **THEN** the bar says « Début de la fiche », then the title of the ninth, and none between

#### Scenario: What the reading bar covers is not read yet
- **GIVEN** a fiche of five sections opened from the library, whose template ends 3 000 points down a content of 4 000, in a visible area of 800 of which the reading bar covers 80
- **WHEN** it is scrolled to 2 200, then to 2 280
- **THEN** its ring shows less than 100 %, then 100 %

#### Scenario: A short fiche whose end is under the reading bar is not read
- **GIVEN** a fiche of three sections to read, whose end is behind its reading bar without any scroll
- **WHEN** it is opened, then left
- **THEN** the item is in progress, not read

#### Scenario: Below the last section the bar says where one is
- **GIVEN** a fiche of five sections with annotations long enough to reach the top
- **WHEN** it is scrolled until « Mes annotations » has reached the top
- **THEN** the bar says « Mes annotations » and « Sommaire »

#### Scenario: The ring alone leaves its room to a large text
- **GIVEN** a fiche of five sections
- **WHEN** it is shown at an accessibility text size
- **THEN** the button is round, without the title of a section, and has the same name for VoiceOver

#### Scenario: What is below the fiche does not bring the button
- **GIVEN** a `tip` fiche with its tip and its steps alone, with annotations and a capture note
- **WHEN** it is opened
- **THEN** no button « Sommaire » is shown

#### Scenario: A fiche shown by the fallback has no table of contents
- **GIVEN** a fiche of a template the app does not know, with ten texts
- **WHEN** it is opened
- **THEN** every text is visible, and no button « Sommaire » is shown

#### Scenario: The button says how far the fiche is read
- **GIVEN** a fiche of five sections
- **WHEN** it is scrolled by the user to 42 %
- **THEN** the button is named « Sommaire, 5 sections, lu à 42 % »

#### Scenario: VoiceOver reaches what is over the fiche from its title
- **GIVEN** a fiche of six sections in progress at 40 %, just opened
- **WHEN** « Reprendre à 40 % », then « Sommaire », are chosen among the actions of its title
- **THEN** the fiche scrolls to 40 % and that action is gone, then the « Sommaire » is open

#### Scenario: The end of the fiche is not under the button
- **GIVEN** a fiche with a table of contents
- **WHEN** it is scrolled to its end
- **THEN** its last line, the cost, is above the button

#### Scenario: The table of contents stands beside the bar of the review
- **GIVEN** a fiche of five sections opened from a card of the review
- **WHEN** it is shown
- **THEN** « Corriger », « Bien rangé » and « Sommaire » are all visible, none over another

### Requirement: Choosing a section takes the fiche there
Pressing a line SHALL close the sheet and scroll the fiche until the title is just under the native bar, or to the end of the content when what follows is shorter than the screen, never further. The scroll SHALL be animated, and at once when iOS is set to reduce motion. VoiceOver SHALL then be on the title chosen. A section not laid out yet SHALL be reached as soon as it is; one that is gone, the fiche having been analysed again, SHALL move nothing (RG-62, RG-149, ADR-0051).

#### Scenario: A line takes the fiche to its section
- **GIVEN** a fiche whose section « Pièges » starts 2 400 points down the content, under a bar of 116 points
- **WHEN** « Pièges » is pressed in the « Sommaire »
- **THEN** the sheet is closed, and the fiche is asked to scroll, animated, so that « Pièges » is right under the native bar, with a little air

#### Scenario: A short last section stops at the end of the content
- **GIVEN** a last section of 100 points at the end of the content
- **WHEN** its line is pressed
- **THEN** the fiche is scrolled to the end of its content, not beyond

#### Scenario: Début de la fiche goes back to the top
- **GIVEN** a fiche scrolled to its middle
- **WHEN** « Début de la fiche » is pressed
- **THEN** the fiche is scrolled to its top, the cover and the header visible

#### Scenario: With reduced motion the fiche is there at once
- **GIVEN** iOS set to reduce motion
- **WHEN** a line is pressed
- **THEN** the scroll asked is not animated

#### Scenario: VoiceOver is on the title chosen
- **WHEN** a line is pressed and the sheet is closed
- **THEN** the focus of VoiceOver is asked on the title of that section

#### Scenario: A section not laid out yet is reached once it is
- **GIVEN** a fiche whose last sections are not laid out
- **WHEN** the line of the last one is pressed, then the section is laid out
- **THEN** the fiche is scrolled to it after its layout, once

#### Scenario: A section gone after another analysis moves nothing
- **GIVEN** a « Sommaire » open while a sync brings another fiche without the section « Pièges »
- **WHEN** the sheet shows the new sections, or « Pièges » is pressed just before
- **THEN** the fiche does not scroll, and shows no error

### Requirement: Going to a section is not reading
A jump of the table of contents SHALL change neither the position kept, nor the progress shown, nor the read status, whatever the section, the last one included. The reading SHALL count again, from where the fiche then is, once the user has scrolled the fiche by hand by a full visible height since the jump, or by half of what the fiche can be scrolled when that is less; a scroll below the template MUST NOT count for it. Until then, leaving the fiche SHALL record the position read before the jump, if it is not already (RG-75, RG-76, RG-149).

#### Scenario: A jump to the last section does not read the fiche
- **GIVEN** a fiche in progress at 30 %, ten screens long
- **WHEN** its last section is chosen in the « Sommaire », the fiche scrolled by 100 points, then left
- **THEN** the ring stayed at 30 %, no position was sent after the jump, and the item is still « En cours »

#### Scenario: Reading from the section chosen counts again
- **GIVEN** the same fiche, taken by the « Sommaire » to a section at 60 %
- **WHEN** the user scrolls down by a full visible height
- **THEN** the ring shows the position reached, above 60 %, and it is recorded as any other

#### Scenario: Reading what is below the fiche does not count
- **GIVEN** a fiche in progress at 30 %, with long annotations below it
- **WHEN** « Mes annotations » is chosen, then read to their end
- **THEN** the ring shows 30 %, and leaving records nothing

#### Scenario: A jump from a place not recorded yet records it when leaving
- **GIVEN** a fiche scrolled by hand from 30 % to 34 %, less than five seconds ago
- **WHEN** a section is chosen, then the fiche is left
- **THEN** the position sent is 34 %

#### Scenario: A short fiche counts again too
- **GIVEN** a fiche that can be scrolled by 600 points only, in a visible area of 675
- **WHEN** its last section is chosen, then the user scrolls back up by 300 points
- **THEN** the reading counts again from there
