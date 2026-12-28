# Design

## Context

App only: no API operation, no migration, no prompt, no fiche schema, no dependency, no `make generate`. Every write goes through `useItemWrites` (RG-102) or the calls of `useClassificationActions`, unchanged: `user_id` and the AI budget are not concerned, and nothing new reaches the AI. Folders touched: `app/src/features/{item-actions (new),today,library,classification,news,settings,fiche}`, `app/src/ui`.

## Decisions

### D1. One brick for the plus: `ui/PlusButton`

Taken out of `CategoriesHeading`: `label`, `onPress`, `disabled`. Target `sizes.target`, disc in `colors.action`, `drop={null}`. Disabled: `accessibilityState.disabled`, the greyed look the disabled `ActionRow` has today. `CategoriesHeading`, « Types » and both sides of « Ta veille » use it.

### D2. « Types »: the plus is laid over the line, after the word

`ShelfRow` keeps its whole width and its drawing. The plus is its **sibling**, over it: a button inside an accessible row is out of VoiceOver's reach. It stands right after the name, whose end is measured (`onLayout`), never at the right: the arrow is there, and a second tap to fold would open a creation. So the number and the arrow stay under those of « Tags ». VoiceOver reads the line, then « Nouveau type ».

*Rejected*: the plus at the end of the line, which shifts the number or takes the place of the arrow; a heading like « Catégories », which is no longer a line that folds.

### D3. « Ta veille »: a heading with its plus on each side

A local `PlusHeading` (`features/news`): the caption title of `RowGroup`, and `PlusButton` at the right.

| Side | Heading | Plus | With nothing |
| --- | --- | --- | --- |
| Thèmes | « Ce que tu suis » | « Créer un thème » → `/news-topic` | « Tu ne suis aucun thème. Touche + pour en créer un. » |
| Sources | « Tes sources », new, always first | « Ajouter une source » → `/news-feed` | « Tu n'as aucune source. Touche + pour en ajouter une. » |

`disabled={!editable}`, as the rows had. `ActionRow` stays for `GeneralScreen`, `TopicScreen`, `FeedSheet` and `FeedTrouble`.

*Rejected*: the plus on the first group shown by the sources, which changes with their state (« À regarder », « Actualités »…).

### D4. The item actions move to `features/item-actions`

`itemActions.ts` and `useItemRunner.ts`, with their test, leave `features/today` as they are. The folder imports `fiche` (`menu`, `texts`, `notKept`, `annotationsHref`), `offline`, `classification` and `ui`, and neither `today` nor `library`. `useItemActions` stays in `today`, with `ResumeCard`. Add, migrate the callers (`CardButtons`, `ItemCard`, `ReadingPile`, `ResumeCard`, `useItemActions`, `settings/texts.ts`), remove: `tsc` green at each step.

*Rejected*: the library importing `features/today`; a copy for the library, two menus that would drift.

### D5. The row and its menu

- `ItemRow` is wrapped in `ContextMenu`, **without `opens`**: the touch keeps the row's own `onPress`. « Ouvrir » does the same push.
- `ContextMenu` clones its props onto a single child whose `style` is **one plain object** (`StyleSheet.flatten`), with `role="button"`: the row takes the pattern of `ItemCard`, pressed by `onPressIn` / `onPressOut` instead of a style function.
- The actions come from `itemActions(item)`: same order, same words, nothing that deletes or analyses, whatever the status of the item.
- One `useItemRunner` for the list, in `ItemList`, which both `ListScreen` and `ShelvesScreen` use. The row receives one `run` that never changes, and builds its actions in a `useMemo` on its entry.
- **Leaving is decided by the next answer of the copy**, never by `action.leaves`, which speaks of « À lire »: the same action keeps a row in « Tous les éléments » and takes it out of « À lire ».
- Shadow and corners: still on the row (`raised` on the last one, « Relief has a limit »), inside the menu, which adds no box of its own (`display: 'contents'`).

### D6. Cost in a long list

- After a write the copy is read again; the memoised rows are not drawn again if their entry is the same object. TanStack Query keeps the identity of what did not change, but by place in an array (`replaceEqualDeep`, `app/node_modules/@tanstack/query-core/src/utils.ts:393`, 5.108.9): an item that leaves the list, or is pinned, would have every row after it drawn again. `useList` therefore gives `useCopyQuery` its own sharing, which finds the entry of before by item id. A row whose corners change (its neighbour left) is drawn again, as it should be. The tests count the rows drawn in the four cases: stays, leaves, leaves from the top, changes band.
- Each mounted row now carries the native views of its menu, one per action (`app/node_modules/expo-router/ios/LinkPreview/LinkPreviewNativeActionView.swift`, expo-router 58.1.2). A `FlatList` keeps 21 screens mounted by default (`app/node_modules/@react-native/virtualized-lists/Lists/VirtualizedListProps.js:333`). If the scroll suffers on the simulator, `windowSize` goes down on this list; not before.

### D7. The focus when a row leaves

`ui/useLineFocus` knows its lines by index, all of them drawn; a list of the library is virtualised, grows and has titles between its rows. A small `useRowFocus` in `features/library`, on the same model (`focusLater`): views by item id, and the action just run, with the id, its band and the ids around it.

At the first change of that item after the action (its entry is another object; a sync or another action may change the rows before, and takes nothing away): it is in the same band, nothing; it left or changed band, the focus goes to the next item of where it was, else to the one before, else nothing. After « Annuler » (`onUndo`), it goes to the row of the item at the change that brings it back, if this list is still shown. « Corriger… » counts as an action: the change is seen once the sheet is closed. A sheet « Corriger » closed without having written (`onFiled` tells) is forgotten as the list comes back, and « Annoter » is never followed: else a later change made on the other iPhone would move the focus. `BackToTop` reads `of`, not the rows: nothing scrolls.

### D8. The menu « ⋯ » of a type and of a tag

`usePageMenu(scope)` finds what the scope names among `useShelves()`' categories, types or tags, and takes its actions from `categoryActions`, `typeActions` or `tagActions`: a gesture added there is in both places. It returns the bar label too:

| Scope | Label | Title of the menu | Closes the list |
| --- | --- | --- | --- |
| category | « Gérer la catégorie » | reason, « Proposée » | deleted or merged from here |
| type | « Gérer le type » | reason, « Proposé » | deleted or merged from here |
| tag | « Gérer le tag » | none | merged from here |

`useClassificationActions().typeActions` takes an `onDeleted`, as `categoryActions`. `onMerged` already tells the kind: compare kind and id. `ListBar` stops naming the category itself.

The title of the list of a type or a tag is today the one of its route, false after « Modifier… » or « Renommer… ». It is read from the copy with the menu; the last one read is kept once the copy no longer holds it. « Envoi au serveur… » is shown for the three kinds.

### D9. The title of the sheet

`filingHref` keeps its two callers of `FicheHeader`. A second function, `correctHref(itemId)`, returns the same route with `as=correct`; `routeParams.filingTitleOf(param)` gives « Corriger » for that value and « Ranger » for any other. `filingTexts.title` is used today for the title and for the button of the bar at the accessibility sizes: they are split, the button stays « Ranger ».

| Way in | Title |
| --- | --- |
| Category, « À trier », « Aussi dans », type, « Choisir un type » (`FicheHeader`); the address | « Ranger » |
| Menu ⋯ and bar of the review in `FicheScreen`; `ReviewItemRow`; `ReviewScreen`; `useItemRunner` (cards and rows) | « Corriger » |

Tags cannot be touched in the header of a fiche: no way in to change. *Rejected*: a second route, which would be a second sheet to keep the same.

### D10. The signs

| Where | Before | After |
| --- | --- | --- |
| Shortcut « En cours », « Reprendre la lecture » | `clock` | `circle.lefthalf.filled` |
| « Ne plus reprendre » (menus, side of the card) | `clock.badge.xmark` | `xmark.circle` |
| « Garder à lire », then kept | `clock`, `clock.fill` | `book`, `book.fill` |
| « En attente », « Plus tard », a card put aside | `clock` | unchanged |
| « Synchroniser maintenant » | none | `arrow.triangle.2.circlepath` |
| « Exporter en Markdown » | none | `square.and.arrow.up` |

The circle is the family of reading: empty « non lu », half « en cours », checked « lu », crossed « plus à reprendre ». All these names are in `app/node_modules/sf-symbols-typescript/dist/index.d.ts`; that iOS draws each is unverified, to see on the simulator. In Réglages, icon and wheel share a box of the same width, so the words do not move.

## Vocabulary

No new term. « **Corriger** » stays a gesture and « **Ranger** » the only sheet that files an item (`FilingSheet`): the sheet shows the name of the gesture that opened it. The glossary says so.

## Risks

- **The native preview of a row**: iOS lifts the row with its background and square corners (`LinkPreviewNativeView.swift:134-148`); the first and last rows of a band are rounded. To see.
- **A press that ends in a long press** must not open the fiche too: the case of `ItemCard`, to see on a row.
- **The scroll** of a list of several hundred items (D6).
- **The plus of « Types »** at the largest text size: the name, the plus, the number and the arrow on one line. To see.
- **Tests that name the former words** (« Ranger » after « Corriger », « Nouveau type », the rows of « Ta veille », the grey line, the clocks): each is changed by a delta, none dropped in silence.

## To see on the simulator, once

In a production build, light then dark: the long press on a first, a middle and a last row, its preview and its corners; a fast scroll of « Tous les éléments »; « Marquer comme lu » in « À lire », then « Annuler »; the plus of « Types », and two quick taps on its arrow; both sides of « Ta veille », then without network; the menu ⋯ of a type and of a tag; « Corriger » from a row, « Ranger » from the category; the half-filled circle on the cover and in the shortcuts; the two icons of Réglages and their wheel; the largest accessibility size on the shelves and « Ta veille ».
