# Proposal

Backlog: E10-06 (epic « Refonte visuelle »).

Rules: RG-06, RG-11, RG-50, RG-51, RG-53, RG-56, RG-57, RG-59, RG-72, RG-73, RG-74, RG-96, RG-109, RG-130, RG-132, RG-147, none of which changes; RG-131, made precise on how the roots and the page of a category look · ADRs: ADR-0018, ADR-0035, ADR-0036, ADR-0051, ADR-0056. No new ADR.

## Why

The library is where everything filed is found again, and it is a list of grey rows. Ghislain wants it alive: the categories in tiles, in their colours, with the ink curves of the art direction. He gave his go for the whole redesign on 22 December 2026. He also likes to see the subcategories unfold in place: that stays.

## What Changes

- **The root categories are tiles**, two by two, in the colour of the category, with its own ink curves, its icon, its name in the title font, its number of items, and « 2 proposées » when it hides some. All the tiles of a row have the same size; the size never tells the number.
- **A tile with subcategories unfolds in place**: they come right under its row, « Tout <name> » first, and unfold further as today, at any depth. A tile without subcategory opens its page. Nothing takes one more touch than today.
- **One column** when the iPhone is narrow or the text larger; at the accessibility text sizes, the rows of today.
- **The shortcuts stand two by two** where a name would be cut in the middle of the word, as « Épinglés » is today on an iPhone 375 points wide with the text at its largest standard size.
- **The curves glide a little** with the scroll, and only with it; not with reduced motion.
- **The page of a category opens on a header in its colour**: its title, its icon, its path, its number and its subcategories, ended by the ink line. Its items stay in rows, under their bands.
- Everything else on the shelves keeps its place, its order, its words and its gestures. The table of `design.md` follows each feature.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `library-shelves`: the roots in tiles, where what they unfold is shown, the glide of the curves, the shortcuts two by two when a name has no room.
- `library`: the header of the page of a category.
- `category-arrangement`: the order of the shelves in tiles, where what two roots unfold comes under their line.
- `ink-drawings`: the pattern of a category.
- `app-shell`: the icon of a category on its tile and its header; the title font on a tile.

## Non-goals

- « Plonger » (E10-09), and a row of the last items filed, which the app does not have today.
- The items of a page in a grid of covers: the bands, badges and marks of the rows would be lost.
- A tile sized by its number of items: the numbers change every night, and the tiles would jump.
- The tile growing into the page, a tab bar that shrinks, new shortcuts, a new placeholder for the search.
- « Ranger », « Corriger », « Organiser », « Filtrer » and the other lists: they keep their rows.

## Impact

- **AI cost, private items, persisted data, API contract, prompt and fiche schemas**: none. Everything is read from the copy on the iPhone; a private item is counted as today, and nothing is sent.
- **Dependencies**: none, npm or native.
- **What changes for the user beyond the look**: the categories take more height (two roots in 144 points instead of 104), so types and tags are further down; with two tiles side by side, what the left one unfolds comes after the right one.
- **Order of merges**: the page of a category reuses bricks of `today-scene`, which must be merged before group 5. Groups 1 to 4 do not need it.
- **Missing rules**: none.
- **User QA: yes**, by daily use.
