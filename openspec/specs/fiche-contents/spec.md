# fiche-contents Specification

## Purpose
The table of contents of a fiche (« Sommaire »): when it is offered, what it lists, how it goes to a section and comes back, and what it does to the reading position.

## Requirements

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
- **THEN** the item is in progress, its end not reached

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

### Requirement: The table of contents lists what the fiche really shows
The button SHALL open a sheet « Sommaire » that lists, each whole at any length and at any text size: « Début de la fiche »; the title of each section the template shows, in the order of the screen, an empty list having none, nor a section whose passages the user has all removed; then, apart, what is present below the template, in the order of the screen: « Cherché à ta demande » and « Comparé à ta demande » while a request of the kind is shown, « Trouvé sur le web » while a supplement is shown, « Dans tes autres fiches » while a link is, « Mes annotations », then « Note de capture » or « Texte de la note ». The last title that has reached the top of the visible area, « Début de la fiche » before the first one, SHALL be marked by the words « Tu es ici ». Nothing SHALL be marked as read. « OK » SHALL close the sheet and leave the fiche where it was. It is read from the copy, also offline (RG-42, RG-97, RG-103, RG-143, RG-144, RG-149, RG-158, RG-164).

#### Scenario: Every section shown has its line, in its order
- **GIVEN** in turn the example fiche of each content type with three sections or more, with two free sections where its template allows them
- **WHEN** its « Sommaire » is opened
- **THEN** the lines between « Début de la fiche » and the parts below are exactly the titles of sections of the fiche, in the same order

#### Scenario: An empty list has no line
- **GIVEN** the `tech_article` example with no pitfall and no link, and three other sections
- **WHEN** its « Sommaire » is opened
- **THEN** neither « Pièges » nor « Liens » is listed

#### Scenario: A long title is whole
- **GIVEN** a section whose title has 180 characters, at the largest text size
- **WHEN** the « Sommaire » is opened
- **THEN** the whole title is on its line, with no limit of lines

#### Scenario: Two sections of the same title are two lines
- **GIVEN** a fiche with two sections titled « Installation »
- **WHEN** the second line « Installation » is pressed
- **THEN** the fiche is scrolled to the second of them

#### Scenario: The parts below the fiche are listed when present
- **GIVEN** a note with annotations, and a link without annotation nor capture note, each with a fiche of three sections
- **WHEN** the « Sommaire » of each is opened
- **THEN** the first lists « Mes annotations » then « Texte de la note » last, and the second ends with its last section

#### Scenario: The section being read is said in words
- **GIVEN** a fiche of six sections scrolled until « Pièges », the fourth, is the last title that has reached the top of the visible area
- **WHEN** its « Sommaire » is opened
- **THEN** « Tu es ici » is on the line « Pièges » alone, and VoiceOver reads « Pièges, section 4 sur 6, tu es ici »

#### Scenario: OK leaves the fiche where it was
- **GIVEN** a fiche read to 42 %, its « Sommaire » open
- **WHEN** « OK » is pressed
- **THEN** the fiche is where it was, and no position was sent because of the sheet

#### Scenario: The table of contents is read offline
- **GIVEN** the sync state offline
- **WHEN** the « Sommaire » is opened and a line pressed
- **THEN** the fiche goes to that section

#### Scenario: A table of contents opened for an item that is gone says so
- **WHEN** the sheet is opened with an id the copy does not hold
- **THEN** « Cet élément n'est plus dans ta bibliothèque. » is visible, and « OK » closes it

#### Scenario: The other fiches have their line
- **GIVEN** the fiche of three sections of « Installer Orane », with annotations, linked to « Orane sur un NAS »
- **WHEN** its « Sommaire » is opened, then « Dans tes autres fiches » pressed
- **THEN** « Dans tes autres fiches » was listed after the last section and before « Mes annotations », the fiche is scrolled to this heading, and VoiceOver is asked to go to it

#### Scenario: What was found on the web has its line
- **GIVEN** the fiche of three sections of « Installer Orane », with a web supplement, a link to « Orane sur un NAS » and annotations
- **WHEN** its « Sommaire » is opened, then « Trouvé sur le web » pressed
- **THEN** « Trouvé sur le web » was listed after the last section and before « Dans tes autres fiches », the fiche is scrolled to this heading, and VoiceOver is asked to go to it

#### Scenario: A supplement just removed has no line
- **GIVEN** the same fiche, whose supplement was removed while the sync asked after it has not come
- **WHEN** its « Sommaire » is opened
- **THEN** « Trouvé sur le web » is not listed

#### Scenario: The requests have their lines
- **GIVEN** a fiche of three sections with an answered search, a comparison that waits and a web supplement
- **WHEN** its « Sommaire » is opened, then « Comparé à ta demande » pressed
- **THEN** « Cherché à ta demande », « Comparé à ta demande » and « Trouvé sur le web » were listed in this order after the last section, and the fiche is scrolled to the second

#### Scenario: A section emptied by the user has no line
- **GIVEN** a `tech_article` fiche of four sections, whose pitfalls are all removed
- **WHEN** its « Sommaire » is opened, then one pitfall put back and « Sommaire » opened again
- **THEN** « Pièges » is listed the second time only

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

### Requirement: The place read before a jump can be found again
After a jump, the « Sommaire » SHALL offer first « Revenir à N % », the last position at which the reading counted, 1 % or more; pressing it SHALL scroll there as « Reprendre à N % » does, and the reading SHALL count again from there. Several jumps in a row SHALL keep the same place. The offer SHALL go once used, when the fiche is analysed again, and when the fiche is left. A jump made while « Reprendre à N % » is shown SHALL remove it and offer the same place in the « Sommaire » (RG-62, RG-76, RG-149).

#### Scenario: Revenir goes back to the place read
- **GIVEN** a fiche read by hand to 30 %, then taken to « Pièges », then to « Liens »
- **WHEN** the « Sommaire » is opened and « Revenir à 30 % » pressed
- **THEN** the fiche is scrolled to 30 %, and the next « Sommaire » no longer offers it

#### Scenario: Without a jump nothing is offered
- **GIVEN** a fiche read by hand to 30 %
- **WHEN** its « Sommaire » is opened
- **THEN** no line « Revenir à » is shown

#### Scenario: A jump keeps the place offered at the opening
- **GIVEN** a fiche in progress at 42 % just opened, « Reprendre à 42 % » shown
- **WHEN** a section is chosen in the « Sommaire », then the « Sommaire » opened again
- **THEN** « Reprendre à 42 % » is gone from the fiche, and « Revenir à 42 % » is the first line

#### Scenario: Another analysis forgets the place
- **GIVEN** a fiche read to 30 % and taken to « Pièges »
- **WHEN** a sync brings another analysis of the item, and the « Sommaire » is opened
- **THEN** no line « Revenir à » is shown
