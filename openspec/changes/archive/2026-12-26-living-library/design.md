# Design

## Context

- The shelves are the header of one `Animated.FlatList` (`features/library/ItemList.tsx`). `useListAround()` gives how far it is scrolled, on the UI thread (`FollowedList`); `useLaidOut` says where a view of it is; `useGlide` moves the curves of a line of tiles by 2 % of the scroll.
- `Parted` (`ui/motion/`) writes the `transform` of each line, panel and tile when a page grows from a tile. Two animated styles that write `transform` on one view do not add up: the last one wins.
- `Wave` (`features/today/scene/`) is one wave made of images, that drifts; `Mascot` moves when it is told; `useAmbient` says when a decoration may, for a minute at most.
- `EntranceScope` tells what is drawn for the first time.

**Touched**: `app/src/ui/motion/` (`movements`, `scroll`, `Parted`, `parting`; `Odometer`, `OdometerText`, `elastic` new), `app/src/features/library/shelves/` (`ShelvesScreen`, `ShelvesContent`, `CategoryTiles`, `CategoryTile`; `ElasticShelves`, `Shore` new), `app/src/features/library/` (`ListScreen`, `PageSummary`), `app/src/features/library/page/CategoryHeader`. **No change** to `api/openapi.yaml`, the backend, the schema of the copy, a prompt or a fiche schema; no migration; no dependency. No request is added or changed: `user_id`, private items and the budget are not on the paths touched, and nothing here logs.

Conventions followed: conventions-app, « Interface » (movement, reduced motion, bars at the bottom); testing, « Un écran entier avec le vrai moteur ».

## Goals / Non-Goals

**Goals:** a library that answers the scroll, whose numbers live and whose bottom is a place; as cheap as today once the finger has stopped.

**Non-Goals:** those of the proposal.

## Decisions

### D1 — A number is columns of digits, moved by a transform

`Odometer` (`ui/motion/`) draws each digit as a column: a clear digit of the text itself, the one the column stops at, gives it its width and its height; over it a strip of the ten digits, one text of ten lines, slides by `-10 % × digit` of its own height. Only the height of the column cuts it: a « 0 » that passes over the place of a « 1 » is seen whole. No measure, no layout while it moves: the text at rest has the widths of its font, which matters for Instrument Serif, whose digits are not of one width (a « 1 » is half a « 0 ») and which has no tabular figures.

- **Not `RollingNumber`**, the brick of the review (`living-review`, made at the same time): there a number changes at each card, so its digits slide by one line and it never rolls when first drawn. Here a number arrives with its screen and goes through all the digits, as on the mock-up, inside a sentence or a title.
- `odometer`: 800 ms, `OUT`, 80 ms later for each digit to the right, as on the mock-up. The columns are known by their place from the right: 9 to 10 rolls its units and adds a column of tens, which starts from 0.
- One shared value a column, `withTiming` to the digit: a number that changes on its way goes on from where it is.
- `write(text, style)` is given by the caller: `ThemedText` or `Title`, so that every text keeps going through them (Dynamic Type, font). The style takes the room of accents off a `Title`, which a strip of ten lines cannot have.
- It is a decoration for VoiceOver. `OdometerText` writes a whole sentence around it, « 12 éléments », word by word in a row that wraps as a text does, and is one element, read as the sentence, true from the first image.
- It rolls from 0 when it is drawn for the first time under an `EntranceScope` (`useEntranceName`, the rule of `Entrance`), and only then: the shelves that come back after a search have their numbers. `held` keeps it at 0 until something is reached (D5), and `wait` is for that first time only: a digit that comes later leaves with the others. With reduced motion it is at its number, always.
- **The tiles**: iOS draws all the tabs when the app starts, but a screen reads the copy only while its tab is shown (`useCopyQuery`, `TabFocusContext`): behind Aujourd'hui the library has no tile yet. The scope, around the shelves, is open until they come, however late the copy answers, and closed for good after.
- The page of a category is drawn when it opens: the scope alone, with 260 ms of wait, the time for the page to be there (the mock-up).

The number is wrong for the time of the roll. It is accepted because it is short and rare: tiles wait 70 ms each, five at most, so that the last one is at 90 % within a second of the first time the tiles are seen, once a launch. VoiceOver reads the right one at once. The rule « no information is carried by a movement alone » is made precise by as much (`app-motion`).

*Discarded*: a text that counts from 0 to n (React draws it at each step); columns as wide as a « 0 » (the mock-up; holes around each « 1 » of the serif); a whole text shown at rest and the columns only while it rolls (the swap would be seen, a third of a point to a side).

### D2 — The shelves are stretched by the speed of the scroll

That of the mock-up. With `s` the speed of the scroll over 2 600 points a second, from -1 to 1, smoothed, and `q` the place of the top of a block in the window, from 0 at its top to 1 at its bottom, a block is moved by

`34 × s × (s > 0 ? q : 1 − q)` points.

Both ways it grows from the top to the bottom of the window: **the blocks only ever spread, never overlap**, provided every block follows it. So the whole of the shelves does: what is above the lists and the shortcuts as one block, the lists, the heading, each line of tiles, what a line unfolds, the creation row, types and tags, the help, the sea. At full speed the room between two lines of tiles opens by some 6 points.

- `ElasticScope` holds the pull `s` of its list; `useSlack(part)` gives the move of a part; `ElasticPart` is a view that has it. `Parted` takes it as `slack` and adds it to its own move: one style writes the transform of a line.
- **No frame callback.** The speed is measured at each event of iOS (`useAnimatedReaction` on the distance), over 8 ms at least, as two events may come almost together, and smoothed as on the mock-up (faster to take, 15 a second, than to lose, 6.5). When iOS has told nothing for 50 ms, `slack`, 380 ms, brings it to 0 by itself. Nothing runs at rest.
- **A jump is not a speed.** After 50 ms without an event the next one only says where the list is: `BackToTop` sends the list to its top without animation when a search is erased, and iOS brings it back when a category is folded near the end. The shelves would come back spread by 30 points.
- **Nothing over the results of a search** (`still`): the line of the sync stays above them, and they do not follow.
- **Out of sight, 0.** A block that comes in by the bottom does so further down than its place, and one that leaves by the top is already up: the step from 0 is never seen.
- **A press is not lost.** iOS stops a scroll at the touch, and that touch opens nothing; the next one finds blocks at their place, or within 3 points of it. `Pressable` measures its room when it is touched and forgives 20 points around.
- **The page of a tile goes back to the right place**: iOS reads the tile when it is touched and when the page comes back, both at rest.
- Pulled below its top the list has no speed (`distance` stays 0): the wheel of the sync comes as before.

*Discarded*: the tiles alone (they would go over the heading when scrolled up, over « Nouvelle catégorie » when scrolled down); a `useFrameCallback` (runs for ever); a layout that grows (never: ADR-0051).

### D3 — The curves glide by 6 %, and those of a header by 30 %

`useGlide` takes its share and its limit. For a tile, 0.06 and 52 points: the 52 points over a window of the mock-up. The drawing has the room: its middle is 200 units at least from its top edge (`CATEGORY_FRAME`, 400 high), the highest tile is 276 points, so 62 are free above it. Under 2 % (`library-tiles` D3) nobody saw it.

The header of a page is the first part of its list: its curves take 0.3 of the scroll, 120 points at most, and stop once it is out. They go down in a frame that begins 200 points above the header: what they uncover is above the window by then. iOS tells the place of the scroll 60 times a second, and draws it 120: a tremor may be seen on them more than on the tiles, five times slower. To look at.

### D4 — What of the header is left to iOS

On the mock-up the header folds, its title shrinks and fades, a small one comes. Here the title is the native one, which iOS folds and swaps itself (ADR-0057, `library-tiles` D4): drawing another would lose the bar, the back gesture and Dynamic Type. The line under the title does not fade: a finger can stop anywhere, and a text half gone is a text one cannot read.

### D5 — The library ends in the sea

`Shore`, last block of the shelves, drawn when `shelves.dives`, never while a text is searched (the shelves are not there).

- **Its place**: after the help line, last of all (« The library opens on its shelves », which gives the whole order, says so).
- **Three `Wave`s**, `far`, `middle`, `near`, 40, 70 and 112 points under its top, in the colours of the morning, `lookOf('morning')`, which are those of the mock-up. They are below their place by 160, 110 and 60 points when the sea comes in, and rise as it does: `rise`, from 0 to 1, is the part of the sea that is over the bottom of the window. No measure of the end of the page: the list has the bar of tabs and a margin below the sea, so that 1 is reached before the end.
- **The water goes on under it**: the frame of the waves is one window higher than the sea, out of the flow, and each wave fills it. It is under the glass of the tabs, and there when the end is pulled. A view of its own below would show a seam.
- **The mascot** (`diving`, 84 points high) is between the middle wave and the near one, 60 points under the top, and 120 lower when the sea comes in. It crosses the window from left to right and comes again: `driftOf`, a crossing in a quarter of the minute of `useAmbient`, so that it rests where it was when it began to move. Out of sight the movement is taken away, and it starts again from its first place, in sight; under another screen its crossing and its bobbing only stop, as a jump would be seen while that screen comes (its body goes back to its own shape, a point or two, as that of every mascot). Left then, it may rest near an edge, in part out of the window: accepted, a scroll puts it back. It goes up and down by 8 points as it swims. None at the accessibility text sizes.
- **When it moves**: `useAmbient({ covered })`, `covered` from the place of the sea on the UI thread (`useCrossed`, `useTold`). Not `scroll`: a category that unfolds above it would leave it with a wrong place (`useAmbient`, « Its limit »).
- **The text**, 36 points under the lines of the near wave, wherever they are (`WAVE.foot`, `waveUnit`: they grow with a window wider than 440 points), some 190 under the top on an iPhone: « 347 choses dorment là-dessous. », « 1 chose dort là-dessous. », `Title` of the size `heading`, `subheading` at the accessibility sizes, where « là-dessous. » would not hold on a line, ivory on the water; its number is `held` until it comes over the tabs, once a launch: the screen keeps it, whatever is searched. Then `Button`, `ground="dark"`, to `/dive`.
- With reduced motion, everything at its place, from the first image.

`Wave`, `waveUnit` and `lookOf` stay in `features/today/scene/`: « Plonger » already takes its water there. Moving them would cross two changes in progress for a path in an import.

### D6 — A drop of ink that is dark for a moment

Reanimated plays the curve of a CSS animation at each step, not once over all of them (seen for `settleOf`, `cards-that-open` D5). With `OUT` twice, the drop was whole at a third of its first step, then waited, dark, for the second. Now the first step is linear and ends at a quarter, 120 ms, where the mock-up is whole (115 ms); the second, `OUT` over 360 ms, only fades. Same two ends, same duration.

### D7 — The name of the back button

Seen on the simulator after `cards-that-open`: at the end of the opening of a category's page, by zoom or by push, the name of the back button goes for a quarter of a second. The note said that `react-native-screens` writes the whole bar again.

It does each time it is told anything: `updateProps` ends with `updateViewControllerIfNeeded`, which sets the back title, the appearances, the items and the search again (`RNSScreenStackHeaderConfig.mm:1344`, `:617`, `:891`, 4.31.0). So the question is who tells it something at that moment. Read and tried:

| Path | Finding |
| --- | --- |
| A prop of the header changed by the app | None. On the real routes, from the push to the end of the opening, through the answer of the copy, two changes of the height of the bar and the first scroll, the props of the native header are the same. A test holds it. |
| A child of the header added or removed | None after the first image. |
| The bar of the shelves, whose title is the name of the button | The app changes nothing of it meanwhile (same test), and `react-native-screens` would not write it: it writes the bar of the screen on top only (`updateViewControllerIfNeeded`, `:146`). |
| `react-native-screens` at the end of the transition | `didShowViewController` sends its event and asks for a layout; it does not write the bar (`RNSScreenStack.mm:1102`). |
| At the start | `willShowViewController` writes it once (`RNSScreenStack.mm:334`), with the style of the bar (`overrideUserInterfaceStyle`, `:669`), which on a category's page differs from the screen before. |

So the app writes nothing at the end, and what is left is iOS itself, which draws the button again as its glass changes from light to dark, or something only a device shows. It cannot be settled without a simulator, and nothing is changed on a guess. The pass on the simulator answers with two looks: does it blink on « À lire », whose bar keeps its style? Does it with the style of the bar left out (one line of `ListBar`)?

## What is not as on the mock-up

| Mock-up | Here | Why |
| --- | --- | --- |
| Every tile has its own delay, eight of them | five waits at most | a library can have forty categories |
| Columns as wide as a « 0 » | as wide as their digit | holes in the serif (D1) |
| The number of the sea starts from 100 | from 0 | the same rule as the others |
| The mascot of the sea never stops | a minute at most | the rule of every decoration (`useAmbient`) |
| Its scene stands on 430 points, button included | on what its text needs | the bar of tabs has water under it |
| The header folds and its title shrinks and fades | iOS folds its own | D4 |
| The curves grow by 10 % as the page opens | they do not | the page is grown by iOS, nothing follows it |
| The rows of a page rise one after the other | they are there | a page opened many times a day; nothing between the finger and the list |
| Tiles rise when first scrolled to | they do not | the same; and they already glide, spread and roll |
| A sea at the end of an opened category | none | the table of the places of the mascot does not have it |

## Risks / Trade-offs

- **Fluidity with many categories** → one derived number a block, and one style only for those in sight; the values out of sight do not change, and nothing is written. The spring is one brick, taken away by one line if the iPhone says so.
- **A number false for an instant** → short, once, read right by VoiceOver (D1).
- **A mascot left at rest near an edge** → D5.
- **A second way to « Plonger » on one screen** → the row says « du plus récent au plus ancien » to VoiceOver, the button its own name.
- **The sea under the glass of the tabs** → to look at on the simulator, in both themes.

## Seen on the simulator, at the end

By the session that asked for this change, which has the simulator: the list is in its report.

- **The numbers stayed cut** (« 00∪ » for 104), for good. The strip was in the flow of its window, whose height is known, one line: Yoga measures a child within such a height (`CalculateLayout.cpp:364`), so the strip was one line high, and its moves, parts of ten lines, ten times too short. It is out of the flow now, with no bottom, where its height is free (`AbsoluteLayout.cpp:382`). Not `height: '1000%'`: ten times a line rounded to a pixel is not ten lines at every text size. jest lays nothing out: a test holds the style.
- **A list sent somewhere is not thrown** (review): a search erased may bring the list back to its new end, then to its top, within 50 ms. A step of more than 200 points is no longer a speed; the blocks jumped by 7 to 13 points.
