# Delta: library-shelves

## MODIFIED Requirements

### Requirement: The library opens on its shelves
The library SHALL open on its shelves, its search in sight until they scroll, in this order: the sync line, the captures to send, the shortcuts, « Tous les éléments » last, « Plonger dans ta mémoire » once an item has a fiche, « Liste de courses », « Catégories », with « Organiser » when there are two categories or more, the roots and « Nouvelle catégorie », then « Types » and « Tags », folded, the line that says where the gestures are, and the sea once an item has a fiche; without any item the shortcuts read 0, and without any type or carried tag its row is absent (RG-06, RG-131, RG-132, RG-152).

#### Scenario: The shelves are in order and folded
- **GIVEN** a copy with Tech, Dev under it and Cuisine, the type Recette and the tag `helm`, carried by an item that has a fiche
- **WHEN** the library is shown
- **THEN** it reads, in order, « À jour », « À lire », « En cours », « Épinglés », « À trier », « Tous les éléments », « Plonger dans ta mémoire », « Liste de courses », « Catégories », « Organiser », Cuisine, Tech, « Nouvelle catégorie », « Types » 1, « Tags » 1, the help line, « 1 chose dort là-dessous. », « Plonger dans ta mémoire », and neither Dev, Recette nor `helm`

#### Scenario: Without any item the shelves are still there
- **GIVEN** a copy with the category Cuisine, without any item, type nor tag
- **WHEN** the library is shown
- **THEN** the five shortcuts and Cuisine read 0, and neither « Plonger dans ta mémoire », « Types » nor « Tags » is shown

#### Scenario: « Plonger dans ta mémoire » comes with the first fiche
- **GIVEN** a copy whose two items are pending
- **WHEN** the library is shown, then a sync brings the fiche of one of them, and the row « Plonger dans ta mémoire » is pressed
- **THEN** the row was absent, then there without any number, and « Plonger » is shown over the shelves

### Requirement: The curves of the tiles glide with the scroll
While the shelves scroll, the curves of a tile SHALL glide in it by 6 % of the scroll, 52 points at most, always covering the tile, and be at their place when the shelves are at their top. They MUST NOT move by themselves, nor at all with reduced motion.

#### Scenario: The curves glide by a small share of the scroll
- **GIVEN** the shelves at their top
- **WHEN** they are scrolled by 200 points, then back to their top
- **THEN** the curves of the first tiles moved by 12 points, then are at their place, and the tiles followed the scroll as any row

#### Scenario: The curves cover the tile all along
- **GIVEN** the highest tile, on the narrowest and the widest iPhone
- **WHEN** it crosses the whole screen
- **THEN** its curves cover it at each moment, and do not move any more once it is out of sight

#### Scenario: The curves are still with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** the shelves are scrolled
- **THEN** the curves keep their place in each tile

## ADDED Requirements

### Requirement: The numbers of the tiles roll
The number of items of a tile SHALL roll from 0 the first time the tiles are seen, each tile a little after the one before, and from its last value when it changes. It MUST NOT roll again when the shelves come back, after a search or from another screen (RG-131, ADR-0051).

#### Scenario: The numbers roll when the tiles first come
- **GIVEN** Cuisine with 12 items and Maison with 3
- **WHEN** Aujourd'hui is read for five seconds, then the library is shown for the first time
- **THEN** both numbers start from 0 then and end at 12 and 3, that of Maison after that of Cuisine, and VoiceOver reads 12 and 3 from the first image

#### Scenario: The numbers roll when the copy answers late
- **GIVEN** a copy that has not answered yet
- **WHEN** the library is shown, then the copy answers
- **THEN** the numbers of the tiles roll from 0 as these come

#### Scenario: The numbers are there when the shelves come back
- **GIVEN** the tiles whose numbers have rolled
- **WHEN** a text is searched, then erased
- **THEN** each number is there at once

#### Scenario: A number rolls when a sync changes it
- **GIVEN** Cuisine with 12 items on the shelves
- **WHEN** a sync brings a thirteenth
- **THEN** its units roll from 2 to 3, and its tens do not move

### Requirement: The shelves are stretched by a fast scroll
While the shelves are scrolled fast, their blocks SHALL spread by a part of the speed, 34 points at most for each, so that the room between two of them grows and none ever goes over another, and be at their place again within half a second once the scroll stops. Nothing SHALL move at rest, out of sight, over the results of a search, when the list is pulled below its top, nor with reduced motion (ADR-0051).

#### Scenario: The blocks spread and never overlap
- **GIVEN** the shelves with six lines of tiles, one of them unfolded
- **WHEN** they are thrown down, then up, at 3 000 points a second
- **THEN** at each image each block in sight is moved by 34 points at most, and by no less than the one above it

#### Scenario: The blocks are back once the scroll stops
- **GIVEN** the shelves thrown at 3 000 points a second
- **WHEN** the finger stops them, and half a second goes by
- **THEN** every block is at its place, and nothing is written any more

#### Scenario: A slow scroll does not spread them
- **WHEN** the shelves are scrolled by 60 points in a second
- **THEN** no block is moved by more than a point

#### Scenario: A jump of the list does not spread them
- **GIVEN** a text searched, whose results are scrolled by 2 000 points
- **WHEN** it is erased, and the list goes back to its top at once
- **THEN** no block leaves its place

#### Scenario: The results of a search are not stretched
- **GIVEN** a text searched, whose results are scrolled
- **WHEN** they are thrown back to their top
- **THEN** the line of the sync above them does not leave its place

#### Scenario: A line spreads and makes room at once
- **GIVEN** the shelves that come back together after a throw
- **WHEN** a tile opens its page
- **THEN** the lines around go to the place they make room at, and the tile touched to its own

#### Scenario: The shelves are one block with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** they are thrown at 3 000 points a second
- **THEN** no block leaves its place

### Requirement: The library ends in the sea
Once « Plonger » has something to show, a sea SHALL come after the last shelf, with the number of items of the library, « 347 choses dorment là-dessous. », and a button that opens « Plonger » (RG-152). Its three waves SHALL rise to their place as the end of the shelves comes in, and its water go on under all that is below. It MUST NOT be there without any fiche, nor while a text is searched. With reduced motion all of it SHALL be at its place at once.

#### Scenario: The sea comes with the first fiche
- **GIVEN** a copy whose two items are pending
- **WHEN** the library is shown, then a sync brings the fiche of one of them
- **THEN** there was no sea, then there is one after the last shelf, that says « 2 choses dorment là-dessous. »

#### Scenario: One item sleeps alone
- **GIVEN** a copy with one item, which has its fiche
- **WHEN** the library is shown
- **THEN** the sea says « 1 chose dort là-dessous. »

#### Scenario: The sea leads to « Plonger »
- **WHEN** the button of the sea is pressed
- **THEN** « Plonger » is shown over the shelves

#### Scenario: No sea under the results of a search
- **GIVEN** a library that has its sea
- **WHEN** a text is searched, then erased
- **THEN** the sea is not there, then is there again

#### Scenario: The waves rise with the end of the shelves
- **GIVEN** the sea below the window
- **WHEN** the shelves are scrolled until it is whole, then back
- **THEN** the far, the middle and the near wave go from 160, 110 and 60 points below their place to their place, then back

#### Scenario: Its number rolls when it is reached
- **GIVEN** 347 items
- **WHEN** the shelves are scrolled to the sentence, back to the top, then to the sentence again, and once more after a search
- **THEN** the number is at 0 until then, rolls to 347, and does not roll again

#### Scenario: What is written on the sea is readable
- **WHEN** the sea is shown in the light and in the dark theme
- **THEN** its sentence has a contrast of 4.5:1 at least on the water

#### Scenario: The sea is still with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** the shelves are scrolled to their end
- **THEN** the waves and the mascot are at their place all along, and the number is whole

#### Scenario: At the accessibility text sizes the sea keeps its words
- **GIVEN** an accessibility text size
- **WHEN** the end of the shelves is shown
- **THEN** the sentence and the button are whole, without the mascot
