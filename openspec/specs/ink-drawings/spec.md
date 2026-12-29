# ink-drawings Specification

## Purpose
The drawings of the app: the mascot, its poses, how its body undulates and when it moves, the ink line that ends a surface of colour, the stroke under the title of a block, one under a fiche included, the thread of the mornings of a followed event, and the ink pattern each item has of its own. They are images made beforehand from vectors (ADR-0056); they carry no information and are silent to VoiceOver.

## Requirements

### Requirement: The mascot has four poses and says nothing
The app SHALL draw its mascot in the pose it is asked for: awake, asleep, reading or diving. On a dark ground, in the dark theme or under a dark sky in the light one, its contour SHALL be edged in slate, so that its ink does not melt into the night. It SHALL keep its proportions at any height and be hidden from VoiceOver: it MUST NOT be the only bearer of an information.

#### Scenario: Each pose has its drawing in each theme
- **WHEN** the four poses are shown in the light theme, then in the dark one
- **THEN** eight different drawings are used, each at the proportions of its pose

#### Scenario: VoiceOver does not meet the mascot
- **WHEN** the mascot is shown in any pose
- **THEN** no accessibility element is offered

#### Scenario: The mascot keeps its edge under a night sky
- **GIVEN** the light theme
- **WHEN** the mascot is shown under the sky of the morning, then of the night
- **THEN** its drawing is the one without edge, then the one edged in slate

### Requirement: The mascot moves only while it is seen
Shown on a screen, the mascot SHALL move slowly in its place: awake it rises, sinks and undulates, asleep it breathes, reading it sways and undulates less, diving it undulates; where the scroll alone moves it, it goes only where its screen takes it. In the sea of the library it swims across the window, from its left to its right, and again. With its eyes open it SHALL blink from time to time. It SHALL come to rest, and cost nothing, when its screen is no longer the one shown, when the app leaves the foreground, when it is scrolled out of sight, and after one minute; it moves again when it is next shown. With reduced motion it MUST NOT move nor blink.

#### Scenario: The awake mascot moves and blinks
- **GIVEN** the mascot awake on the screen shown
- **WHEN** six seconds pass
- **THEN** it was moving, and its eye was closed once, for a fifth of a second at most

#### Scenario: The asleep mascot breathes without blinking
- **GIVEN** the mascot asleep on the screen shown
- **WHEN** ten seconds pass
- **THEN** it was moving, and no eyelid was drawn

#### Scenario: The mascot rests when another screen is shown
- **GIVEN** the mascot awake on a screen
- **WHEN** another screen is opened above it, then closed
- **THEN** it is at rest in between, and moves again after

#### Scenario: The mascot rests while the app is in the background
- **GIVEN** the mascot awake on the screen shown
- **WHEN** the app leaves the foreground, then comes back
- **THEN** it is at rest in between, and moves again after

#### Scenario: The mascot rests once scrolled out of sight
- **GIVEN** the mascot awake at the top of a screen that scrolls
- **WHEN** the screen is scrolled past it, then back to its top
- **THEN** it is at rest in between, and moves again after

#### Scenario: The mascot rests after a minute
- **GIVEN** the mascot awake on the screen shown
- **WHEN** one minute passes
- **THEN** it is at rest, its body too, in the place it has without movement, and does not blink any more

#### Scenario: The mascot is still with reduced motion
- **GIVEN** the mascot awake on the screen shown
- **WHEN** reduced motion is turned on
- **THEN** it is at rest in its place, its body too, and does not blink

### Requirement: An item keeps its own ink pattern
The app SHALL draw for an item a pattern of ink curves that depends on its identifier alone: the same everywhere it is shown, at every start and offline, without asking anything of the network. The curves SHALL be drawn in the colour written on the surface that bears them, lightly, and never end inside the frame (RG-147).

#### Scenario: The same item has the same pattern everywhere
- **GIVEN** an item without cover
- **WHEN** its card, its row and its fiche are shown, then shown again after a restart
- **THEN** each draws the same curves, around the same point

#### Scenario: Items side by side do not look alike
- **GIVEN** forty items of the same category, without cover
- **WHEN** their patterns are drawn
- **THEN** no two are drawn alike, and two that follow each other never show the same curves, turned the same way, around nearly the same point

#### Scenario: A pattern fills its frame
- **GIVEN** the frame of a row, of a card, of a card of the review and of a fiche, on the narrowest and the widest iPhone
- **WHEN** the pattern of any item is drawn in it
- **THEN** the curves cover the whole frame

### Requirement: An ink line ends a surface of colour
Where a surface of colour or an image ends on the page, the app SHALL be able to end it with a line drawn by hand, in the text colour of the theme, the page's colour under it. It SHALL be as wide as the surface and hidden from VoiceOver.

#### Scenario: The ink line follows the theme
- **WHEN** the line is shown in the light theme, then in the dark one
- **THEN** its stroke has the text colour of each, and what is under it the background colour of each

### Requirement: A category keeps its own ink pattern
The app SHALL draw for a category a pattern of ink curves that depends on its identifier alone: the same on its tile and on its page, at every start and offline, whatever its name, its colour or its place become. Texts being written over them, the curves SHALL be drawn in the opposite of the colour written on the surface, ink under white and white under ink, so that no text loses contrast on them; they SHALL never end inside the frame (RG-59, RG-131, ADR-0056).

#### Scenario: A category has the same pattern on its tile and on its page
- **GIVEN** the root Cuisine
- **WHEN** its tile and its page are shown, then again once it is renamed, recoloured and moved
- **THEN** each draws the same curves, around the same point

#### Scenario: The curves take nothing from the texts
- **WHEN** the pattern is drawn on each colour of the palette, and on one outside it
- **THEN** the text written on the surface has more contrast on a curve than on the fill

#### Scenario: The pattern of a category fills its frame
- **GIVEN** the highest tile, a tile as wide as the shelves and the header of a page, on the narrowest and the widest iPhone
- **WHEN** the pattern of any category is drawn in it
- **THEN** the curves cover the whole frame

### Requirement: The mascot keeps to a few places
Outside the launch screen, Aujourd'hui, « Plonger », the cards of an edition, the sea of the library, the end of a fiche, the ink of a hundredth item and the sea that rises to the review, the mascot SHALL be shown in four places only: awake over a library that holds nothing yet, asleep over a review with nothing new and at the end of a review, where it is awake first when its last card has just been passed (`review-screen`), diving over a search or filters that find nothing. In Aujourd'hui it SHALL be in the scene and, small, at the tip of the ink thread (`today-thread`). In the sea that ends the library it SHALL swim across, behind the near wave (`library-shelves`). In « Plonger » it SHALL dive along its line, then sleep at its bottom (RG-152). At the end of a fiche read for the first time it SHALL look over the bar at its bottom for a moment, then go (`item-fiche`). Over the ink of a hundredth item it SHALL dive across once, then be gone (`hundredth-item`). In the sea that rises to the review it SHALL dive across once, over the near wave, then be gone with it (`rising-sea`). In the cards of an edition it SHALL read at the foot of the event in front, under what is written, and on the last card, where it sleeps once the edition is read; as a card is swiped away its mascot goes under the water before another comes out of it (`story-screen`). It MUST NOT be shown with an error, a refusal or a wait, nor be seen twice at once on one screen, but for the moment it falls asleep, in « Plonger » or at the end of a review, or that, with reduced motion, the ink of a hundredth item takes to come over the night, and for the moment the sea takes to cover the scene of Aujourd'hui, whose mascot stays at its place. At the accessibility text sizes these four places, the thread, the sea, « Plonger », the cards of an edition, the end of a fiche and the ink of a hundredth item SHALL do without it: the text takes its room. The sea that rises keeps it: nothing is written there.

#### Scenario: The mascot is in its four places
- **WHEN** « Encore rien à ranger », « Tout est vu » on a review opened there, « Rien de neuf » and « Aucun résultat » are shown
- **THEN** the mascot is awake, asleep, asleep, then diving, once on each screen

#### Scenario: No error shows the mascot
- **WHEN** the library without any copy, the review, « Ta veille » and the shopping list are shown with a server that does not answer, then with a refused access
- **THEN** none of them shows the mascot

#### Scenario: Aujourd'hui has one mascot
- **GIVEN** a copy synced without any item
- **WHEN** Aujourd'hui is shown with « Rien à lire »
- **THEN** the mascot is in its scene only

#### Scenario: Aujourd'hui never shows two mascots at once
- **GIVEN** an edition to read, an item in progress and items to read
- **WHEN** Aujourd'hui is scrolled by small steps from its top to its end, then back
- **THEN** at each step one mascot at most is seen, in the scene or on the thread

#### Scenario: At the accessibility text sizes the text comes alone
- **WHEN** « Encore rien à ranger », « Tout est vu », « Rien de neuf » and « Aucun résultat » are shown at an accessibility text size
- **THEN** none of them shows the mascot, and their texts and buttons are whole

#### Scenario: « Plonger » has one mascot
- **GIVEN** a copy with fiches from several months
- **WHEN** « Plonger » is shown at its top, then at its bottom, then on a copy without any fiche
- **THEN** the mascot is diving, then asleep, alone each time, then is not there

#### Scenario: The mascot reads at the foot of an event and sleeps at the end
- **GIVEN** an edition to read of two events
- **WHEN** the first is opened, the last card reached, then again once the edition is read
- **THEN** the mascot is reading at the foot of the event, reading on the last card, then asleep there

#### Scenario: The cards never show two mascots at once
- **GIVEN** the last event of an edition, scrolled to its foot
- **WHEN** the last card is brought in front by small steps, then back
- **THEN** at each step one mascot at most is out of the water, and the neighbours of the card in front show none

#### Scenario: The cards at the largest texts have no mascot
- **WHEN** an event, then the last card, is shown at an accessibility text size
- **THEN** neither shows the mascot, and their texts and buttons are whole

#### Scenario: The library has one mascot, in its sea
- **GIVEN** a library with fiches
- **WHEN** the shelves are shown, then a text that nothing contains is searched
- **THEN** the mascot is swimming in the sea, alone, then diving over « Aucun résultat », alone

#### Scenario: The mascot swims only while the sea is seen
- **GIVEN** the shelves at their top
- **WHEN** they are scrolled to the sea, a minute goes by, then they are scrolled back and to the sea again
- **THEN** the mascot and the waves were still, then moved for a minute at most, then rest, the mascot where it started, then are still again, then move from the same place

#### Scenario: The mascot crosses the ink alone
- **GIVEN** the night at the end of a review, its mascot asleep
- **WHEN** a hundred is celebrated, and nothing touched
- **THEN** no mascot is over the ink while it spreads, one dives across once the ink covers the night, from beyond the left edge to beyond the right one, and none is there any more before the ink fades

#### Scenario: The mascot of the sea is alone once the sea covers
- **GIVEN** the scene of Aujourd'hui, its mascot awake
- **WHEN** « Faire la revue » is pressed, the sea covers, then falls over a review with cards, at the standard text size and at the largest
- **THEN** a second mascot, diving, was there from the touch on, alone over the sea once it covers, and none is left over the review

### Requirement: The body of the mascot undulates as one drawing
Awake, reading or diving, wherever it moves by itself, the mascot SHALL undulate from the neck to the tail, the more the nearer to the tail, its head keeping its shape; asleep it SHALL not. On the line of « Plonger » it SHALL undulate by the way that the scroll makes it go, and by itself as well for the minute that a decoration lives. It MUST look like one drawing at every moment: no part missing, no step in its outline. It SHALL neither start nor stop with a jump: at rest its body has the shape it has at the start and at the end of a movement, and on a line the one it had when it stopped (ADR-0051, ADR-0056).

#### Scenario: The body undulates and the head does not
- **GIVEN** the mascot awake on the screen shown
- **WHEN** one loop of its movement passes
- **THEN** its tail went to one side then to the other, its middle less than its tail, and its head kept its shape

#### Scenario: The strips meet at every moment
- **GIVEN** the mascot awake, reading, then diving, at each height the app draws it
- **WHEN** its movement is looked at sixty times over a loop
- **THEN** the edge of each strip is on the edge of the next one, to a tenth of a point

#### Scenario: The strips cover the whole drawing
- **WHEN** the mascot is drawn awake, reading, then diving, at each height the app draws it
- **THEN** its strips cover its drawing from one end to the other, without any gap

#### Scenario: The body starts and rests without a jump
- **WHEN** the mascot starts to move, then has moved for a minute
- **THEN** its body has the same shape before the first moment and after the last

#### Scenario: On a line the body stops as it is
- **GIVEN** the mascot on the line of « Plonger », the screen shown
- **WHEN** the screen is scrolled, then left alone until the minute is over
- **THEN** its body goes on undulating from the shape the scroll gave it, then keeps the last one, without a jump

### Requirement: A stroke of ink underlines the title of a block
Under « L'édition du matin », « À lire » and « Remonté à la surface », under the title of each section of a fiche and of each block below it, and under the name of a step of « Pas à pas », a short stroke drawn by hand SHALL be in the ink of the thread: small even waves, then a dot at their right end. On Aujourd'hui, and in a fiche, at every opening and whatever was read of it, it SHALL be drawn from its left end to its right as its title goes up the screen, and go back with the finger as its title goes down, each time: it starts a tenth of what is seen above the bottom, its waves are whole a little above the middle, and its dot grows last, whole when the title is under a quarter of what is seen from the top. At the end of the page every stroke SHALL be whole, however short the page. In « Pas à pas » it SHALL draw itself, its dot last, when its page is first shown (`step-by-step`). Everywhere else it SHALL be whole and still. It is a decoration: VoiceOver MUST NOT meet it, and it says nothing (ADR-0056).

#### Scenario: The stroke is drawn as its title goes up the screen
- **GIVEN** « À lire » below the visible area
- **WHEN** the user scrolls until its title is halfway of the way, stops for a minute, then scrolls back
- **THEN** half of the stroke stayed drawn, then nothing of it is

#### Scenario: The dot comes last
- **GIVEN** a title below the visible area
- **WHEN** the user scrolls until it is in the middle of what is seen, then a fifth from its top
- **THEN** the wave is nearly whole and no dot is there, then the dot is whole

#### Scenario: Every stroke is whole at the end of the page
- **GIVEN** a last block whose title never leaves the bottom of the screen, then a page that does not scroll
- **WHEN** each is at its end
- **THEN** every stroke is whole, its dot included

#### Scenario: A fiche opened again draws its strokes, and takes them back
- **GIVEN** a fiche read up to 40 %, one « Lu », and one opened a moment ago then closed
- **WHEN** each is opened, scrolled to its end, back to its top, then down again
- **THEN** the stroke of a section below the first screen is not started, then whole, then not started, then drawn again

#### Scenario: Where nothing enters, the stroke is whole and still
- **WHEN** a stroke is in a page that draws none, as a previous morning, then in a fiche with reduced motion, scrolled to its end
- **THEN** every stroke is whole from the first drawing, and none moves

#### Scenario: VoiceOver does not meet the stroke
- **WHEN** the elements of Aujourd'hui, then of a fiche, are read in order
- **THEN** they are the same as without the strokes

#### Scenario: The scroll draws no stroke again
- **WHEN** Aujourd'hui, then a fiche of fifteen sections at its first reading, is scrolled from its top to its end
- **THEN** no stroke is drawn again by React, and nothing is written for one that is whole or not started

### Requirement: The thread of a story is drawn by hand
The thread of a followed event SHALL be one drawing for fifteen mornings, that waves around its middle and crosses it at each morning, so that a dot is on the ink wherever it is. It SHALL be tinted by the app and silent to VoiceOver (ADR-0056).

#### Scenario: The ink passes under each morning
- **WHEN** the image of the thread is read
- **THEN** its ink is at mid-height at each of its fifteen mornings, has no gap from the first to the last, and is cut nowhere
