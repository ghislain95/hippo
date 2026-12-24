# Design

## Context

The shelves are the header of one `FlatList` (`ItemList`), without any row until a search is typed. Their categories are drawn by `CategoryTree`, which « Ranger » and « Corriger » share. A list is a second screen of the same stack, with a native large title. The art direction gave the colours (`categoryFill`), the title font (`Title`), the curves (`InkPattern`) and the ink line (`InkLine`).

- **Folders touched**: `app/src/features/library/` (`shelves/`, `page/` new), `app/src/features/navigation/` and `app/src/features/today/scene/` (two hooks shared), `app/src/features/classification/tree/` (one pure function added, nothing changed for its other users), `app/src/ui/art/`, `app/src/ui/motion/`, `app/src/ui/theme/tokens.json`.
- **OpenAPI operations**: none. **Migration**: no. **Prompt or fiche schemas**: no. **New dependency**: no. **Native code**: none.
- **`user_id`, private items, budget**: no server path, no request and no AI call is touched. The counts come from the copy, as today.
- **Conventions**: `docs/dev/conventions-app.md` (« Interface », « Couleurs de catégorie », « Icône d'une catégorie », « Mouvement »), `docs/dev/testing.md`.
- **Blast radius** (`graphify affected`): `ItemList` has two callers, `ListScreen` and `ShelvesScreen`; `PageSummary` and `SubcategoryRow` one, `ListScreen`. `CategoryTree`, `ShelfRow` and `InkPattern` are not resolved by the graph; by `git grep`, `CategoryTree` serves the shelves, « Ranger » and « Corriger », so its contract does not change.

## Where each feature lives after

| Today | After |
| --- | --- |
| Sync line, resync notice, « À envoyer » | Same place, unchanged |
| Search in sight at the opening, leaving with the scroll; its results, « Filtrer », active filters, number, empty states | Unchanged; the shelves come back as they were |
| « À lire », « En cours », « Épinglés », « À trier », with their numbers | Unchanged, four side by side |
| « Tous les éléments »; « Liste de courses » (no number if never received, 0 if empty) | Unchanged, two rows |
| « Catégories », « Tout replier » (its room always kept), « Organiser » (two categories or more, off while a write waits) | Unchanged, above the tiles |
| A root: icon, name, number, arrow, « Proposée », « 2 proposées » | On its tile (D1); a row at the accessibility sizes |
| Touch a root with subcategories: it unfolds in place | Same; the panel comes under its line of tiles (D2) |
| « Tout <nom> », first of what is unfolded | First row of the panel |
| Subcategories, set in down to the fifth level, unfolding in turn | The same rows, in the panel |
| Touch a category without subcategory: its page | Same, from a tile or a row |
| Long press on a category: accept, edit, move, new subcategory, merge, delete; the AI's reason above | Same menu and same VoiceOver actions, on the tile |
| After « Déplacer vers… », the destination is unfolded | Same (`useUnfolded`) |
| State kept while the app runs, folded at each launch | Same (`useUnfolded`) |
| Empty categories, private items counted | Same |
| « Nouvelle catégorie », last | A row of its own under the last tiles |
| « Types », « Tags », « Nouveau type », badges, numbers, gestures | Unchanged |
| Help line of the long press | Unchanged |
| Pull to sync | Unchanged; on the header of a category, the wheel is in the colour written on it |
| Page: title, back button and its menu, search, « Capturer », « Filtrer » | Same native bar, over the colour of the header (D4) |
| Page: icon, path, number, « Tout » and the direct subcategories | In the header (D4); the subcategories under it at the accessibility sizes |
| Page: sync line, active filters, offline search notice, bands, rows, badges, empty states, going back to the top | Unchanged, under the header |
| Lists of a type, a tag, a shortcut, « Tous les éléments » | Unchanged |

**Touches to open a category of level n**: n − 1 to unfold, one to open, today and after. A whole category with subcategories: two (« Tout <nom> »), today and after.

## Decisions

### D1. Equal tiles, two by line, rows at the accessibility sizes

`CategoryTile` shows, from top to bottom: the icon and the badge; the name in `Title` (`body`, 22 points), no limit of lines; the number (« 13 éléments ») and the arrow. The whole tile is one button, with the label, the `testID` and the gestures of the row it replaces. As `ShelfRow`, it goes through `ContextMenu`, takes one flat style and keeps its pressed state itself.

- **Size**: `radius.card`; at least `sizes.categoryTile` (132) by two, `sizes.categoryTileWide` (96) alone on its line; `spacing.md` between tiles. The tiles of a line stretch to the highest.
- **Columns**: `columnsFor(width, fontScale)`, pure: two when `(width - 2 × 16 - 12) / 2 >= 142 × fontScale`, one otherwise, two at most.

  | Width | 1.0 | 1.118 | 1.235 | 1.353 |
  | --- | --- | --- | --- | --- |
  | 320 | 1 | 1 | 1 | 1 |
  | 375, 390, 393 | 2 | 2 | 1 | 1 |
  | 402, 420 | 2 | 2 | 2 | 1 |
  | 440 | 2 | 2 | 2 | 2 |

- **At the accessibility sizes** (`useAccessibilityTextSize`): today's code path, `CategoryTree` with `ShelfRow`, untouched.

*Discarded*: a size that tells the number. The numbers change each night: tiles would jump, and the order of the user (RG-132) would be hard to follow in a mosaic. *Discarded*: `numColumns` of `FlatList`; the shelves are the header of the results, and a second list would lose the large title (`conventions-app.md`, « Rayons et résultats »).

### D2. A tile unfolds under its line

`tileLines(rows, columns)`, pure, beside `shownRows`, cuts the shown rows in lines: `{ tiles: ShownCategory[]; panels: { root: ShownCategory; rows: ShownCategory[] }[] }[]`. A panel is a surface as wide as the shelves, with a border of 2 points in the mark of the category (`categoryColour`), holding « Tout <nom> », then the rows of `CategoryTree` at the depth they have today. The two bodies that `ShelvesContent` draws for a category today (its row and « Tout ») become two components, used by the panel and by the accessibility rows.

Nothing comes above what is touched, so it does not move and no scroll command is sent. The panel appears as rows do today, without animation; the arrow turns.

*Discarded*: a tile that always opens its page, with its subcategories as chips there. It changes RG-131, takes a page by level, and loses the unfolding Ghislain likes. *Discarded*: the unfolded tile taking the whole line, its neighbour pushed down: the touched tile would move.

### D3. The curves are drawn against the text, and glide by line

`InkPattern` draws at 0.34 in the colour it is given. On an item, that is the colour written on the surface, under an icon only. Here texts lie over the curves, so they take its opposite. Measured on the nine fills of the palette and on one at the limit outside it:

| Text on | Palette | Outside the palette |
| --- | --- | --- |
| The plain fill | 5.47 to 7.79 | 5.02 (4.54 at worst) |
| A curve in the colour of the text | 2.88 to 3.48 | 2.66 |
| A curve in its opposite, kept | 8.17 to 10.22 | 7.54 |

A curve has 1.3 to 1.5:1 on the fill: seen, never in the way. Against the page, a tile has 2.3:1 at least (ochre in light, orchid in dark): the edge of a tile carries no information, its name does.

- `categoryFill` also returns `curves`, that opposite.
- **Identity**: `patternOf('category-' + id, CATEGORY_FRAME)`. A second argument, `LARGEST` when absent, gives the frame to cover: 440 × 400 for a category, at scale 1 on a tile and 1.35 in a header. The items keep their present curves.
- **Highest tile** (estimated from the widths of the font): 60 characters at 402 points and 1.235, five to six lines, some 275 points. With the 24 points of the glide, some 300: covered by 400.
- **Highest header** (estimated): a path of four names of 50 characters at the largest standard text, some 320 points under the title. The curves go 540 points down from 200 above the content: 340.
- **Glide**: `useGlide(distance, line)` returns one style, shared by the tiles of a line: `translateY = 0.02 × clamp(distance - from, 0, bottom - from)`, 24 at most, `from` being where the line enters the screen, 0 for a line in sight at the top. The share is fixed (`app-motion`, « What follows the scroll moves with it »), the movement bounded, and constant once the line is out of sight. The place of a line comes from `onLayout`. With reduced motion, 0.

*Discarded*: a quiet zone without curves behind the texts, a mask to draw for each length of name. *Discarded*: curves at 0.10 in the colour of the text: barely seen, and 3.74:1 on a colour outside the palette.

### D4. The header of a page is under the native large title

The title stays the native large one: going back to the top, the search, the back button and VoiceOver keep working as they are, and the name is written once. Only what is behind it changes, for a category:

- `CategoryHeader`, first in the header of the list: the fill, which also goes one height of window above it, under the bar and over all that a pull uncovers. No height of bar is measured. Then `PageSummary` and `SubcategoryRow`, and `InkLine` last. Its curves start 200 points above the content, so that they pass under the title, and come out of the fill there: a long pull shows no cut.
- **The property of the bar**, learnt on Aujourd'hui (`today-scene` D5): wherever the page rests, for any colour and in both themes, the clock, the title and the icons are at 4.5:1 at least on what is under them. A finger can stop anywhere, so nothing that slides may be under them, and no colour may follow the scroll.
- **The bar** is transparent (`headerTransparent`, `scrollEdgeEffects: { top: 'hidden' }`), and a strip lies under it, over the list (`HeaderStrip`). It has the colour of the header from the start, where nobody sees it, then turns to the page by itself (`useTurn`, 200 ms) once the ink line has gone under it. Back up, it turns 8 points further. The strip is as high as the bar with its title folded, which is `useHeaderHeight()` but no more than 60 points under the status bar: higher, it would hide the curves under the large title; while a search is typed, iOS shows a shorter bar and the page starts right under it.
- **What is written on it** turns at the same threshold: title, back button, items, their glass (`headerUserInterfaceStyle`), status bar, text and caret of the search. React is told twice. The large title, only ever on the header, keeps its colour. `useSeen` moves from `SceneBar` to `features/navigation/`, and the threshold of the scene becomes `ui/motion/useCrossed`, shared.
- **The wheel of the pull** is in the colour written on the header, and over the content (`zIndex` of `RefreshControl`, which React Native gives to its layer): iOS puts it under, where the fill would hide it.
- **Chips**: `Chip` takes an optional `over: { fill, on }`, the surface that bears it. Chosen, it is filled with `on` and written in `fill`; otherwise outlined and written in `on`. Contrasts: 5.47 at least on the palette, 4.54 outside it.
- **Before the copy answers**: `ListScope` of a category gains `colour`, given by the shelves, so that the header has its colour at once. The copy's own replaces it as soon as it is read. The last name and the last colour are kept together.
- **Accessibility sizes**: no curves, and the chips under the header. Their wrapped rows have no limit of height, the curves have one.

*Discarded*: colours of the bar changed by React alone, without a strip, as first written here: between the header and the page, the rows and the ink line would slide under the clock and the icons, in one colour or the other. *Discarded*: `headerStyle.backgroundColor`: with a large title, iOS 26 then hides the title (`expo-router/build/react-navigation/native-stack/views/useHeaderConfigProps.js`). *Discarded*: the strip ended by the ink line, as on Aujourd'hui: the bar would keep the colour of the category down the whole list, or lose its line in one frame.

*Discarded*: the scene of `today-scene`, a transparent bar without large title and the name drawn by us. The search field of a page, `BackToTop` and its scenarios would all have to be redone. *Discarded*: `Link.AppleZoom` from the tile to the page: an alpha API, which its documentation advises against between two screens with a header, and every list opens by `openLibrary`, which first takes the stack back to the shelves.

A name too long for the bar is cut by iOS in the large title, as today; its tile and « Modifier… » give it whole, and VoiceOver reads it whole.

### D5. One scroll position

`ItemList` becomes an `Animated.FlatList` with an animated ref, read by `useScrollOffset` on the UI thread. An animated ref takes the scroll view of a list by `getScrollableNode` (`react-native-reanimated` 4.7.1, `src/hook/useAnimatedRefCommon.ts:32`). The JavaScript `onScroll` that `BackToTop` reads stays. It gives `distance`, counted from the top with the title unfolded and never below 0, to the glide (D3). The bar (D4) reads the position as iOS counts it, and where the header ends, which the header writes. Only the component that already follows the height of the bar knows that top; `ItemList` is not drawn again when it changes.

## Worst cases

| Case | What happens |
| --- | --- |
| No category | The heading and « Nouvelle catégorie » |
| 1 category | One tile as wide as the shelves |
| 40 roots | 20 lines, some 2,900 points; not virtualised, as the 40 rows of today; 4 textures shared |
| Name of 60 characters (the server stops at 50) | Whole, up to 6 lines; its neighbour as high |
| A word wider than a tile | iOS breaks it inside: from some 16 letters on 375 points, 14 at 1.118 |
| 5 levels and more | Rows of the panel; no further setting in after the fifth |
| 0, 9,999 items | « 0 élément », « 9999 éléments »: some 104 points out of 141 |
| « 12 proposées » on a narrow tile | The badge goes under the icon when both do not fit |
| 320 points wide | One column |
| Largest standard text | One column, two on 440 points |
| Accessibility sizes | Rows; header without curves, chips under it |
| Both themes | Same fills and same texts on them; only the page and the ink line change |
| Colour outside the palette | 4.54:1 at worst on the fill, more on a curve |

## Vocabulary

« Tuile » (`CategoryTile`) enters `docs/glossary.md`: the drawing of a root category on the shelves, not a synonym of category. The token `radius.tile` already names the rounded square of an icon; it keeps its name, and the tile uses `radius.card`.

## Decided alone

1. The unfolding in place stays, under the tiles; RG-131 keeps its meaning.
2. Equal tiles, in the order of the user.
3. Curves darker than the fill (lighter on the ochre), where the mock-up has them light: with light ones, the texts fail.
4. The items of a page stay in rows, not in the grid of covers of the mock-up.
5. The native large title stays on the page of a category; no zoom from the tile.
6. Shortcuts, but for their place when a name has no room (two by two, `shortcutColumns`), « Tous les éléments », « Liste de courses », types and tags are not redrawn; the tab bar does not shrink.
7. « Les derniers rangés », in the mock-up, is not added: it would be a new feature.
8. RG-131 gets a dated precision, in French, with this meaning: at the standard text sizes the roots are tiles in their colour, what a tile unfolds comes under its line, and, written with group 5, the page of a category opens on a header in its colour. No new rule number.

## Risks

- **The native bar over the fill** (D4) is proven by source and by tests, not by eye: the glass of the buttons, the folding title and the search field on a colour are **unverified**. If the bar fails as a whole, it keeps the colours of the page and the header starts under it.
- **The hint of the search stays under 4.5:1**, a known limit. iOS draws « Rechercher » in its own grey: by calculation 3.3:1 on the light page, as on every list today, 2.3:1 on the ochre, 2.4:1 on the palest fill, 2.8:1 on the orange, 3.4:1 on the blue. No prop corrects it everywhere: `hintTextColor` is not read on iOS, and `barTintColor`, which fills the field, must go the other way by colour. On the ochre the hint is dark: a darker field takes it down to 1.85:1 or less, and even a white one gives no more than 3.4:1. What is typed and the caret have the colour of the title and of the back button.
- **`today-scene`** is merged into this branch, not yet into `main`: it goes first.
- **Two tiles side by side**: what the left one unfolds is read after the right one, by eye and by VoiceOver. The coloured edge and « Tout <nom> » say whose it is.
- **Longer shelves**: with ten roots, 720 points instead of 520. Types and tags are further down.
- **Battery**: nothing moves without a finger; the glide computes one style by line while it scrolls, and writes only those in sight. No image is made at run time.
- **Tests**: some 55 of `ShelvesScreen.test.tsx` read rows. The tile keeps their `testID`, role and label; those on the order, the room of the arrow and the setting in change with their scenarios.
- **`Animated.FlatList`** wraps each row in a view of Reanimated's (`src/component/FlatList.tsx`): the search results must scroll as before.

## To check on a device

One grouped check, simulator iPhone 18 Pro, light and dark: the tiles at three text sizes; an unfolded panel; the long press (shape of the lifted tile); the glide; the page of an orange and of an ochre category, at its top, pulled (the wheel over the curves), halfway, past its header, searched, back to the top; the hint of the search on the ochre; the status bar when going back.

Seen on 24 December 2026, simulator iPhone 18 Pro, development build, fictitious items: the tiles at the default, the largest standard and an accessibility size, light and dark; an unfolded panel; the page of an ochre category at its top and scrolled past its header, light and dark; a search without result. One defect found and corrected: coming back from an accessibility size, two of the four shortcuts were off the screen (it was so before this change). Not seen: the lifted tile of a long press, the page pulled down, an orange page, a phone of 375 points, VoiceOver, a real iPhone.
