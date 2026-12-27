# Spec delta

## MODIFIED Requirements

### Requirement: The cover of a fiche fills the width and follows the scroll
The cover of a fiche SHALL be as wide as the screen, right under the native bar. Pulled down at the top, it SHALL grow from its lower edge to fill the space opened, and come back with the finger; scrolled, its image SHALL leave slower than the text, inside its frame. As it goes under the bar it SHALL darken little by little, and be as it was once back. The place of the text below it MUST NOT depend on any of this. It SHALL stay still with reduced motion, and MUST NOT grow in a fiche that grew from a card (`card-opening`), where pulling down closes the fiche. Without a cover, the pattern of the item SHALL do the same (`item-covers`), its curves leaving slower still than its colour and always covering its frame; the fiche of a captured image has neither: it shows the image itself, which does not follow the scroll (RG-76, RG-147, ADR-0051).

#### Scenario: The cover grows when the fiche is pulled
- **GIVEN** the fiche of a link with a cover drawn 200 points high
- **WHEN** it is pulled 50 points below its rest
- **THEN** the cover is drawn 250 points high from the same lower edge, and the header keeps its place in the content

#### Scenario: The cover leaves slower than the text
- **GIVEN** the same fiche
- **WHEN** it is scrolled by 100 points
- **THEN** the image moved less than the header, and nothing is drawn outside its frame

#### Scenario: The cover stays still with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** the fiche is pulled, then scrolled
- **THEN** the cover keeps its size, moves with the text, and is not darkened

#### Scenario: A fiche opened from a card of the review does not stretch its cover
- **GIVEN** a link with a cover, opened from a card of the review
- **WHEN** it is pulled down
- **THEN** its cover keeps its size

#### Scenario: A fiche opened from « Reprendre la lecture » does not stretch its cover
- **GIVEN** a link in progress with a cover, opened from « Reprendre la lecture »
- **WHEN** it is pulled down
- **THEN** its cover keeps its size, and the bar of the review is not shown

#### Scenario: The cover still stretches in a fiche opened by a push
- **GIVEN** a link to read with a cover, on a card of « À lire » and on a row of a list
- **WHEN** it is opened from the card, from « Ouvrir » of its menu, then from the row, and pulled down each time
- **THEN** its cover keeps its size the first time, and grows the two others

#### Scenario: The cover darkens as it leaves
- **GIVEN** the fiche of a link with a cover
- **WHEN** it is scrolled until half of the cover has left, then until all of it has, then back to its top
- **THEN** the cover is darkened by 14 %, then by 28 %, then not at all

#### Scenario: The curves leave slower than their colour
- **GIVEN** the fiche of a link without a cover
- **WHEN** it is scrolled by the height of its band
- **THEN** its curves moved more than its colour did, down in the frame, and still cover the whole of it

### Requirement: The titles of a fiche rise at its first reading
In a fiche that arrives (« The first screen of a fiche arrives once »), the title of the item SHALL rise from behind its line with its header, and the title of each section further down, then of each block under the fiche, SHALL rise as it enters, once each. Where the first screen does not arrive, a fiche opened from the review included, its titles SHALL be at their place at once. In a fiche already read, or opened again, every title SHALL be at its place and every stroke whole, at once; where nothing was read when the item was opened, the scroll SHALL draw the strokes, whatever the opening. A title SHALL stay what the « Sommaire » and VoiceOver go to, and the one of the item SHALL still be copied by a long press (RG-76, RG-149, ADR-0051).

#### Scenario: The titles of a fiche rise at its first reading
- **GIVEN** a `tech_article` fiche never read, longer than the screen
- **WHEN** it is opened, then scrolled to its end by the user
- **THEN** the title of the item rose with its header, then the one of each section once, as it came into view

#### Scenario: The titles of a fiche already read are simply there
- **GIVEN** a fiche read up to 40 %, another one « Lu », and one never read, opened from a card of the review
- **WHEN** each is opened
- **THEN** no title of its first screen rises; in the first two no title further down does either and every stroke is whole, in the third the scroll draws the strokes

#### Scenario: The « Sommaire » finds titles at their place
- **GIVEN** a fiche at its first reading, its sections not reached yet
- **WHEN** a section is chosen in the « Sommaire »
- **THEN** every title is at its place before the page moves, and VoiceOver is on the title chosen

### Requirement: The first screen of a fiche arrives once
A fiche opened before any of it was read SHALL bring in turn its header with its origin, then its essential (the portions of a recipe), then its facts: each rises by 24 points and fades in, in 400 ms, 60 ms after the one before; the essential also takes its ink from its first line to its last, in 620 ms; with reduced motion they only fade in, together, in 160 ms. Everything else is there at once. A fiche of which 1 % or more was read, or that was finished or marked as read, SHALL be simply there, its sections further down too, as SHALL a fiche opened again since the app started, even left at once, one that another analysis brings while the item is open, and the first screen of a fiche opened from a card of the review. One that grows from another card SHALL arrive as it grows. What arrives MUST be visible by default: a movement that does not start hides nothing (RG-76, ADR-0051).

#### Scenario: The first screen arrives in turn
- **GIVEN** a `place` fiche never read
- **WHEN** it is opened
- **THEN** its header and its origin arrive at once, « À faire » 60 ms later and its facts 120 ms later, and each is visible even if its movement does not start

#### Scenario: A fiche already read does not arrive again
- **GIVEN** a fiche read up to 40 %, another one « Lu », one just read up to 40 % and left, and one just opened and left at once
- **WHEN** each is opened
- **THEN** its first screen and every section further down are at their place, fully visible, and none moves when scrolled into view

#### Scenario: A fiche that comes while the item is open is simply there
- **GIVEN** an item open without fiche, and a fiche open that a sync replaces by another analysis
- **WHEN** the fiche comes
- **THEN** no part of it arrives nor waits for the scroll

#### Scenario: A fiche never read arrives as its card grows
- **GIVEN** the app just started, a fiche to read and a forgotten one, never opened
- **WHEN** each is opened from its card of Aujourd'hui, then another from a card of the review
- **THEN** the first screen of the two arrives in turn, and that of the last is at its place at once

#### Scenario: The essential takes its ink from its first line to its last
- **GIVEN** a `tip` fiche never read, then the same one opened again
- **WHEN** each is opened
- **THEN** the first time a veil of the colour of the page goes down off its essential, whose text is one text, selectable and whole for VoiceOver from the start; the second time there is no veil, nor with reduced motion

## ADDED Requirements

### Requirement: A paragraph of a fiche takes its ink the first time it is reached
In a fiche of which nothing was read when its item was opened, each paragraph laid out below the visible area at the opening SHALL be pale, at 16 % of its ink, and take the rest the first time a scroll by the user brings its top into view: by itself in 520 ms, and at the latest once its top has gone up by a fifth of the screen, whatever the speed. A paragraph is a text, a row of a list, a step, an ingredient, a link, a warning or a block of code of any template, and under the fiche a sentence, a row, a link or the user's own text. It SHALL take its ink once, and MUST NOT lose any when the fiche is scrolled back.

It SHALL be whole at once when it was visible at the opening, even behind the bars at the bottom, when it is taller than the visible area, when its place is not known, with reduced motion, when VoiceOver runs, when a sync brings it, and in a fiche already read, even in part, or opened again. Any scroll made by the fiche itself SHALL first make every paragraph whole. A paragraph that the user passed MUST be whole at the latest when the finger lets the fiche go, even if the engine of the movements was told nothing of the scroll. The title of a section or of a block, a button that stands alone and the box around a list MUST NOT be pale; what is in a paragraph is pale with it: the title of a step, « Copier » of a block of code, « Retirer » of a linked fiche. Taking ink MUST NOT change any height nor move any text: the place kept, « Reprendre », the « Sommaire » and its jumps are the same with and without it (RG-41, RG-75, RG-76, RG-149, ADR-0051).

#### Scenario: A paragraph takes its ink when it is reached
- **GIVEN** a section whose second paragraph is below the visible area
- **WHEN** the user scrolls until its top comes into view, then rests the finger
- **THEN** it goes from 16 % to the whole of its ink in 520 ms, without moving, while the one below stays pale

#### Scenario: A fast scroll leaves no paragraph pale
- **WHEN** the user scrolls by a quarter of the screen in 40 ms past the top of a paragraph
- **THEN** it is whole at once, before its 520 ms

#### Scenario: Scrolling back takes no ink away
- **GIVEN** a paragraph halfway through its ink
- **WHEN** the user scrolls back, then down again, a second later
- **THEN** it never lost any, and does not take it again

#### Scenario: What was visible at the opening has its ink
- **WHEN** a fiche opens with a section cut by the lower edge of the screen
- **THEN** its paragraphs above the edge, and those behind the bar, are whole, and only those wholly below are pale

#### Scenario: A paragraph taller than the screen has its ink
- **GIVEN** a paragraph of 2 000 points in a visible area of 800
- **WHEN** the scroll reaches it
- **THEN** it is whole from the first frame

#### Scenario: A scroll made by the fiche leaves no paragraph pale
- **GIVEN** a fiche at its first reading, its last section not reached
- **WHEN** it is chosen in the « Sommaire »
- **THEN** every paragraph is whole before the page moves

#### Scenario: With reduced motion or VoiceOver every paragraph has its ink
- **GIVEN** iOS set to reduce motion, then VoiceOver running
- **WHEN** a fiche never read is opened, then scrolled
- **THEN** every paragraph is whole at once and none changes

#### Scenario: A scroll that only JavaScript is told of leaves no paragraph pale
- **GIVEN** a fiche whose scroll the engine of the movements is never told of
- **WHEN** the user scrolls by 700 points, then lets go
- **THEN** every paragraph whose top was passed is whole

#### Scenario: Every template has paragraphs that take their ink
- **WHEN** the example of each template, a fiche of an unknown one included, is opened for the first time
- **THEN** each of its texts further down than the first screen is in a paragraph that takes its ink, and its texts are those of the same fiche already read, in the same order

#### Scenario: A fiche already read has all its ink
- **GIVEN** a fiche read up to 40 %, and another opened a moment ago
- **WHEN** each is opened and scrolled to its end
- **THEN** no paragraph is pale, and nothing listens to the scroll for one

#### Scenario: Only what is on the screen is worked out
- **GIVEN** a fiche of forty sections of five paragraphs, at its first reading
- **WHEN** it is scrolled inside one section, then back to its top, then down to the same place
- **THEN** only the paragraphs of the sections crossed were worked out, and none on the way back

### Requirement: What is under a fiche comes as its sections do
At the first reading of a fiche, « Cherché à ta demande », « Comparé à ta demande », « Trouvé sur le web », « Dans tes autres fiches », « Noté par toi », the user's annotations and note, and « L'original » SHALL enter as a section does (`app-motion`), each title with its stroke of ink (`ink-drawings`), and the texts they hold SHALL take their ink. Their buttons SHALL be there with them. None of it MUST move the text above, change the end of the reading, or what the « Sommaire » and VoiceOver go to. A block that a sync brings while the user reads, and all of them in a fiche already read, SHALL be simply there (RG-75, RG-143, RG-144, RG-145, RG-149, RG-155, RG-158).

#### Scenario: The blocks under a fiche enter when the scroll reaches them
- **GIVEN** a fiche never read, with an answer searched, one compared, a web supplement, a linked fiche, annotations and a note, all below the first screen
- **WHEN** the user scrolls to its end
- **THEN** each of these blocks entered once, its title risen from its line with its stroke

#### Scenario: A block that a sync brings while the user reads is simply there
- **GIVEN** a fiche at its first reading, scrolled by the user
- **WHEN** a sync brings its web supplement
- **THEN** the supplement is at its place, its title and its sentences whole

#### Scenario: What is under a fiche does not change its reading
- **GIVEN** the same fiche with and without what is under it, at its first reading
- **WHEN** each is scrolled to the end of its template
- **THEN** both are read to 100 %, and the « Sommaire » goes to each block at its place

### Requirement: The end of a fiche is told by its ring and by the mascot
When the reading reaches the end of a fiche, its ring closes and SHALL draw a check in the reading bar, from left to right in 360 ms; the check goes if the user scrolls back up, as the ring opens. The first time the end of a fiche is reached, the mascot SHALL look over the bar at its bottom, or over the lower edge of the screen without one, sway and go, in less than 3 seconds, then leave nothing behind.

The mascot MUST NOT come in a fiche already finished or marked as read when it was opened, a second time in the same fiche, for a fiche whose end shows without scrolling, when the « Sommaire » leads to the end, while the reading is not recorded (an item opened before its analysis, or marked « Non lu » while it is open), with reduced motion, nor at the accessibility text sizes. It takes no touch and says nothing: the percentage of the bar and « Lu ✓ » say the end. With reduced motion the check SHALL be there at once (RG-75, RG-149, ADR-0051, ADR-0056).

#### Scenario: The mascot looks over the bar once
- **GIVEN** a fiche to read with a reading bar
- **WHEN** the user scrolls to its end, waits, scrolls up and to the end again, then closes it and opens it again
- **THEN** the mascot came once, above the bar, and was gone 3 seconds later

#### Scenario: The mascot comes at the end of a fiche resumed
- **GIVEN** a fiche in progress at 40 %
- **WHEN** it is opened, resumed, then scrolled to its end
- **THEN** the mascot looks over the bar

#### Scenario: The mascot does not come for a fiche already finished
- **GIVEN** a fiche « Lu », a fiche whose end shows without scrolling, and one whose last section is chosen in the « Sommaire »
- **WHEN** each shows its end
- **THEN** the mascot does not come

#### Scenario: The mascot comes without a bar, and in the review
- **GIVEN** a fiche of one section, then a fiche opened from a card of the review
- **WHEN** the end of each is reached
- **THEN** the mascot looks over the lower edge of the screen, then over the bar of the review

#### Scenario: Neither reduced motion nor the largest texts show the mascot
- **GIVEN** iOS set to reduce motion, then an accessibility text size
- **WHEN** the end of a fiche is reached
- **THEN** the mascot does not come, and the check of the ring is whole at once in the first

#### Scenario: The ring draws a check as it closes
- **GIVEN** a fiche with a reading bar
- **WHEN** the user scrolls to its end, then a little back
- **THEN** the check is drawn as the ring says 100 %, then goes

#### Scenario: VoiceOver meets neither the check nor the mascot
- **WHEN** the elements of a fiche are read in order at its end
- **THEN** they are the same as without them
