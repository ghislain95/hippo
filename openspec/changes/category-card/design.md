# Design

## Context

App only: `app/src/features/classification/` (`card/`, `sheet/`, `tree/`), `app/src/features/library/` (`shelves/`, `page/`), `app/src/ui/` (one overlay, one brick for a row that makes room, two entries in `movements`), `app/src/app/` (routes). No Go package, no operation of `api/openapi.yaml`, no migration, no prompt nor fiche schema. The mock-up is « Trier sans se bloquer » (28 December 2026), variants `a`, kept out of the repository.

What exists and is reused: `shownRows`, `ItemCategoryRow`, `useUnfolded`, the pure functions of `categoryChanges.ts` (`changedMembers`, `creationBody`, `placeChoices`, `nameError`), `found`, `withCreated`, `rootColour`, `categoryFill`, `ColourSwatches`, `IconPicker`, `useSheetWrite`, `useLeaving`, `ChoiceSegment`, `FloatingBar`, `headerMenu`.

`user_id` and the budget: no new server path nor AI call. The private item: see D8.

## Decisions

### D1 — One card, two routes, no third

`CategoryCard` (`features/classification/card/`) is the content of `category/new` and `category/[id]`, sheets of the whole height (`sheetAllowedDetents: [1]`). `move/[id]` is removed.

| Way in | Route | Opens on |
| --- | --- | --- |
| « Nouvelle catégorie » | `category/new` | « Où la mettre », « Premier niveau » |
| « Nouvelle sous-catégorie » | `category/new?parent=` | « Où la mettre » |
| « Modifier… » | `category/[id]` | « Couleur et icône » |
| « Déplacer vers… » | `category/[id]?tab=place` | « Où la mettre » |
| « Ranger », « Corriger » | `category/new?name=&parent=&item=` | « Où la mettre » |

From « Ranger » the card is a route **over** the sheet (precedent: settings, then the side of the gesture). The sheet stays mounted: its draft, its search, its scroll and what is unfolded are kept without any code.

A route has no result: the card tells by an event, `createdEvents`, on the pattern of `filedEvents`, with the category the server answered, the `item` it was opened for, and whether the card was still shown. The shelves hear it too, for a card opened from anywhere else (D11). The sheet of that item adds the category to its tree always, and makes it the main one only if the card was still shown. When the sheet is gone too, `existsNow` says it, as today. Opened from an item, the card says nothing else: the sheet shows the category.

*Rejected*: a view inside « Ranger », as `PlaceView` is today. The card would need a second bar, a second way back and a draft in a draft; pulling it down would close both.

### D2 — One state, one pure view

`cardState.ts` is a reducer over `{ fields, tab, search, placeTouched }`; `cardView(state, tree, opened)` gives all that is drawn but the rows: path, colour, icon, message, button. The rows come from `cardRows(places, parentId, search)`, apart, so that a letter typed in the name does not make them again. No component derives any of it, and all are tested without rendering.

- **`opened`** is what the fields were at the first fresh read (creation: what the route gave). It is the reference of `changedMembers`: only what changed is sent. The tree is live, and the place is compared with the parent the copy has now, not with the one of the opening: a category moved elsewhere meanwhile is not moved back by a rename.
- **The place** follows the copy until it is touched. When the one chosen is no longer in `placeChoices`, gone or become a descendant, there is none: « Choisis où la mettre ». Never the first level in silence.
- **A place touched back** to the one the copy gives follows the copy again. A refusal is about a name and a place: it holds while they are those of the card, whatever a sync brings.
- **The name taken** is looked for among the sisters at the place chosen (`isNameTaken`). In edition, only once the name or the place changed: two sisters of the same name may exist from before, and must be editable.
- **The card never chooses another place.** `useCreation` does today (`tried`): after a lost answer, the sync brings the category, the place moves on, and the next press creates a second one. The card says « existe déjà ici » instead.

### D3 — The tree

`CategoryTree` draws every row; that is right for « Ranger », folded, and wrong for hundreds of rows unfolded. The mapping of one `ShownCategory` to a row moves out of it, and both use it. The card gives it to a `FlatList` with rows in `memo` and stable handlers. `shownRows` is called with everything unfolded; no folding in the card. `placeChoices` leaves out the category and its descendants.

- **The row of the category** stands right under the place chosen, one step in. Its final place among its sisters is that of RG-132, which the card does not claim to show.
- **Typing a name** changes the header and that row only: the rows get neither the name nor the state, and the row of the category reads its own in a context. Counted by a test with 300 categories.
- **The slide**: the list is laid out at once in its new order, and the rows between the old and the new place go from where they were by `translateY` (ADR-0051), 420 ms for the category, 300 ms for the others. Only mounted rows; a distance longer than the window is cut to it. No layout animation. The category goes over the rows it passes (`zIndex` on its cell). Its pace is `sheet`, the one of the others `makeWay`, new in `movements`. A search and a sync make nothing slide. While rows slide, the surface is drawn under them, or the holes would show the page.
- **After a touch**, the category may come under the button or the keyboard, or the row touched under the head: the list goes just far enough, or back, for both to be seen (`moveToShow`), computed from that row before the move, not measured during it. A place touched before the end of a slide adds what was left of it to the next one.
- **At the opening**, the list goes to the category without a movement. Names wrap, so heights are not known before the layout: `scrollToIndex` needs `onScrollToIndexFailed` or `getItemLayout` (`app/node_modules/@react-native/virtualized-lists/Lists/VirtualizedList.d.ts:235`). An estimate, then the exact place once the row is there. Where all scrolls (D7), the card of a new category stays at its top: its name would leave the window.
- **The search** uses `found`: a flat list, the path under each name, the place chosen first, and « Aucune catégorie de ce nom. » when nothing has this name, the place chosen included. Its icons follow `app-shell`, as in « Ranger »: a root's in its square, a subcategory's bare. After a choice the field hears nothing until it is typed in again (`useSettledField`): as the keyboard closes, iOS tells once more the word it was correcting. The row of the category stays under the place chosen, as in the mock-up: the header leaves the room for it (D7).

« Organiser » moves a category in its draft, at a touch, without the card: it keeps `PlaceList`, that becomes its own and goes to `arrange/`, with its words « Tout en haut, sans parent ».

### D4 — The header

Filled by `categoryFill`, with the curves of the category. **Everything on it is written in `on`**, which has 4.5:1 on every fill in both themes: path, name, placeholders, description, refusals. Not in the red of errors nor in a muted text: a refusal is told by its icon and its words. The native bar is transparent over it, with « Annuler » and the title; `HeaderButton` gets a colour, which it keeps when disabled: a muted one would not be readable there, so it only loses its weight. A new category has the curves of the pattern 0, its id being unknown.

« L'IA lit le nom et la description pour ranger. » is in the header, under the description: in sight on both tabs until the category is sent (RG-52). Without network, the sentence and, for a proposal, who proposed it and what accepts it, are on one line of notice under the tabs, so that the header does not change its height.

### D5 — Colour and icon

A root has no one to inherit from: `rootColour` gives the palette colour the fewest roots show, taken once at the opening. It is shown and **sent**; today the library sends none and the server puts the default blue (RG-59). Its icon stays the folder when none is chosen (RG-130). Under a parent, nothing is sent: colour and icon are inherited, and follow the place. One chosen is kept through the places.

« Comme X » names the parent directly above and stands at the end of the title « Couleur » or « Icône ». Grids of five and six columns, fewer at the large sizes, never sideways.

### D6 — The button

| State, first that holds | Reads | Press |
| --- | --- | --- |
| a write waits | « Envoi au serveur… » | nothing |
| name blank | « Donne-lui un nom » | cursor in the name |
| name or description too long | « Créer « X » » or « Enregistrer », disabled | nothing |
| no place | « Choisis où la mettre » | shows the tree |
| name taken there | « « X » existe déjà ici » | cursor in the name |
| nothing changed (edition) | « Enregistrer », disabled | nothing |
| otherwise | « Créer « X » » or « Enregistrer » | writes |

The return key closes the keyboard, and never writes. After a `409` the same words come, with the sentence under the name. A failure keeps the card and all it holds; `404` in edition closes it. A name of 50 characters goes to a second line in the button, never cut.

A move writes here, no longer at the touch. The consequences: it can be given up, « Abandonner tes changements ? » is asked, and one `PATCH` can hold a new name and a new place. `announceMoved` still unfolds the shelves.

### D7 — Small windows, large texts, VoiceOver

Header and tabs are fixed over the list. On a window lower than 700 points and at the accessibility sizes they are the header of the list, and all scrolls. The mode depends on the height of the window and on the text size, **never on the keyboard**: changing it while one types would mount the field again and close the keyboard.

A tall header, a proposal with a long description, would leave nothing under a keyboard. While the field of the places is typed in, the tabs and the list, on the colour of the page, go up **over** the header to the bar, by `MakesWay`, and the notice leaves. The header does not move: under the native bar its fields were veiled by iOS, and stayed blurred once back (seen on the simulator). Covered, it is neither read nor touched. Nothing is mounted again. Where all scrolls, the field goes to the top of what is seen instead. At the accessibility sizes the button goes to the bar, as in « Ranger » today; it has no room there for what is missing, which is written under the name instead.

VoiceOver: tabs of `ChoiceSegment`; each place with its path, and its selected state; the category as a row that is read but not pressed; the new place announced after a touch, the focus not moved.

### D8 — « Ranger » and « Corriger »

- **The row**: name, then the fold arrow, then the plus at the very end, 44 points each. The room of the arrow is kept when there is none, so that the plus are in one column. The main row reads « Principale » there.
- **The chips** are in the fixed head, and leave while something is typed. Each is 34 points high, a line every 44; the cross keeps 44 by 44 points, over the end of the name, which is no button. When they take one more line, the list is scrolled by as much, at once: a second touch lands on the row aimed at. The head is measured in a layout effect, before iOS draws it; the list is not moved when it is another one, after a search or another kind, but then shows again the category chosen in what was found. The main category keeps « Retirer » among the actions of VoiceOver. At the accessibility sizes « Principale » is under the name, the end of the row being too narrow.
- **`useCreation` keeps the types only**; the block « Où la mettre ? » and its places go (`Where`, `PlaceChips`, `PlaceView`, `placesOffered`, `freePlaces`, `placesShown`).
- **Private item**: the card gets the typed name, a parent and the id of the item, used to filter the event and never sent. A test reads the whole body of the creation made from a private item.

### D9 — The library

The plus is always in the heading; « Organiser » from two categories, as today. « Tout replier » leaves the heading, where it kept an invisible room, for the line under the categories. Pressed, what is above it shrinks: the heading is brought back in sight if it had left it, at once, otherwise nothing scrolls.

The menu ⋯ of the page is a `headerMenu` fed by `categoryActions`, the function of the long press: neither can lose a gesture the other has. It reads the tree of the shelves, there before the page opens, so that the native bar is written once. The page follows the copy; it closes when its category is deleted or merged from its own menu, not when the copy loses it.

### D10 — Shown before the copy holds it

The shelves wait for the sync today, and a header cannot land on a tile that is not there. They keep the category the server answered and draw it by `withCreated`, as « Ranger » does. Its menu is the one it will have, greyed until the copy holds it: iOS has no way to open none on a link that has one (`LinkPreviewNativeView.swift` always answers a configuration), and an empty one would open. Its link and the native lines of its menu are then the same from the start, and nothing around its tile is mounted while the header lands on it. It is no more drawn from there once the reading a screen shows has it. It is forgotten when a sync begun after the creation has ended and the copy is without it, then or later: it was deleted. Not as soon as the copy has it: seen on the simulator, a screen is told that nothing is awaited some 50 ms before it is told of the new reading, and the tile went for two frames. In memory only: `awaitedCategories`, in the query cache, since the card reads it too, so that a second category can be created under the first before any sync.

### D11 — The landing, last and on its own

The card closes; a copy of its header, colour, curves and icon, goes from where it was to the tile or the row in 560 ms: it starts and ends gently (the curve of `flood`), and fades in the last 80 ms, when 98 % of the way is done. `transform` and `opacity` only, one new entry in `ui/motion/movements.ts`. It must be over two native sheets: `FullWindowOverlay` of react-native-screens 4.31.0 adds its container to the window (`app/node_modules/react-native-screens/ios/RNSFullWindowOverlay.mm`, `maybeShow`). It is modal for VoiceOver by default: `unstable_accessibilityContainerViewIsModal={false}`, and `pointerEvents="none"`.

**Spike, on the simulator (iPhone 18 Pro, 2026-12-28, not kept)**: it works, with one correction.

- A `FullWindowOverlay` mounted once at the root is drawn over « Ranger » and over the card on top of it, and VoiceOver's tree still reads the sheet below it.
- Inside a sheet, `getBoundingClientRect()` and `measureInWindow` both answer from the top of the **sheet**, not of the window: 0 for a header drawn 62 points down.
- The missing part is the height of the window less the height of the sheet, which is the height its ancestors measure: 874 - 812 = 62 for one sheet, 874 - 802 = 72 for the card over « Ranger ». A frame drawn with it lies exactly on the header, in both sheets.
- Not seen: « Ranger » measured while the card over it is closing. iOS scales it then; the row is measured once the card has gone.

It holds nothing: the category is there and answers before the landing.

**As built** (`features/classification/flight/`):

- `CategoryFlightProvider`, in the root layout, mounts the overlay for the time of a flight only. The card gives the header (`leave`), the screen under it gives the place (`aim`). The clock ends it: 600 ms without a place, 560 ms once it goes. A screen left drops it.
- The card leaves its header only if a screen answers `createdEvents` that it shows the category: « Ranger » for its item, else the shelves when they are right under the card, without a search.
- Nothing flies with reduced motion, nor while a screen reader runs: iOS moves its focus to the overlay as it is mounted (`RNSFullWindowOverlay.mm` posts a layout change), away from the category.
- The header flies, and one sees one: the card draws its own no more (`leave` answers whether it flies) until nothing is left of the flight. A card that stays open has it back. The native bar keeps its title and its buttons.
- For a card that was not opened from « Ranger », the shelves unfold those above, seen or not. Seen, they are brought to the place at once, with reduced motion too, when it is not well in sight: between the bars, and not under the message « … est dans … ». It is then in the middle of what shows between the bars, its top if it is higher, as near as the ends of the list allow. Once for each category: a search takes the shelves away and gives them back.
- `ItemList.scrollBy` measures where the list is. iOS tells nothing before the first scroll, and the list then starts higher than its bar, by its large title and its search: 102 points, seen on the simulator. At that first scroll iOS folds them and takes the content up by as much again: the place is measured again, and not reckoned from the scroll. React Native knows of both some 110 ms later, in one go: the header goes once the place has moved, and at once when the list is at its end already.
- The card closes two frames after its header is hidden (`ui/afterDrawn`): iOS closes a picture of the sheet, taken when it is told to, and the header would still be in it.
- `frameInSheet` adds what the sheet leaves above it; `frameOnScreen` does not. They are two functions: on a screen, any block lower than the window would pass for a sheet.
- The row of « Ranger » is measured once the keyboard of the card has left, and the header goes there once the sheet has the focus again. iOS tells the sheet nothing of the end of the closing. The measure comes from React Native's own tree (`NativeDOM.cpp`), which does not know that iOS scales the sheet: it is where the row will be. To see on the simulator.

## Risks

- **The flight** is possible (D11), and stays the last group: the change is complete without it.
- **The fixed head of « Ranger »** has kinds, chips and field: with two lines of chips and the keyboard up, little of the tree is left. The chips leave while one types. To see on the simulator.
- **Room in a row**: at the fifth level, arrow and plus take 88 points; long names wrap.
- **Two sheets, one over the other**, with a keyboard in each: the first of that kind with fields. To see on the simulator.
- **A move takes one more press** than today. It is the price of the single card.
- **Many tests change** (`categoryForm`, `move`, `sheet/creation`, `ShelvesScreen`): each old scenario is kept, renamed or removed by a delta, never dropped in silence.

## Vocabulary

« Carte d'une catégorie » (`CategoryCard`), new in the glossary: neither its **tuile** nor the card of an item. « Premier niveau » is the word of the card for the place of a **catégorie racine**.

## To see on the simulator, once

The card from its five ways in, light and dark, on a pale and a dark colour; the slide in a long tree; the keyboard in the name, then in the search; « Corriger » with one, three and six categories; the card over the sheet, pulled down, then created; the plus, « Tout replier » and the menu ⋯; the search opened and closed twice in the card, its header sharp after; a place chosen by the search, in the card and in « Ranger »; the flight to a tile, a row of the shelves and a row of the sheet; an accessibility size; reduced motion.
