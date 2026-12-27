# dive Specification

## Purpose
« Plonger » (RG-152): the memory by time, opened from the shelves of the library. One stop per period of the lists, from the most recent to the oldest, each with its number of items and three of them at most, drawn every day on the iPhone from its own copy, without AI and offline too; the water that darkens with the months, with rays of light in its first metres and dust at several depths; the mascot that swims along a line of ink down to the bottom, in a halo, and leaves a wake; the menu that goes straight to a period, and « Remonter », which brings back to the surface.

## Requirements

### Requirement: Plonger goes down through time by stops
« Plonger » SHALL show, from the most recent to the oldest, one stop for each band a list of the library is cut in by date: « Cette semaine », « Plus tôt en <month> », then one by month, with its year when it is not the current one. A pinned item SHALL be at its date. Each stop SHALL say how many items were captured in its period, those without a fiche included; a period where no item has a fiche SHALL have no stop. It is read from the copy on the iPhone alone (RG-11, RG-97, RG-131, RG-152).

#### Scenario: The stops follow the calendar
- **GIVEN** now Wednesday 16 December 2026, a server that does not answer, a pinned item captured in October 2026, and items captured on 14 December, 13 December, 30 November 2026 and 24 December 2025, all with a fiche
- **WHEN** « Plonger » is shown
- **THEN** its stops read, in order, « Cette semaine », « Plus tôt en décembre », « Novembre », « Octobre » and « Décembre 2025 », each with « 1 élément » and its item

#### Scenario: A stop counts what has no fiche
- **GIVEN** in November two items with a fiche, one pending and one failed, and in October a pending one alone
- **WHEN** « Plonger » is shown
- **THEN** « Novembre » reads « 4 éléments » and shows the two that have a fiche, and October has no stop

#### Scenario: The first day has one stop and the bottom
- **GIVEN** a library whose four items were captured today, all with a fiche
- **WHEN** « Plonger » is shown
- **THEN** it holds « Cette semaine » with three items and « Tout voir », then the bottom, without the menu of periods

### Requirement: A stop shows three of its items, drawn for the day
A stop SHALL show three items at most, newest first, among those of its period that have a fiche, whatever their reading status, private ones included with their lock. They SHALL be drawn by the iPhone from its copy, without the network nor the AI: the same all day by the date of the phone, the same on every iPhone whose copy holds the same items, and others on another day. Opening, reading, pinning or filing an item SHALL NOT change the draw; one that is deleted SHALL give its place to one other, and one that gets its fiche SHALL take the place of one at most (RG-11, RG-12, RG-79, RG-152).

#### Scenario: The same three stay all day
- **GIVEN** 34 items with a fiche captured in October 2025, read and to read
- **WHEN** « Plonger » is shown at 08:00, then at 22:00 after a restart, then on a second iPhone whose copy holds the same items
- **THEN** « Octobre 2025 » shows the same three, newest first, each time

#### Scenario: Another day draws again
- **GIVEN** the same 34 items
- **WHEN** « Plonger » is shown on ten days in a row
- **THEN** more than three items were shown

#### Scenario: An item opened keeps its place
- **GIVEN** a stop that shows three items to read
- **WHEN** one is opened, read to its end, then closed
- **THEN** the same three are shown, this one with « Lu »

#### Scenario: An item deleted gives its place to one other
- **GIVEN** a stop that holds five items with a fiche and shows three
- **WHEN** one of the three is deleted
- **THEN** the two others are still shown, with one of the two that were not

#### Scenario: A private item is shown with its lock and stays on the iPhone
- **GIVEN** a private item with a fiche, alone in its month
- **WHEN** « Plonger » is shown
- **THEN** it is there with its lock, and the server received no request about it but the one for its cover, when it has one

### Requirement: « Tout voir » opens the whole period
A stop that holds more items than it shows SHALL offer « Tout voir », which opens the list of its period: every item captured in it, pending and failed ones included, as many as the stop said, with the search and the filters of any list. Going back SHALL show « Plonger » where it was left (RG-13, RG-95, RG-96, RG-131, RG-152).

#### Scenario: The list of a period holds what the stop counted
- **GIVEN** « Octobre 2025 » with « 34 éléments », two of them pending
- **WHEN** « Tout voir » is pressed, then the user goes back
- **THEN** the list « Octobre 2025 » held those 34 items and no other, and « Plonger » is shown at the same place

#### Scenario: A period ends where the week starts
- **GIVEN** now Thursday 3 December 2026, five items captured in November before Monday the 30th and one that day
- **WHEN** « Tout voir » is pressed at « Novembre »
- **THEN** its list holds the five, and not the one of the 30th, which « Cette semaine » holds

#### Scenario: Nothing more to see, no button
- **GIVEN** a stop that holds three items, all with a fiche
- **WHEN** it is shown
- **THEN** it has no « Tout voir »

### Requirement: A card shows the item and opens its fiche
A card SHALL be one button on the cover of its item, or on its ink pattern without one, with its category, « À lire », « Lu », or « Lu, laissé à 45 % » when its place is kept, its pin, its lock and its title, whole for VoiceOver. What is written SHALL be readable on a white picture. Touched, it SHALL open the fiche, which goes back into the card when it is closed (RG-75, RG-147).

#### Scenario: A card says where its item stands
- **GIVEN** in one stop an item to read, one read at 45 % and a pinned one, read
- **WHEN** it is shown
- **THEN** the cards read « À lire », « Lu, laissé à 45 % » and « Lu » with its pin, each with its category and its title

#### Scenario: A card opens its fiche and is found again
- **GIVEN** « Plonger » scrolled to its tenth stop
- **WHEN** a card is pressed, then the fiche closed
- **THEN** the fiche of its item was shown in the tab Bibliothèque, and the tenth stop is where it was

### Requirement: A period is one choice away
The bar SHALL offer, as soon as there are two stops, a menu of the periods that have one: « La surface » first, then those of the current year, then one line by earlier year, which opens on its months. Choosing a period SHALL bring its title right under the bar, and « La surface » the top of the screen: by a scroll when it is less than a screen away, else by one short movement, never through what is between; at once with reduced motion (RG-152).

#### Scenario: A month of another year is reached from the menu
- **GIVEN** now December 2026, and items captured in each month since January 2024
- **WHEN** « 2024 », then « Mars 2024 » are chosen in the menu
- **THEN** the title « Mars 2024 » is right under the bar, with its cards, and no period between the two was crossed

#### Scenario: The menu names only what there is
- **GIVEN** items with a fiche captured this week, in October 2026 and in May 2025
- **WHEN** the menu is opened
- **THEN** it holds « La surface », « Cette semaine », « Octobre », and « 2025 » with « Mai 2025 » alone

#### Scenario: Back to the surface
- **GIVEN** « Plonger » scrolled to its bottom
- **WHEN** « Remonter » is pressed, or « La surface » chosen in the menu
- **THEN** the first stop is shown at the top of the screen

### Requirement: The bar says where one is
The title of the bar SHALL be « Plonger » at the surface, until the title of the first stop has gone under the bar, then the name of that stop; from then on, it SHALL be the name of each stop as soon as the top of the stop reaches the bar, where a jump brings it: never that of a period of which nothing is left on the screen. For a few points, the name of a period is then both in the bar and on the page. Under the clock and the buttons there SHALL be the water and its light alone, whatever the scroll: neither card, text nor grain of dust (RG-152).

#### Scenario: The bar names the period being crossed
- **GIVEN** the stops « Cette semaine » and « Novembre »
- **WHEN** the screen is at its top, then scrolled past the title « Cette semaine », then until the top of « Novembre » is at the bar, then back to its top
- **THEN** the bar reads « Plonger », « Cette semaine », « Novembre », then « Plonger »

#### Scenario: The bar names the period that a jump brings under it
- **GIVEN** items captured in each month of the year, and the screen above « Mars », then below it
- **WHEN** « Mars » is chosen in the menu, and iOS stops a fraction of a point short of it
- **THEN** the bar reads « Mars » both times

### Requirement: The light falls with the months
The water SHALL be the darker the older the stop is, from the green of the surface for the current month, without ever being quite dark but at the bottom, the darkest for any library. It SHALL depend on the age of the months, never on how many items they hold. Wherever the screen rests, in both themes, what is written SHALL be at 4.5:1 at least on the water, on a ray and in the halo; on a grain of dust, smaller than a letter, at 3:1 at least. The colour MUST NOT be the only bearer of the date.

#### Scenario: The same month has the same light in any library
- **GIVEN** a library with 3 items by month for a year, and another with 90
- **WHEN** each is scrolled to the stop of six months ago
- **THEN** the water has the same colour in both, darker than at the surface

#### Scenario: The bottom is dark for a young library
- **GIVEN** a library three weeks old
- **WHEN** « Plonger » is scrolled from its top to its bottom
- **THEN** the water goes from the green of the surface to the dark of the bottom

#### Scenario: The texts are readable at every depth
- **WHEN** the water is taken at each hundredth of its darkness, in the light theme and in the dark one, alone, then where the rays are the strongest and in the middle of the halo, then with the brightest grain over each
- **THEN** the ivory of the titles, of the numbers, of the clock and of the buttons is at 4.5:1 at least on the first three, and at 3:1 at least on the grain

### Requirement: The mascot dives along the line and sleeps at the bottom
An ink line SHALL go down the page, beside each card, passing behind them. The mascot SHALL dive along it by the scroll alone, at one height of the screen, always on the line, behind the cards, turned to where it goes; it stops there when the finger stops, and leaves while the screen is thrown faster than the eye follows. Where the line ends, at the bottom, it SHALL fall asleep, and wake when the screen goes back up. One mascot at most SHALL be on the screen at rest. With reduced motion, only the sleeping one is there, at the bottom, still. All of it is hidden from VoiceOver.

#### Scenario: The mascot keeps to the line
- **GIVEN** stops of one, two and three cards
- **WHEN** the screen is scrolled from its top to its bottom, on the narrowest and the widest iPhone
- **THEN** the mascot is on the line at every point, and in the free room beside each card as it passes its middle

#### Scenario: The mascot falls asleep at the bottom
- **WHEN** the screen reaches its bottom, then is scrolled back up by one screen
- **THEN** the mascot asleep takes the place of the one that dives, then gives it back, wherever the finger stops in between

#### Scenario: With reduced motion the mascot waits at the bottom
- **GIVEN** iOS set to reduce motion
- **WHEN** the screen is scrolled from its top to its bottom
- **THEN** no mascot is seen along the way, and it sleeps at the bottom without moving

### Requirement: The bottom says how far back the memory goes
Under the last stop, « Plonger » SHALL say « Le fond de ta mémoire », and the date of the oldest item of the copy, with or without a fiche, above « Remonter » (RG-152).

#### Scenario: The bottom names the oldest item
- **GIVEN** a library whose oldest item, still pending, was captured on 3 November 2025
- **WHEN** « Plonger » is scrolled to its bottom in December 2026
- **THEN** it reads « Le fond de ta mémoire » and « Ton plus ancien élément date du 3 novembre 2025. », whole above « Remonter »

### Requirement: Plonger without anything to show says why
Opened by a link while no item has a fiche, « Plonger » SHALL say « Rien au fond pour l'instant. » and « Tes éléments arrivent ici une fois leur fiche écrite. »; without any copy, it SHALL say what every screen of the library says then (RG-97, RG-152).

#### Scenario: A link opens Plonger on a library without any fiche
- **GIVEN** a copy that holds two pending items
- **WHEN** the link `/dive` is opened, then the user goes back
- **THEN** « Rien au fond pour l'instant. » was shown, without any stop, and the shelves are shown

#### Scenario: Plonger before the first sync
- **GIVEN** an iPhone never synced, and a server that does not answer
- **WHEN** the link `/dive` is opened
- **THEN** the message and the button of the library without a copy are shown

### Requirement: Plonger is a plain list for large texts and for VoiceOver
At the accessibility text sizes, « Plonger » SHALL be the same stops one under the other on the water of the surface, its cards as wide as the screen, without picture, line, mascot, ray, dust nor halo, and no text cut; « Remonter à la surface » SHALL end the page instead of floating over it; the menu SHALL still bring the title of a period under the bar. VoiceOver SHALL read each stop in order: its title and its number as one heading, its cards, each as one button, then « Tout voir » with the name of the period.

#### Scenario: At an accessibility size nothing is cut
- **GIVEN** an accessibility text size, and an item whose title is 120 characters long
- **WHEN** « Plonger » is shown
- **THEN** the title is written whole, there is neither picture, line, mascot, ray, dust nor halo, and « Remonter à la surface » is after the texts of the bottom, in the scroll

#### Scenario: The menu reaches a period at an accessibility size
- **GIVEN** an accessibility text size, and items captured in each of the last 24 months
- **WHEN** the oldest month is chosen in the menu
- **THEN** its title is shown right under the bar

#### Scenario: VoiceOver reads a stop in order
- **GIVEN** « Octobre 2025 » with 34 items
- **WHEN** its elements are read one after the other
- **THEN** they are the heading « Octobre 2025, 34 éléments », three buttons with the title, the category and the reading status of their item, then the button « Tout voir, Octobre 2025 »

### Requirement: Rays of light cross the first metres
From the surface, five rays of light SHALL come down in the water, under the clock too, behind the page and as one drawing with what the bar hides. They SHALL leave slower than the page and fade with the way made, whole at the top and gone before two screens; they come back the same way. They SHALL sway slowly while the screen is seen. With reduced motion they SHALL be in place and still, and fade all the same (RG-152).

#### Scenario: The rays fade on the way down
- **GIVEN** « Plonger » at its top
- **WHEN** it is scrolled by small steps down to two screens, then back
- **THEN** the rays are whole at first, always paler and higher, gone at the end, each going up slower than the page, then whole again

#### Scenario: The rays are still with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** « Plonger » is shown, then scrolled by half a screen
- **THEN** the rays are at their place at both moments, and paler at the second

### Requirement: Dust drifts at several depths
Grains of dust SHALL float in the water at three depths, behind the page: the scroll carries them the way it carries the page, slower, the nearer the faster and the larger. They SHALL float a little by themselves while the screen is seen. However the screen goes, thrown or sent to a far period, no depth SHALL jump. There SHALL be none with reduced motion (RG-152).

#### Scenario: The nearer the dust, the faster it goes
- **WHEN** the screen is scrolled down by half a screen
- **THEN** the three depths went up, each by less than the page, the one of the largest grains the most

#### Scenario: The dust never runs out
- **WHEN** the screen is scrolled from its top to its bottom, then back to its top
- **THEN** at each step the grains of each depth cover the whole height of the screen

#### Scenario: A jump does not shake the dust
- **GIVEN** « Plonger » at its bottom
- **WHEN** a period two years away is chosen in the menu
- **THEN** from one image to the next, no depth moves by more than what a fast finger gives it

#### Scenario: Without dust with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** « Plonger » is shown
- **THEN** there is no dust

### Requirement: A halo is around the mascot
A halo SHALL be behind the mascot, wherever it is on its line, and around the one that sleeps: unseen in the water of the current month, the stronger the darker the water. It SHALL leave with the mascot while the screen is thrown, stay under the bar without being cut by it, and swell slowly while the screen is seen. With reduced motion it SHALL be around the one that sleeps only, still (RG-152).

#### Scenario: The halo grows with the dark
- **GIVEN** a library of two years
- **WHEN** « Plonger » is scrolled from its top to its bottom
- **THEN** the halo is unseen at the top, never paler from one stop to the next, whole at the bottom, and around the mascot all along, the one that dives then the one that sleeps

#### Scenario: The halo leaves with the mascot
- **WHEN** the screen is thrown faster than the eye follows, then slows down
- **THEN** neither the mascot nor its halo is seen on the way, and both are back

#### Scenario: With reduced motion the halo waits with the mascot
- **GIVEN** iOS set to reduce motion
- **WHEN** « Plonger » is scrolled from its top to its bottom
- **THEN** no halo is seen on the way, and one is around the mascot asleep, still

### Requirement: The mascot swims and leaves a wake
On its line the mascot SHALL undulate by the way it makes, down and up, and by itself while the screen is seen, its head keeping its shape. Where it has just passed it SHALL leave small bubbles, which stay in the water of the page, rise a little and fade in a second at most, sooner when it goes fast: above it on the way down, under it on the way up. None SHALL be left when it does not move, nor while the screen is thrown or sent elsewhere (RG-152).

#### Scenario: The scroll makes the mascot swim
- **WHEN** the screen is scrolled down slowly by half a screen, then back
- **THEN** its tail goes to one side then to the other on the way, and the same shapes come back on the way up

#### Scenario: The wake stays behind
- **WHEN** the screen is scrolled down slowly, then stopped
- **THEN** bubbles were left on the line above the mascot, went up with the page, and are gone after a second

#### Scenario: The wake is on the other side on the way up
- **WHEN** the screen is scrolled back up slowly
- **THEN** bubbles are left on the line under the mascot

#### Scenario: No wake where the eye does not follow
- **WHEN** the screen is thrown, then a far period chosen in the menu
- **THEN** no bubble is left on the way

### Requirement: « Remonter » brings back to the surface
Once nothing of the first screen is left, and always at the bottom, a button « Remonter » SHALL float at the bottom of « Plonger », in the middle, without a band nor a fade under it: the page passes behind it. It is « Remonter à la surface » for VoiceOver, and neither touched nor read while it is not there. Pressed, it SHALL bring back the top of the screen, as « La surface » of the menu does: from more than a screen away the page leaves, the water clears, the dust streams down, the rays come back, and the page is there again in less than half a second, the water behind it still clearing; at once with reduced motion. The end of the page SHALL stop above it (RG-152, ADR-0057).

#### Scenario: « Remonter » is there once the surface is out of sight
- **GIVEN** « Plonger » at its top
- **WHEN** it is scrolled by a little less than its first screen, by a little more, then back to its top
- **THEN** « Remonter » is not there, is there, then is not there, neither touched nor read by VoiceOver when it is not

#### Scenario: « Remonter » is at the bottom of a short library
- **GIVEN** a library with one stop of one item
- **WHEN** « Plonger » is scrolled to its bottom
- **THEN** « Remonter » is there

#### Scenario: The water clears on the way up
- **GIVEN** « Plonger » at its bottom, two years down
- **WHEN** « Remonter » is pressed
- **THEN** the page leaves, and within half a second the first stop is at the top of the screen, readable, « Plonger » in the bar; the water goes from the dark of the bottom to the surface without a jump, the dust goes down and the rays come back with the light, all of it within a second and a half

#### Scenario: « Remonter » at once with reduced motion
- **GIVEN** iOS set to reduce motion, and « Plonger » at its bottom
- **WHEN** « Remonter » is pressed
- **THEN** the first stop is shown at once, in the light of the surface

#### Scenario: A message is above « Remonter »
- **GIVEN** « Plonger » scrolled to its tenth stop
- **WHEN** an item is filed elsewhere from its fiche, and « Plonger » is back
- **THEN** the message is right above « Remonter »

### Requirement: What lives in « Plonger » rests when it is not seen
What moves by itself in « Plonger » SHALL do so for a minute at most each time the screen is shown, the mascot asleep for a minute at most each time it takes its place, and stop when nothing is left to see of it, when another screen covers it, when another tab is shown or when the app leaves the foreground. What the scroll moves SHALL stop with it, the wake a second later at most. All of it is a decoration: VoiceOver SHALL meet none of it, but « Remonter », and no touch SHALL be taken by it (ADR-0051).

#### Scenario: Everything rests after a minute
- **GIVEN** « Plonger » shown and not touched
- **WHEN** a minute passes
- **THEN** the rays, the dust, the halo and the mascot moved, then are still

#### Scenario: What is no longer seen costs nothing
- **WHEN** « Plonger » is scrolled past the last of the rays, then to its bottom
- **THEN** the rays no longer sway, then the mascot that dives no longer undulates, and both do again on the way up

#### Scenario: Everything rests behind a fiche and in the background
- **WHEN** a card is opened, then the fiche closed, then the app left and opened again
- **THEN** nothing moves by itself behind the fiche nor in the background, and all of it moves again after each

#### Scenario: VoiceOver meets « Remonter » alone
- **GIVEN** « Plonger » at its bottom
- **WHEN** its elements are read one after the other
- **THEN** they are those of the stops and of the bottom, then the button « Remonter à la surface »
