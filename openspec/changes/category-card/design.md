# Design

## Context

App only: `app/src/features/classification/` (`card/`, `sheet/`, `tree/`), `app/src/features/library/` (`shelves/`, `page/`), `app/src/ui/` (one overlay, one entry in `movements`), `app/src/app/` (routes). No Go package, no operation of `api/openapi.yaml`, no migration, no prompt nor fiche schema. The mock-up is « Trier sans se bloquer » (28 December 2026), variants `a`, kept out of the repository.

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

A route has no result: the card tells by an event, `createdEvents`, on the pattern of `filedEvents`, with the category the server answered, the `item` it was opened for, and whether the card was still shown. The sheet of that item adds the category to its tree always, and makes it the main one only if the card was still shown. When the sheet is gone too, `existsNow` says it, as today.

*Rejected*: a view inside « Ranger », as `PlaceView` is today. The card would need a second bar, a second way back and a draft in a draft; pulling it down would close both.

### D2 — One state, one pure view

`cardState.ts` is a reducer over `{ fields, tab, search, placeTouched }`; `cardView(state, tree, opened)` gives all that is drawn: path, colour, icon, rows, message, button. No component derives any of it, and both are tested without rendering.

- **`opened`** is what the fields were at the first fresh read (creation: what the route gave). It is the reference of `changedMembers`: only what changed is sent. The tree is live.
- **The place** follows the copy until it is touched. When the one chosen is no longer in `placeChoices`, gone or become a descendant, there is none: « Choisis où la mettre ». Never the first level in silence.
- **The name taken** is looked for among the sisters at the place chosen (`isNameTaken`). In edition, only once the name or the place changed: two sisters of the same name may exist from before, and must be editable.
- **The card never chooses another place.** `useCreation` does today (`tried`): after a lost answer, the sync brings the category, the place moves on, and the next press creates a second one. The card says « existe déjà ici » instead.

### D3 — The tree

`CategoryTree` draws every row; that is right for « Ranger », folded, and wrong for hundreds of rows unfolded. The mapping of one `ShownCategory` to a row moves out of it, and both use it. The card gives it to a `FlatList` with rows in `memo` and stable handlers. `shownRows` is called with everything unfolded; no folding in the card. `placeChoices` leaves out the category and its descendants.

- **The row of the category** stands right under the place chosen, one step in. Its final place among its sisters is that of RG-132, which the card does not claim to show.
- **Typing a name** changes the header and that row only: the rows get neither the name nor the state. Counted by a test with 300 categories.
- **The slide**: the list is laid out at once in its new order, and the rows between the old and the new place go from where they were by `translateY` (ADR-0051), 420 ms for the category, 300 ms for the others. Only mounted rows; a distance longer than the window is cut to it. No layout animation.
- **At the opening**, the list goes to the category without a movement. Names wrap, so heights are not known before the layout: `scrollToIndex` needs `onScrollToIndexFailed` or `getItemLayout` (`app/node_modules/@react-native/virtualized-lists/Lists/VirtualizedList.d.ts:235`). An estimate, then the exact place once the row is there.
- **The search** uses `found`: a flat list, the path under each name, the place chosen first.

« Organiser » moves a category in its draft, at a touch, without the card: it keeps `PlaceList`, that becomes its own and goes to `arrange/`, with its words « Tout en haut, sans parent ».

### D4 — The header

Filled by `categoryFill`, with the curves of the category. **Everything on it is written in `on`**, which has 4.5:1 on every fill in both themes: path, name, placeholders, description, refusals. Not in the red of errors nor in a muted text: a refusal is told by its icon and its words. The native bar is transparent over it, with « Annuler » and the title; `HeaderButton` gets a colour.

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

Header and tabs are fixed over the list. On a window lower than 700 points and at the accessibility sizes they are the header of the list, and all scrolls. The mode depends on the height of the window and on the text size, **never on the keyboard**: changing it while one types would mount the field again and close the keyboard. At the accessibility sizes the button goes to the bar, as in « Ranger » today.

VoiceOver: tabs of `ChoiceSegment`; each place with its path, and its selected state; the category as a row that is read but not pressed; the new place announced after a touch, the focus not moved.

### D8 — « Ranger » and « Corriger »

- **The row**: name, then the fold arrow, then the plus at the very end, 44 points each. The room of the arrow is kept when there is none, so that the plus are in one column. The main row reads « Principale » there.
- **The chips** are in the fixed head, and leave while something is typed. When they take one more line, the list is scrolled by as much, at once: a second touch lands on the row aimed at.
- **`useCreation` keeps the types only**; the block « Où la mettre ? » and its places go (`Where`, `PlaceChips`, `PlaceView`, `placesOffered`, `freePlaces`, `placesShown`).
- **Private item**: the card gets the typed name, a parent and the id of the item, used to filter the event and never sent. A test reads the whole body of the creation made from a private item.

### D9 — The library

The plus is always in the heading; « Organiser » from two categories, as today. « Tout replier » leaves the heading, where it kept an invisible room, for the line under the categories. Pressed, what is above it shrinks: the heading is brought back in sight if it had left it, otherwise nothing scrolls.

The menu ⋯ of the page is a `headerMenu` fed by `categoryActions`, the function of the long press: neither can lose a gesture the other has. The page follows the copy; it closes when its category is deleted or merged from its own menu.

### D10 — Shown before the copy holds it

The shelves wait for the sync today, and a header cannot land on a tile that is not there. They keep the category the server answered and draw it by `withCreated`, as « Ranger » does. It has no menu until the copy holds it. It is forgotten when the copy holds it, or when a sync begun after the creation ends without it: it was deleted elsewhere. In memory only.

### D11 — The landing, last and on its own

The card closes; a copy of its header, colour, curves and icon, goes from where it was to the tile or the row in 560 ms, then fades. `transform` and `opacity` only, one new entry in `ui/motion/movements.ts`. It must be over two native sheets: `FullWindowOverlay` of react-native-screens 4.31.0 adds its container to the window (`app/node_modules/react-native-screens/ios/RNSFullWindowOverlay.mm`, `maybeShow`). It is modal for VoiceOver by default: `unstable_accessibilityContainerViewIsModal={false}`, and `pointerEvents="none"`.

**Unverified**: that a place measured inside a native sheet, which iOS scales and moves when another is over it, is its place in the window. A spike on the simulator comes first. If it is not, the tile or the row settles with its outline (`Settling`, `Landing`), and the two scenarios of the flight are rewritten before the code.

It holds nothing: the category is there and answers before the landing.

## Risks

- **The flight** may not be possible as drawn: see D11. It is the last group, and the change is complete without it.
- **The fixed head of « Ranger »** has kinds, chips and field: with two lines of chips and the keyboard up, little of the tree is left. The chips leave while one types. To see on the simulator.
- **Room in a row**: at the fifth level, arrow and plus take 88 points; long names wrap.
- **Two sheets, one over the other**, with a keyboard in each: the first of that kind with fields. To see on the simulator.
- **A move takes one more press** than today. It is the price of the single card.
- **Many tests change** (`categoryForm`, `move`, `sheet/creation`, `ShelvesScreen`): each old scenario is kept, renamed or removed by a delta, never dropped in silence.

## Vocabulary

« Carte d'une catégorie » (`CategoryCard`), new in the glossary: neither its **tuile** nor the card of an item. « Premier niveau » is the word of the card for the place of a **catégorie racine**.

## To see on the simulator, once

The card from its five ways in, light and dark, on a pale and a dark colour; the slide in a long tree; the keyboard in the name, then in the search; « Corriger » with one, three and six categories; the card over the sheet, pulled down, then created; the plus, « Tout replier » and the menu ⋯; the flight to a tile, a row of the shelves and a row of the sheet; an accessibility size; reduced motion.
