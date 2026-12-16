# Design

## Context

See `proposal.md` for the decisions taken with Ghislain, `mockups.md` for the validated screens and texts, RG-77 and RG-131 for the rules. The specs give the behaviour.

What was checked on a scratch copy of the app, on 2026-12-16, nothing of it committed:

- **Navigation**, in jest with the real routes and a new route `list` beside `library`: from Aujourd'hui, `navigate('/list')` gives the library's stack `[library, list]`; twice, the same stack; over an opened item, `POP_TO_TOP` then `navigate('/list')` gives `[library, list]`, and going back `[library]`; a cold start on `/list` gives `[library, list]` with a way back. Today's `openLibrary` needs one word changed.
- **Reads**, on 5 000 items in node:sqlite: the five counts 3 ms, the tree 1 ms, the first 50 rows with the pinned first 1 ms (a scan and a sort, no index), the date of every item 4 ms. The time through `expo-sqlite` on the iPhone is unverified.

Read in the installed packages:

- A sticky header of React Native sticks at `contentOffset.y`, corrected by the `contentInset` prop only (`react-native/Libraries/Components/ScrollView/ScrollView.js:849`, 0.88.2), never by the insets iOS adjusts. Our lists go under the translucent bar with adjusted insets: a sticky title would stick behind it.
- `react-native-screens` attaches the large title to the first subview of a screen (conventions-app, « Routes et navigation »).

## Goals / Non-Goals

**Goals:** those of the proposal; nothing the two former screens did is lost without being written below.

**Non-Goals:** those of the proposal. Aujourd'hui draws exactly what it draws today.

## Vocabulary

| Term (glossary) | Code | Note |
| --- | --- | --- |
| **Rayons** | `ShelvesScreen`, route `library` | The first screen of the library; the word of the mock-ups |
| **Accès** | `Shortcut` | Not `entry`: `LibraryEntry` and `FicheEntry` are an item with its names |
| **Liste** (de la Bibliothèque) | `ListScreen`, route `list`, `ListScope` | Scope, not `place`: `place` is a content type, and where a category is |
| **Page d'une catégorie** | `ListScreen` whose scope is a category | |
| **Tranche** (d'une liste) | `Band`, `bands.ts` | Not « groupe »: the glossary keeps that word for the stories of V2 |

## What is touched

- **App only**: `src/app/` (routes), `features/library`, `features/explore` (gone), `features/today` (one file moved in), `features/offline/queries.ts`, `features/classification` (two redirects' tests, fixture, comments), `features/navigation`, `features/review` (comments), `testing/renderApp.tsx`, `ui/`.
- **`api/openapi.yaml`, Go packages, server migration, schema of the copy, prompt, fiche schemas, dependencies: none.** The proposal's hypothesis holds: every sort and count is made on columns the copy has.
- **`user_id`, private items, budget**: the screens read the copy, filled by `GET /api/sync`; nothing is sent anywhere by a list, a count or a search. Private items are counted and listed as before, and scenarios say so. No AI call. No log is added in `features/library`.

`GET /api/items` keeps its own order (`item-reading`: pinned first in a category only). RG-77 is made precise for the lists of the library, which the app reads from its copy; the route is not used by the app.

## Decisions

### D1 — Routes: one page for every list, above the shelves

| Route | Screen |
| --- | --- |
| `(tabs)/(library)/library.tsx` | `ShelvesScreen`, root of the stack |
| `(tabs)/(library)/list.tsx` | `ListScreen`, pushed |
| `(tabs)/(today,library)/item/[id].tsx` | unchanged, shared by both tabs |
| `filter.tsx` (sheet), parameter `of`: `search` or `page` | replaces `filter/[kind].tsx` |

`(tabs)/(explore)` is removed. `(today,library)/_layout.tsx` declares `library` and `list` in an array, as `index` and `review`; its anchors do not change, so an item link from a cold start still opens in Aujourd'hui. The redirects of `category/[id]` and `merge/[kind]/[id]` go to `/library`.

- The stack is at most shelves › list › item: a subcategory narrows the page in place (D3), nothing opens a list from a list.
- `useOpenLibrary()` stays the only way to a list. It takes a `ListScope`: it sets the page's state (D2), empties the search of the shelves, sends `POP_TO_TOP` to the library's stack, then `navigate('/list')`. The new route is a new screen, at its top, its native search empty.
- The page's title is native (large, then inline), so its back button names the shelves. iOS draws no icon in a large title and cuts a long one: the icon goes on the line under it, « ▢ Tech · 12 éléments ». Its `headerRight` is « Capturer », « Filtrer »; Réglages stays on the first screens.

*Rejected*: the scope in the route parameters. The name of a choice, the filters and the sheet would need them too, and the same list opened again would change nothing (library design D2).

### D2 — State: two slots above the tabs

```ts
type ListScope =
  | { kind: 'all' | 'toRead' | 'inProgress' | 'pinned' | 'unsorted' }
  | { kind: 'category'; id: number; name: string }
  | { kind: 'type'; id: string; name: string }
  | { kind: 'tag'; id: number; name: string };

type LibraryLists = {
  search: LibraryFilterState;                                   // the results on the shelves
  page: { scope: ListScope; narrowedTo: number | null } & LibraryFilterState;
};
```

`LibraryFilters` holds both and gives one of them by `useLibraryFilters('search' | 'page')`, with `change`, `clear` and the ref of its native search bar. The state stays above the tabs because the sheet is another route.

- **Why two.** With one slot, sliding back from a searched page would show the shelves as results, under it, during the gesture. One per list would be a map for a stack that never holds two.
- **Scope and filters are apart.** `itemFiltersOf(scope, narrowedTo, filters)` gives what the copy is asked for. The scope is never written as an active filter nor removed; « Retirer les filtres » and « Effacer » return to the page, never to the whole library.
- **The sheet leaves out what the scope names** (`offeredBy(scope)`, pure). Otherwise « En cours » chosen on « À lire » would contradict the title, and a second category would have to be intersected. Every combination of RG-96 remains: « Tous les éléments » and the results offer everything. « Lu » has no shortcut: it is a filter of any list but two.
- A list opened by `openLibrary` is « taken » by the first screen that shows it. A screen that starts on a page already taken was opened by a link while the app runs: its native bar is empty, so it starts on « Tous les éléments », as from a cold start. `take` supposes that the layout effect of a screen runs once: under StrictMode or the router's `activityEnabled`, both off, the page would start again on « Tous les éléments ». Turning either on means tying it to the key of the route.
- Opening a list keeps the slot `search` as it is when nothing is searched: a new object would send the shelves to their top, and going back would lose the place.
- The slot `search` goes back to no filter as soon as its text is blank: no filter is ever active without being seen.

### D3 — The page of a category

The read of the list also reads the tree: name, icon, parents and direct subcategories come from the copy, so the page follows a renaming. `narrowedTo` is used only while it is directly under the category; otherwise the whole category is listed and « Tout » selected, without rewriting the state. Before its first answer the page draws its line unseen and unread: no « 0 élément », and nothing moves after. A category the copy no longer holds keeps the last name the page showed, so a renaming is not undone by a removal. The row scrolls sideways, as in the mock-ups; at the accessibility sizes it wraps. A level further down is opened from the shelves.

### D4 — Search

- **Shelves**: the native bar as today (`stacked`), there when they open, gone while they scroll (below). While the text is not blank, the results take the place of the shelves **in the same `FlatList`**: the shelves are its `ListHeaderComponent`, with no row. Swapping a `ScrollView` for a list would lose the large title. iOS hides the header buttons during a search, so « Filtrer » is a chip above the results.
- **Lists**: the same bar, hidden until the list is pulled (`hideWhenScrolling`), since the mock-ups show none on a page. If the simulator shows it taking the pull to sync or the title away, it stays visible: a visual choice, no scenario depends on it.
- RG-96 is whole on both; RG-95 gives the order, without bands. iOS hides the buttons of a list's bar during a search too: the chip « Filtrer » is then above its rows, as on the shelves.
- Nothing is read for the results until the list itself has a text (`useList`, `results`): it is a moment behind the typing, and the first letter would read the whole library. What another search found is drawn while a search goes on (`ku`, `kube`), never once it was left.
- **The bar of the shelves leaves as they scroll.** Kept, it is translucent over the rows, and both texts mix (seen on the simulator). UIKit's way is `hidesSearchBarWhenScrolling`, false at first, true once the screen has appeared. In `react-native-screens` 4.31.0, a change of `hideWhenScrolling` only stores it (`RNSSearchBar.mm:142`, `:336`); UIKit gets it when the header is applied (`RNSScreenStackHeaderConfig.mm:785`), which that change does not cause: the header's own `updateProps` does (`:1344`), and React Native updates a parent before its children (`Differentiator.cpp:1334`, `:1350`). So `useLeavingSearchBar` changes the bar, then, 100 ms later, an option of the header without effect on the first screen of a stack, `headerBackButtonMenuEnabled`. Public options only. If the second step stops working, the bar stays until the shelves are shown again: no worse than before. To be seen on the simulator, and again at each update of `react-native-screens`.

### D5 — Filter sheet and what is active

One `formSheet`, « Filtrer », in steps inside the same sheet like « Corriger »: a first step with the five toggles, then « Catégorie », « Type », « Tags » with their value and a chevron; each opens its choices (`useFilterChoices`, unchanged), with a back button. « Effacer » clears the filters and keeps the search; « OK » closes. One `FlatList` for every step: tags can be hundreds. Choosing applies at once, as today.

*Rejected*: three stacked sheets (a sheet over a sheet, two « OK »); a native menu (it closes at each choice, and tags do not fit).

Active filters are chips with ✕ that **wrap** above the list: all visible, so the code that scrolled the row back to its start goes away. « Aucun résultat » keeps its three reasons and « Retirer les filtres ».

### D6 — Bands

- **Order**, in SQL: `is_pinned DESC, created_ms DESC, id DESC` when the list asks `pinnedFirst`, is not searched and is not À trier; else as today. `listItems` gains the option `pinnedFirst`, which `categoryId` no longer implies. Aujourd'hui does not ask for it: « À lire » stays newest first (RG-100).
- **Titles and numbers**, in JavaScript: `listDates(db, filters)` answers `{ pinned, createdMs }` of the whole list, by the same `selectionOf` as the list and its count. `bandsOf(dates, now)` (pure) gives the bands and their numbers; the rows read so far are cut by the same `bandKeyOf(item, now)`. So a number is true from the first page, and the grouping does not enter SQL, which does not know the phone's calendar.
- **Calendar**: the local calendar day of the phone, as every date of the app (conventions-app, « Dates »). The week starts on Monday, the French and ISO 8601 week. « Cette semaine » wins over the month; a date in the future is in it. Then « Plus tôt en décembre » for the current month, « Novembre », « Décembre 2025 ». Two pure functions join `ui/dates.ts`.
- **Midnight**: `useNow()` gives a new `now` and the bands are computed again, without reading the copy.
- **List**: one `FlatList` of titles and rows, keyed by the item or the band. The query with a growing limit stays (50, 100…), so a sync can neither repeat nor skip an item; `BackToTop` is reused. The first and last rows of a band carry the rounded corners.
- **Titles do not stick** (Context): they scroll with the rows. *Rejected*: an opaque bar without adjusted insets, which loses the large title; our own sticky header.
- On « Épinglés » everything is in the one band « Épinglés », as in the mock-ups.

### D7 — The row, and the card that stays

`ItemCard` is used by « À lire » of Aujourd'hui: it moves to `features/today` with its test, drawing the same thing; its prop `q` goes, only a list is searched. `itemText.ts` stays in `features/library`, read by five features.

| The card says | The row |
| --- | --- |
| Path, uncut | Name of the category; the whole path in the label |
| Icon of the category, bare | In a tinted square, at the left; without category, the icon of the kind |
| Kind, by an icon | « Image », « Note » or « Lien » when there is no site, and that icon without category; always in the label |
| Site, reading time | Same line, cut after one line |
| Type | In the label only (mock-ups) |
| En attente, Échec, À trier | The same badges, on their own line when there is one |
| Pin, lock, « Lu ✓ », « 45 % » and its bar | Pin, lock, ✓, « 45 % » without a bar; a dot for « à lire », which the label says |
| Marked words, three lines | Marked words, two lines |

A read row uses `textMuted`, never opacity (conventions-app), against the mock-up. `CategoryIcon` with `depth={0}` draws the square.

- At the accessibility sizes the marks of the right go under the text: beside it, they would leave the title less than half of the width.
- The tests of the card and of the row draw each from an entry read in a real copy, without a screen: « À lire » never holds a read item, nor one in progress.

### D8 — Unfolding

- **State**: a set of keys in `ShelvesScreen`. The root of a tab's stack is mounted at launch and never unmounted, so the state lives as long as the app and nothing is stored.
- **The touched row does not move**: rows are added below it, and the only thing that appears above, « Tout replier », is in a heading of constant height: 44 points at least and, since it wraps at the accessibility sizes, the button keeps its room while it is not offered, transparent and hidden from VoiceOver. It is offered while a category is seen unfolded: one left unfolded inside a folded one leaves nothing to fold, and « Tout replier » forgets it too. Folding near the end of the screen can shorten it under the finger: iOS then scrolls by itself. Accepted.
- **Motion**: the arrow turns in 180 ms by React Native's `Animated`; with reduced motion (`AccessibilityInfo.isReduceMotionEnabled` and its event `reduceMotionChanged`), at once. Rows appear without animation. No Reanimated: it is not a declared dependency.
- **Row**: `ExploreRow` becomes `ShelfRow`, with `expanded` (undefined for a leaf) given to `accessibilityState`; its child keeps a flat style for the context menu. The long press, the menu and the VoiceOver actions are those of today, on the same row. React Native says the state in its own words (`RCTViewComponentView.mm:1620`); whether in French is unverified, to be heard on the simulator. At the accessibility sizes the name, the number and the badge wrap in one block, without the room of an arrow the row has not: 284 of the 402 points of an iPhone 18 Pro, where « éléments » takes 235 and « Cuisine » with « 12 » 255 (system font, 60.7 points). A row with an arrow, or a deeper one, has less: a long word such as « Kubernetes » can still break there.
- **« Tout replier »** concerns the categories, as the proposal says; the mock-up also folded Types and Tags.

### D9 — Proposals are told on a folded row

Explorer showed every proposal at once, and RG-55 puts each one under a root: folded, all would be hidden, and the review only lists them when the night filed something. The mock-ups only held a proposed root. So a folded category tells « 1 proposée » for those it hides, and « Types » « 1 proposé ». One pure count over the tree, the existing `Badge`. Reported to Ghislain with the change.

### D10 — Numbers

Each shortcut uses `countItems` with the filters its list uses, built by the same `itemFiltersOf(scope)`: a number and its list cannot disagree. « À lire » is the reading status `to_read`: an item pending or without fiche is in it, as in « Tout voir (n) » (RG-100). « À trier » is every item without category, pending ones included (glossary).

`useShelves` reads counts, tree, types and tags in one `useCopyQuery`. Reads are not in one transaction: a sync between two of them is followed by a new read (library design D3).

### D11 — Tags with their number, types with a symbol

The mock-ups write each number on an even chip: the three sizes of the cloud said the same less exactly. `cloudSize` goes, with the glossary's « Nuage de tags ». A starting type has the symbol of the mock-ups, by key, decorative; any other `square.text.square`. `mockups.md` does not name them: document, numbered list, bulb, cutlery, pin, tools, note, to be seen by Ghislain.

### D12 — What stays on a list though the mock-ups do not show it

The sync line and the resync notice: pulling a list asks for a sync, and only the line says how it ended (ADR-0018, RG-97). Shown permanently, so that a sync does not push the rows.

### D13 — Files

| Today | Then |
| --- | --- |
| `features/explore/ExploreScreen.tsx`, `useExplore.ts` | `features/library/shelves/ShelvesScreen.tsx`, `useShelves.ts` |
| `ExploreRow`, `ExploreSection`, `CategoryTree`, `TypeList`, `TagCloud`, `labels` | `features/library/shelves/`: `ShelfRow`, `ShelfSection`, `CategoryTree`, `TypeList`, `TagList`, `labels`; new beside them: `ShelvesContent`, `CategoriesHeading`, `ShelfArrow`, `useUnfolded`, `useLeavingSearchBar`, `proposals` |
| `cloudSize.ts` and its test | removed |
| `ExploreScreen.test.tsx` | `features/library/shelves/ShelvesScreen.test.tsx` |
| `features/library/LibraryScreen.tsx` and its test | `ListScreen.tsx`, `ListScreen.test.tsx` |
| `FilterChips.tsx`, `filterKind.ts` | `ActiveFilters.tsx`; removed |
| `ItemCard.tsx` and its test | `features/today/` |
| `useLibrary.ts`; the row of `CorrectSheet` | `useList.ts`; `ui/ValueRow.tsx`, shared with « Filtrer » |
| `features/library/captureExplanation.ts` | `features/today/`: only « Rien à lire » still says it |
| new | `scope.ts`, `bands.ts`, `ItemRow.tsx`, `StandingBadges.tsx`, `ItemList.tsx` (the list of both screens), `BandTitle.tsx`, `PageSummary.tsx`, `SubcategoryRow.tsx`, `shelves/Shortcuts.tsx`, `ui/useReducedMotion.ts` |
| `features/classification/__fixtures__/explore.ts` | `shelves.ts`: shows the shelves with everything unfolded, so the gesture tests keep their text |

Moves by `git mv`.

### D14 — Where each former behaviour goes

| Former requirement | New place |
| --- | --- |
| `explore` · category tree with its counts | `library-shelves` · « The tree has its order… », « A proposal is told… »: the eight scenarios |
| `explore` · content types | `library-shelves` · « Types are listed under their row » |
| `explore` · tag cloud | `library-shelves` · « Tags are listed… »; the size becomes the number (D11) |
| `explore` · touching a row opens the library | `library-shelves` · « Touching a shelf opens its list »: the three scenarios |
| `explore` · follows the copy | `library-shelves` · « The shelves follow the copy… » |
| `explore` · help line, « Nouvelle catégorie » | `library-shelves` · « The shelves say where their gestures are… » |
| `library` · every item as a card, newest first | `library` · « …cut in bands by date », « A list grows… » |
| `library` · the three requirements on a card | `today`, word for word; `library` has those of a row |
| `library` · search | kept, for a list; `library-shelves` · « The search of the shelves… » |
| `library` · filters are chips | `library` · « The filters are in one sheet… », « What is active is written… »: the eight scenarios |
| `library` · a change shows its beginning | `library` · « …goes back to the top »; the row of chips no longer scrolls (D5) |
| `library` · choices with counts, results counted, empty list, offline search | kept, adapted |
| `library` · pulling, original | unchanged |
| `library` · a card opens the fiche | `library` · « A row opens… »; `today` · « A card opens… » |
| `library` · captures to send | `library-shelves` · « The shelves show the captures to send first » |
| `offline-cache` · pinned first within a category | `offline-cache` · « …in the lists that ask for them » |
| `app-shell` · a category is shown with its icon | `app-shell` · « The icon of a category is shown wherever the category is », « …has one form by place » |

## Risks / Trade-offs

- [The native search of a page, hidden until pulled, with a pull to sync] → seen on the simulator first (task 4.6); the fallback is in D4.
- [Dates of the whole list through `expo-sqlite`, up to a few thousand rows at each sync] → one column of numbers, in the volume test; if the simulator is slow, the count by band in SQL from boundaries computed in JavaScript.
- [A large tree fully unfolded is not virtualised] → as Explorer today.
- [« Tous les éléments » is one gesture further] → chosen by Ghislain on the mock-ups.
- [Many tests name Explorer] → the fixture keeps their vocabulary of rows (D13); the group that removes the tab is the only one that cannot be split.
