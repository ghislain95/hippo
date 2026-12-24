# Design

## Context

- « Tous les éléments » (`features/library/useList.ts`) reads 50 rows, then 50 more at each end of the list, the pinned items first, cut in bands by date (`bands.ts`). A month is reached by scrolling all that came since.
- `forgottenItem` (`features/offline/queries.ts`, RG-151) draws an item for the day by the lowest hash of the date and the id: nothing is stored, and the draw is the same on every iPhone.
- `today-scene` brings what this screen reuses: `ON_PICTURE`, `INK` and `INK_FADE` (`ui/onPicture.ts`), `CoverCard`, `ZoomLink`, `useTurn`, `useAmbient`, `useSeen`; `library-tiles`, `useFollowedList` and the shelves as they are now; `capture-and-states`, `StateMessage` with its text and the list of the places of the mascot.

**Touched**: `app/src/features/library/` (`dive/` new, `bands.ts`, `scope.ts`, `openLibrary.ts`, `shelves/`), `app/src/features/covers/` (`WrittenCover`, out of `CoverCard`), `app/src/features/offline/queries.ts`, `app/src/ui/` (`headerIcon.ts`, `motion/`, `art/`), `app/src/app/(tabs)/(library)/dive.tsx`, `app/art/`. **No change** to `api/openapi.yaml`, the backend, the schema of the copy, a prompt or a fiche schema.

**`user_id`, private items, budget**: no request to the server is added; the copy holds one user (RG-90, RG-97). A private item is drawn and shown from the copy; nothing goes to the AI (RG-12). The scenario « A private item is shown with its lock and stays on the iPhone » checks the requests received by the fake server.

## What the screen brings

| | « Tous les éléments » | « Plonger » |
| --- | --- | --- |
| Is for | finding what one looks for | coming across what one no longer thinks of |
| Two years, 2,000 items | 2,000 rows, 40 reads | 24 stops, 22 screens, one read |
| Order | the pinned first, then by date | by date alone |
| A given month | scrolled to | one choice in a menu |
| An item | a row, a cover of 44 points | a cover with its title on it |
| What has no fiche | listed | counted; seen in « Tout voir » |
| Tomorrow | the same | three others by month |

The value is in three things: a month in one gesture, a cover one recognises, another draw each day. The water, the line and the mascot say how deep one is; they carry no information alone.

## What is cut

| In the mock-up | Here | Why |
| --- | --- | --- |
| Every item, one card after the other | three by period, and « Tout voir » | 2,000 cards of 208 points are 488 screens; nobody reaches last year |
| A gauge floating over the page | the title of the bar | it says the same thing, over the cards |
| « L'été dernier », « Il y a un an » | « Août », « Décembre 2025 » | one vocabulary with the lists; two summers would be called the same |
| The line drawn as one scrolls, the mascot leaning by its slope | the line is there; the mascot turns to its side | a path drawn at each frame costs battery for nothing one needs |
| The page opening as a growing disc, the tab bar hidden | an ordinary push, the tabs stay | a movement of its own for each opening, and no way out in sight |
| « Le premier jour de Hippo » | « Ton plus ancien élément date du … » | false as soon as that item is deleted |

Kept: the covers left and right, the line behind them, the light, the mascot asleep at the bottom. They cost nothing once every stop has a shape known in advance (D2).

## Decisions

### D1 — A stop is a band, and shows three items

`stopsOf(rows, now)` groups the items by `bandKeyOf`, the pin ignored. One read, whatever the size of the library:

```ts
// features/offline/queries.ts
type DatedItem = { id: string; createdMs: number; hasFiche: boolean };
function datedItems(db: CacheExecutor): Promise<DatedItem[]>;          // every item, no summary
function entriesById(db: CacheExecutor, ids: readonly string[]): Promise<LibraryEntry[]>;
function rankOn(now: number, id: string): number;                      // the hash of `forgottenItem`

// features/library/dive/stops.ts, pure
type DiveStop = { key: string; title: string; period: Period; count: number; monthsAgo: number; shown: string[] };
function stopsOf(items: readonly DatedItem[], now: number): DiveStop[];
```

The three of a stop are the lowest ranks of the day among its items with a fiche, then put newest first. The rank does not look at the reading status: opening an item changes nothing, so the card is there to come back to, and no state is kept. Three by month make 72 entries for two years, 360 for ten: they are read whole, and the list never waits for the copy.

At midnight the draw changes under an open screen, as the bands of a list do (`useNow`). Accepted.

*Discarded*: the items to read first: opening one would take it out of the screen under the finger, and the read ones would never come up in a full month (question 2). A draw at each opening: the item seen this morning could not be found again tonight. Items by period read as one scrolls: blanks, for 360 rows at most.

### D2 — Shapes known in advance

At the standard text sizes every height is a function of the text size `s` (`useWindowDimensions().fontScale`, 1 to 1.353), so that the list, the line and the mascot need no measure:

| Part | Height |
| --- | --- |
| Heading: 24, the title (26 points, one line), 4, the number, 16 | 44 + 48 s |
| Card, 66 % of the width between the margins | 112 + 76 s |
| Between two cards | 20 |
| « Tout voir », when it is there: 12, then the button | 12 + max(44, 24 + 20 s) |
| End of the stop | 24 |

Three cards and their button: 776 points at `s` = 1, 880 at 1.353. The longest title, « Plus tôt en septembre », is 255 points wide at 1.353, on 288 at least; its last letter meets the line on an iPhone 320 points wide only, where the line passes under it. A card holds three lines of title at any of these sizes: 22 + 92 s, for 112 + 76 s.

`placesOf(stops, window, fontScale, bar)` gives the place of each stop and the knots of the line. It is pure, and read by `getItemLayout`, the line, the light, the mascot and the title of the bar: they cannot disagree.

The list is an `Animated.FlatList`, one row by stop, `initialNumToRender` 2, `windowSize` 7: some 21 cards drawn at once. The first rows are never unmounted, for the way back to the top (`@react-native/virtualized-lists/Lists/VirtualizedListProps.js:101-106`). A stop not drawn yet in a fast throw is water, not a white hole.

**Margins of its own**: the water and the mascot are under the list, which is therefore not the first view of its screen. The convention is that iOS sets the margins of the first scroll view; here `contentInsetAdjustmentBehavior="never"`, and the content starts at `useHeaderHeight()` and ends above the tab bar. The top is then 0. The height of the bar is a guess at the very first frame (some 15 points short, `useFollowedScroll`): to look at on a device.

### D3 — The card

`WrittenCover` comes out of `CoverCard` (`features/today/`): the picture, its fade, its ink and what is written on it. `CoverCard` keeps its foot and its sizes; its tests do not change. `DiveCard` is a `WrittenCover` without a foot: « Architecture · À lire » (the category gives way first, never the status), the pin and the lock in ivory, the title in the title font, three lines.

It opens by `ZoomLink`, as « Reprendre la lecture »: the card is still there when the fiche closes. **No long-press menu**: it is that of « À lire » (RG-137), and the fiche one touch away has every action. The menu and the zoom can share one link in this version (`withAppleZoom`, `expo-router/build/link/elements.d.ts:250-259`), but no screen has tried it, and the zoom is alpha.

### D4 — A period

```ts
// features/library/bands.ts
type Period = { from: number; before: number | null };   // capture dates, in ms; `before` excluded
function periodOf(key: string, ms: number, now: number): Period;
// features/library/scope.ts
| { kind: 'period'; title: string; from: number; before: number | null }
// features/offline/queries.ts, ItemFilters
capturedFrom?: number; capturedBefore?: number;
```

The week wins over the month, as in `bandKeyOf`: « Novembre » ends where the week of 30 November starts. « Cette semaine » has no end: a date in the future is in it. The number of a stop and its list are then the same set, which a test compares at each kind of period. `offeredBy` leaves nothing out.

`openLibrary` takes the tab back to the shelves before it opens a list: the way back to « Plonger » would be lost. It gains `openLibrary(scope, { over: true })`, for this caller alone, which leaves the stack as it is. The stack is then four screens at most: shelves, « Plonger », list, fiche.

### D5 — Going to a period, and back up

`headerMenu` takes an icon (`calendar`), a colour and groups. The bar items of iOS hold submenus (`expo-router/build/react-navigation/native-stack/types.d.ts:1030-1078`): « La surface », the periods of the current year, then a submenu by earlier year. Fourteen lines at most and one by earlier year, where a flat list would be 120 lines after ten years. No menu for one stop.

`scrollToIndex`, animated but with reduced motion. With `getItemLayout`, it is exact for a stop never drawn; without, it calls `onScrollToIndexFailed` (`VirtualizedList.js:154-205`), see D8.

Back up: « La surface », « Remonter à la surface » at the bottom, the status bar. Out: the back button or the swipe from the edge, and the tab Bibliothèque, which goes back to the shelves.

*Discarded*: a sheet of periods, as « Sommaire »: a route and a channel back to the screen, for what a native menu does. A scrubber along the edge: a gesture to learn, that VoiceOver does not have.

### D6 — The light

Two flat colours, one over the other: the sea of the surface, and the night (`#14191F`) whose **opacity** alone follows the scroll. The rule « only `transform` and `opacity` move » (ADR-0051) holds, on the UI thread, with one style for the page and for the strip under the bar.

`darknessOf(monthsAgo) = m / (m + 7)`: half dark at seven months, never quite dark, and each month still darker than the one before after ten years. The bottom is 1. Between two stops, by the distance.

| Months | 0 | 1 | 6 | 12 | 24 | 60 | Bottom |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Light theme | `#2F6F6D` | `#2C6463` | `#234749` | `#1E393C` | `#1A2C31` | `#172227` | `#14191F` |
| Ivory on it | 5.2 | 6.0 | 9.1 | 11.0 | 13.0 | 14.5 | 15.8 |
| Dark theme | `#224748` | `#204143` | `#1C3235` | `#192A2E` | `#172328` | `#151E23` | `#14191F` |
| Ivory on it | 9.1 | 9.9 | 12.1 | 13.3 | 14.4 | 15.1 | 15.8 |

**A finger can stop anywhere**: the water only darkens, from a colour where ivory is already at 5.2:1. So the titles, the clock and the buttons are ivory for the whole screen, and nothing has to turn on the way. The strip under the bar is the same water, opaque: a cover slides under it, never under the clock. The bar changes one thing only, its title, told to React when a title of stop passes under it.

Cards never stand on the water with their text: it is on its own ink (`INK`, 5.6:1 on a white picture).

*Discarded*: colours interpolated between the moments of the day, as first imagined: a colour written at each frame, five values to keep in step, for the same picture. A darkness by the share of the page: a library of three weeks would show the night of a whole life.

### D7 — The line and the mascot

A card is on the left, then on the right; each stop starts on the left. The line passes in the middle of the free room beside each card, and is back on the right at the end of each stop, away from the titles.

```ts
// ui/art/DiveLine.tsx, ui/motion/useAlongLine.ts
const crossing = (t: number) => 3 * t ** 2 - 2 * t ** 3;   // across, for a share `t` of the way down
type Knot = { y: number; x: number };
function useAlongLine(distance: ScrollDistance, knots: readonly Knot[], at: number): AnimatedStyle;
```

Straight parts are a view 2.5 points wide; a crossing is one drawing (`app/art/dive-line.svg`, a mask, by `make art`), mirrored and stretched, ivory at 45 %. The drawing and `crossing` are the same curve, compared on the image by a test, as `sea.test.js` does for the waves. The pieces of a stop are inside its own row.

The mascot stays at one height, that of the middle of the first card when the screen is at its top: on opening, it is whole, beside the first cover. It is under the list, so it passes behind the cards. Only `translateX` follows the scroll; it turns to the other side in 200 ms (`turn`) when the line changes direction, from a threshold. It is 104 points wide, in a free room of 114 on 320 points, 139 on 393, 155 on 440. Going back up, it follows the line without turning over.

The bottom is laid out as a stop: its texts on the left, the end of the line on the right. Its height is such that, at the very end, the sleeping mascot is where the diving one is. The one gives way to the other by `useTurn`, 40 points before the end: a finger that stops there leaves one mascot, not two. One `useAmbient` for the screen, `covered` until then: the sleeper breathes for a minute at most, and nothing else ever moves by itself.

*Discarded*: a line of its own for each library: to measure, and to draw. Curves over the whole water, a parallax in each cover: 21 more views to move, for no more depth than the mascot passing behind the cards.

### D8 — Reduced motion, large texts, VoiceOver

- **Reduced motion**: the light still falls, as it moves nothing; the diving mascot is not drawn, the sleeping one is there from the start; jumps are at once.
- **Accessibility sizes** (`useAccessibilityTextSize`): heights are free, so no `getItemLayout`, and none of what is computed from it: the water of the surface, the title « Plonger », cards without picture, as `CoverCard` already does. A jump to a stop never drawn goes first to an estimate (`averageItemLength`), then to its place once it is drawn.
- **VoiceOver**: the order of the views is the order of time. The heading carries its number; « Tout voir » names its period. After a jump, the next element is the title of the stop: the focus is not moved by hand.

### D9 — The way in, and an empty library

A `ShelfRow` between « Tous les éléments » and « Liste de courses »: « Plonger dans ta mémoire », `water.waves`, no number; VoiceOver adds « du plus récent au plus ancien ». Present once an item has a fiche. It stays on the shelves while a list is read: a row, not a banner, since it will be seen every day.

| Library | What one sees |
| --- | --- |
| No fiche yet | no row; by a link, « Rien au fond pour l'instant. » |
| First day | « Cette semaine », three covers, the bottom |
| Three weeks | two or three stops, then the bottom: 3 screens, from the green of the surface to the night |
| Two years | 24 stops, 22 screens, the menu by year |

A young library is a short dive, and the screen does not pretend otherwise.

## Worst cases

| Case | What happens |
| --- | --- |
| Ten years, 120 stops, 360 cards | 109 screens; the menu reaches any month in two touches; 21 cards drawn at once |
| Two years without a capture | no stop for them; the water darkens at once between the two |
| A month with one card, or two | the line stays right, or comes back to the right behind the second card |
| A title of 120 characters | three lines on the card, whole for VoiceOver and in the fiche |
| An item deleted, or a sync, while the screen is open | the copy answers again; one card may change, and a new stop at the top pushes the others down |
| A cover that does not load, or offline | the ink pattern of the item, as everywhere (RG-147) |
| A date in the future | « Cette semaine » |
| A trip across time zones | the months of the phone, as in the lists |

## Vocabulary

New in `docs/glossary.md`: **Plonger** (`DiveScreen`, route `dive`, `features/library/dive/`), **Palier** (`DiveStop`: a band of « Plonger », with its three items; not a **tranche**, which holds them all), **Période** (`Period`: from one capture date to another). `useDive` (`ui/motion/`) stays the dive of the mascot in the scene of Aujourd'hui, and is not used here.

## Decided alone

- The bands of the lists as stops, « Cette semaine » included, rather than bare months: with bare months, a young library would have one stop.
- The number of a stop counts everything captured, not what has a fiche: it is the number of its list.
- Zoom, no menu, on a card. No « Capturer » nor « Réglages » in the bar: the menu of periods is alone.
- No way in from Aujourd'hui: « Remonté à la surface » already does that part, one item a day.
- The row has one line, as its neighbours; « Du plus récent au plus ancien » is said to VoiceOver.
- « Le fond de ta mémoire » in the place of « Le premier jour de Hippo ».
- The words « La surface », « Remonter à la surface », « Rien au fond pour l'instant. ».

## Risks

- **RG-152 is not decided.** Answer B to question 1 changes D1, D2 and the reads by window: the design is then to be written again. Answer B to question 2 changes one line of `stopsOf`, and needs the draw to be held while the screen is open.
- **`json_extract` on 2,000 rows** (`datedItems`), as `forgottenItem` does on the items to read: the time on an iPhone is unverified. If it is felt, the fiche becomes a column of the copy, which is another change.
- **A list that is not the first view of its screen**: the height of the bar and the back swipe are unverified on a device.
- **Three changes to merge before**: nothing here is coded on bricks that may still move. Tasks 1.1 and 1.2 bring them.

## To check on a device

One grouped check, on the simulator, with a fake library of two years: the first frame (bar, strip, first card), a hard throw from the top to the bottom and back, a jump to the oldest month and back, the mascot turning and falling asleep, a finger stopped at five depths in both themes, a fiche opened by zoom and closed at the tenth stop, 320 points wide, the largest standard text and an accessibility one, VoiceOver by headings, reduced motion.
