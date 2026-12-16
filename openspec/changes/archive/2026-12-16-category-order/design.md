# Design

## Context

`proposal.md` holds the decisions taken with Ghislain, `mockups.md` the validated screens and texts, RG-132 the rule. The specs give the behaviour.

Today every list of categories of the app reads one tree, `categoryTree` (`features/offline/categoryTree.ts`), which sorts by name with `localeCompare(…, 'fr')`. The server answers categories flat and never sorts them by name. `graphify affected` gives the two points to change: `byName` in that file for the app, `readCategoryTree` and its four callers for the server (edit, merge, sync, parent of a proposal).

Tried on 2026-12-16 with SQLite 3.54.1: adding a nullable column with a `CHECK` to a `STRICT` table leaves every row as it is; two names swapped between two parents break the unique index when the first row is written, and pass when both `name_key` are `NULL` first.

## Goals / Non-Goals

Those of the proposal.

## Vocabulary

| Term (glossary) | Code | Note |
| --- | --- | --- |
| **Catégories sœurs** | `siblings` | The roots, or the categories directly under one same category. Not « groupe », which the glossary keeps for V2 |
| **Position** (d'une catégorie) | `position` | Its place among its siblings, null when it has none. Not the reading position, `read_progress` |
| **Catégories rangées** | `arranged` | Siblings of which one at least has a position |
| **Organiser** | `ArrangeScreen`, route `arrange` | The screen. The whole of what it sends is an **arrangement** (`CategoryArrangement`) |

## What is touched

- **Contract** `api/openapi.yaml` (0.11.0): `Category.position` (D1); operation `arrangeCategories`, `PATCH /api/categories`, with `CategoryArrangement`, `CategoryMove`, `CategoryOrder` (D3); descriptions of `updateCategory` and `mergeCategory`. No problem type is added.
- **Migration**: one new file, `00018_category_position.sql` (the number is checked just before merging).
- **Backend**: `internal/store` (`category_arrange.go` new; `category_edit.go`, `category_merge.go`, `category_tree.go`, `sync.go`), `internal/classification`, `internal/httpapi` (`categories.go`, `body.go`, `sync.go`).
- **App**: `features/offline` (`categoryTree.ts`, `queries.ts`), `features/classification` (`MoveSheet`, `arrange/`), `features/library/shelves` (the heading, what is unfolded), routes `arrange` and `move/[id]`.
- **Schema of the copy, prompt, envelope, fiche schemas, dependencies: none.** The eval set is not played: no byte sent to the AI depends on a position (D6).

## Decisions

### D1 — A nullable position, sorted by whoever shows the tree

```sql
ALTER TABLE categories ADD COLUMN position INTEGER CHECK (position IS NULL OR position >= 1);
```

No row is written, so neither `change_seq` nor the epoch moves: every category has an empty position, which is today's order. No index: a user has a few dozen rows.

**The order of siblings**: those with a position first, by position; then the others by name in French order; the id settles a tie. Everything else follows from it, without writing a sibling:

| Event | Position |
| --- | --- |
| Creation, proposal of the AI | null: last where siblings are arranged, by name elsewhere |
| `PATCH` with another parent | null |
| `PATCH` with the same parent, or without it | kept |
| Merge: a category that moves under the target | null |
| Merge: the target, and a category others are reunited with | kept |
| Deleted or merged | null on the tombstone; the hole it leaves is harmless |

**The app sorts; the server does not.** Go's standard library has no French collation, and no answer of the server needs the order: the list and the sync stay in the order of ids and of writes. One comparison, `bySiblingOrder`, replaces `byName` inside `categoryTree`, so every list changes at once. Types and tags keep `byName`.

The copy keeps the whole `Category` in its column `row`, so the position is there without a migration of the copy. Like the icon, it may be missing from a row stored before (category-icons design D7): missing is null, and the first arrangement advances the rows that get one.

*Rejected*: fractional positions, to write one row per move: the whole arrangement is written at once, and siblings are few. A position given to every category by the migration: it would freeze the alphabet as if the user had chosen it.

### D2 — Arriving is not arranging

A drop **between** two categories says where each sibling goes: it arranges them. A drop **onto** a category says only where the category goes: it is the `PATCH` of « Déplacer vers… », with an empty position. Both gestures then give the same result, and siblings the user never arranged stay in alphabetical order.

### D3 — One operation: moves and orders

```yaml
PATCH /api/categories        # arrangeCategories → 204
CategoryArrangement:         # strict, one member at least
  moves:  [CategoryMove]     # { category_id, parent_id }        parent_id required, null = root
  orders: [CategoryOrder]    # { parent_id, category_ids: [..] } one id at least
```

- **`moves`** are the only thing that changes a parent. A category moved loses its position. A move to the parent it already has changes nothing.
- **`orders`** give siblings their order **after the moves**: the categories listed that are under `parent_id` get 1, 2, 3…, every other sibling loses its position, so it comes last. A listed category that is now elsewhere stays there, untouched.

So what the user did not touch is never moved by what his screen did not know:

| Meanwhile, on the server | Result |
| --- | --- |
| A category created or proposed under arranged siblings | Not listed: last |
| A category listed in an order, moved elsewhere by another phone | Stays elsewhere |
| A category named in the body, or a parent, deleted or merged | `400 unknown-category`, nothing written |
| A category renamed or moved, whose name is now taken where one goes | `409 name-taken`, nothing written |
| A parent moved under the category the user puts in it | `400 category-loop`, nothing written |
| Siblings arranged by another phone | The last arrangement wins |
| The same body again, its answer lost | Same final state: nothing written, `204` |

Refusals, in this order, all checked on the **final** tree before the first write: `400 about:blank` (contract, an id below 1, a category moved twice, siblings ordered twice, an id twice in an order); `400 unknown-category`, the same for another user's id (RG-90); `400 category-loop`; `409 name-taken`, for the siblings a move joins. A loop written in the base by other means is refused only when a moved category is in it at the end: moving one to the root still repairs it.

**Form**: the objects of the two lists are held to the strict body too, by their generated type (`checkNested` in `body.go`): another case, a member twice, a missing `parent_id`, a null where none is declared are `400`. An empty `moves` or `orders` is accepted and changes nothing.

**Size**: each id is a live category of the user and appears once per list, and a body is 1 MiB at most (`413`): no limit of its own.

*Rejected*:
- **The full tree** (id, parent, rank of each): it cannot tell siblings never arranged, it moves back what another phone moved, and every proposal of the night makes it incomplete.
- **A version** (`If-Match` on the last sync): a proposal of the night would refuse the work of an evening for nothing.
- **One `PATCH` per category**: neither all at once nor all or nothing, and two names could not be swapped.
- **A new path** `/api/categories/arrangement`: ambiguous with `/api/categories/{category_id}` for Redocly's recommended rules.

### D4 — The write

```go
type CategoryMove struct{ ID int64; ParentID *int64 }
type CategoryOrder struct{ ParentID *int64; IDs []int64 }
type CategoryArrangement struct{ Moves []CategoryMove; Orders []CategoryOrder }

// Moved and Ordered are for the log; Written counts the rows written.
func (s *Store) ArrangeCategories(ctx context.Context, userID string, a CategoryArrangement) (CategoryArranged, error)
```

In one `BEGIN IMMEDIATE` transaction: read the tree (`readCategoryTree`), build the final one in memory, check it, then write.

1. **The names of the categories that change parent are released** (`releaseName`, category-levels design D5), so that names swapped between two parents never meet in the unique index. No `change_seq`: `name_key` is not synced. Step 2 writes each of them back.
2. **One pass down the final tree**, each category after the one above it. Those no root reaches come last, in the same way: from a category whose parent is not live, then from the lowest id of a stored loop (by id alone, a category moved under a stored loop could come after one it received, and a cut copy would hold a new loop). A category whose parent or position changes is written whole. Another one whose displayed colour or icon changes gets a `change_seq` and an `updated_at` only (RG-59, RG-130). The others are not written. Each row is written once.

`writeChangedDisplays` is not reused: it supposes that no written category is below another.

**A sync cut between two pages** then holds no new loop: when a category is written, every moved category above it in the final tree was written before. Some siblings may mix their old and new positions until the next page; every category is shown meanwhile. The tree of the copy already accepts the rest.

`PATCH` empties the position in `planCategory` when the parent changes; the merge, in its statement `moveCategory`; the tombstone, in `writeCategoryTombstone`. `SyncCategory`, not `Category`, gets `Position`.

Log, in info: `arrange categories` with `moved`, `ordered`, `written`, counts only; in debug when nothing is written.

### D5 — What holds (RG-12, RG-72, RG-81, RG-90)

- **`user_id`**: the tree is read for the user, every id is looked up in it, every write filters by it. The isolation sweep fails until the operation has its entry, with another user's ids as category, parent and sibling.
- **Private items, budget**: no item is read nor written, nothing is queued or sent. The scenario « Managing categories sends nothing to the AI » includes an arrangement.
- **Status**: the write has no member for it, so a proposal moved stays proposed.

### D6 — What the AI receives

`Referentiel` goes by id among siblings (`internal/analysis/referentiel.go`) from `store.Category`, which has no position: it cannot change its order. A scenario compares the bytes before and after an arrangement without a move. With a move, the paths change as with a `PATCH`.

### D7 — The screen: a full-screen route of its own

`arrange.tsx`, in the root stack, `presentation: 'fullScreenModal'`, with a native header « Annuler », « Organiser », « Terminé ».

- Not a mode of the shelves: their list holds shortcuts, a search, a pull to sync and a context menu on each row, all of which want the same touch.
- Not a sheet: pulling one down is a vertical drag, as dragging a row is. `fullScreenModal` is `UIModalPresentationFullScreen` (`react-native-screens` 4.31.0, `ios/RNSScreen.mm:302`), which UIKit closes by no gesture, and no back swipe exists on it.
- It opens with what is unfolded on the shelves, given as the parameter `unfolded` (ids); what is folded inside does not change the shelves.

**Leaving.** « Annuler » leaves at once, as on the mock-up: it is a chosen gesture. Any other removal of the screen with changes is held by `usePreventRemove`, which asks « Abandonner ton rangement ? », as the capture sheet does. A link opened meanwhile removes nothing: expo-router stacks the tabs above a screen of the root stack (conventions-app, « Routes et navigation »), and going back finds the work again, to be seen on the simulator (task 8.2). An app killed by iOS loses the changes not sent: accepted, as for any form.

**« Terminé »** without any change closes without a request. With changes it sends once, under the key of the management writes (one at a time, 15 s, one sync after). Accepted: the screen closes, and the shelves show the new order when the sync brings it, like every management gesture.

### D8 — The draft: what the user changed, laid over the copy

```ts
type Draft = {
  parents: ReadonlyMap<number, number | null>;            // the categories moved
  orders: ReadonlyMap<number | null, readonly number[]>;  // the siblings arranged, by parent
};
type Place =
  | { kind: 'between'; parentId: number | null; before: number | null }  // null: last
  | { kind: 'onto'; parentId: number | null };                           // null: a root

function drafted(rows: readonly CategoryRow[], draft: Draft): CategoryRow[];   // what categoryTree draws
function placed(rows: readonly CategoryRow[], draft: Draft, id: number, place: Place): Draft | null; // null: no such place
function arrangementOf(rows: readonly CategoryRow[], draft: Draft): CategoryArrangement | null;
```

The screen never holds a tree of its own. It draws `categoryTree(drafted(rows, draft), own)`: counts, colours, icons, proposals and loops come out right with no more code. The same two notions as the contract make the rest simple:

- **The copy changes while the screen is open**: a newcomer appears at its place, what disappeared leaves, what the user did stays. A move that does not hold any more is taken out: its category or its parent is gone, or another phone made it a loop (X dropped onto A, A put under X meanwhile), which the server would refuse at every « Terminé » with nothing to correct on the screen. Of several moves in one loop, the last made goes first, and no more than needed. It is said once, « Tes catégories ont changé », after the drag if there is one, in its own words: those of the refusal, « rien n'a été enregistré », are false when an answer was lost. When a refusal has just said it, the sync that follows says nothing more. The next change forgets the move: it does not come back by itself.
- **After a refusal**, the sync that follows brings what changed, the draft is laid over it, and « Terminé » sends what still holds. Nothing the user did is lost.
- **`arrangementOf`** leaves out a move to the parent the copy already has, and an order that changes nothing of what is shown. So dropping a category back where it was is no change, and neither is an arrangement whose answer was lost once the sync has brought it. One dropped back *onto* the category the copy has it under takes back the position it had there: the server would keep it.

During a drag the rows stay those of its start; a change of the copy is drawn at the release.

**What is said** (`arrange/outcomes.ts`, pure; texts in `mockups.md`): no answer, « Pas de réseau », the work kept on the screen; `unknown-category`, `category-loop`, `name-taken`, one text, « Tes catégories ont changé »; `404`, which this route never answers itself, « Serveur pas encore à jour » (a server without the route answers `404`, `api-conventions`, and the usual text, « Cette catégorie n'existe plus. », would be false); the others, the existing texts.

**A name taken** is refused at the drop, with the text of the form (`takenNameMessage`): an arrangement the server would refuse is never built from what the copy knows. `categoryKey.ts` copies `naming.CategoryKey` with its table of tests, as `tagName.ts` does; the server still decides.

### D9 — Dragging with React Native alone

**The touch belongs to a view around the list, not to the handle.** React Native blocks a native scroll only when the responder is an **ancestor** of the scroll view: `_shouldDisableScrollInteraction` walks up from its `superview` (`react-native` 0.88.2, `React/Fabric/Mounting/ComponentViews/ScrollView/RCTScrollViewComponentView.mm:576`, read by `touchesShouldCancelInContentView`, `:741`). A handle inside the list would keep the touch in JavaScript while the list scrolls under it, since the scroll's recogniser does not cancel React Native's (`React/Fabric/RCTSurfaceTouchHandler.mm:386`).

So a `View` around the `ScrollView` takes the touch in the capture phase (`onStartShouldSetResponderCapture`) when it starts in the column of the handles, on a row, and refuses to give it back (`onResponderTerminationRequest`). Anywhere else the list scrolls as usual. `collapsable={false}` keeps the view in the native tree. The plain responder props of `View` are enough: `PanResponder` adds a `gestureState` that nothing needs, and `pageY` is easier to give in a test.

**Geometry.** One `ScrollView`, not a `FlatList`: up to about a hundred light rows, and a row not mounted has no height. Each row says its `y` and height by `onLayout`, so heights vary freely with the text size. Place in the content = `pageY` − top of the view + offset of the list.

```ts
type RowBox = { id: number; parentId: number | null; depth: number; unfolded: boolean; y: number; height: number };
function dropAt(y: number, boxes: readonly RowBox[], dragged: ReadonlySet<number>): Place | null;
```

| Where the finger is | Place |
| --- | --- |
| First 28 % of a row | Between, before it |
| Middle | Onto it |
| Last 28 % | Between, after it; on an unfolded category, the first inside it |
| Below every row | Last of the roots *(not on the mock-ups: nothing else reaches that place when the last root is unfolded)* |
| The dragged row, or one below it | None |

**Drawing.** The rows do not move while one is dragged: the dragged one and those below it are dimmed. A floating row follows the finger through an `Animated.Value`; a line or a frame shows the place, above the floating row, which would hide it. React draws again only when the place changes, and rows are memoised.

**Auto-scroll.** Within 70 points of the visible top or bottom, the list moves 300 points a second, by `scrollTo` without animation at each frame, the place computed again each time. It needs `scrollToOverflowEnabled` and our own limits: React Native's count only the `contentInset` prop, not the insets iOS adjusts (same file, `:935`).

**Unfolding.** 650 ms over the middle of a folded category unfold it. Its own row does not move; the former boxes serve until every new row has said its own.

**Interrupted** (a call, the app left): `onResponderTerminate` drops nothing.

**Two fingers.** A second one neither grabs nor leads. With one still on the list, lifting the one that drags gives no release, only `onResponderEnd`: the row is dropped there. Alone, its end also comes before a termination, which it does not tell apart (`ResponderEventPlugin`): the release, or the termination, then decides.

**Haptics: none.** React Native's own vibration is a long buzz on iOS, and `expo-haptics` is a dependency. It can come with E5-10.

### D10 — Proved first, with a stop

What jest cannot say is tried before anything else (task 1.2), in a throw-away screen on the iPhone 18 Pro simulator, with 100 rows of several heights on four levels:

1. a drag by the handle never scrolls the list; a drag beside it scrolls;
2. the auto-scroll reaches both ends under the native header, and the row stays under the finger;
3. unfolding during a drag does not end it;
4. in a release build, the floating row follows without a visible delay, at 55 frames a second at least on both threads;
5. the native header shows on a full-screen modal, and no gesture closes it.

**If 1, 2, 3 or 4 fails** after the one fallback (`scrollEnabled={false}` from the grant to the release), the work stops. Ghislain then chooses between declaring `react-native-gesture-handler` and `react-native-reanimated`, and a screen without dragging, with « Monter », « Descendre » and « Déplacer vers… ». For 5, the header can be drawn by the app.

The simulator runs on the Mac's processor: the fluidity on the iPhone itself stays unverified until Ghislain uses it.

**Seen on 2026-12-16** (iPhone 18 Pro simulator, development build, 104 categories, 83 rows, heights of one to four lines), all five passed:

| Point | Result |
| --- | --- |
| 1 | No scroll event that was not ours during a drag by the handle; beside it, the list scrolls |
| 2 | From the first rows to the last and back in one drag each; the place under the finger right to the point |
| 3 | 1.3 unfolded under the finger, the drag went on and the drop went inside what it showed |
| 4 | 58 to 60 frames a second on the JavaScript thread, the longest frame 34 ms. The development build already passes the bar, so no release build was made; the UI thread was not measured |
| 5 | Native header shown; neither a swipe down nor one from the edge closes it |

What it changes in D9:

- **The floating row must not hide the name it is dropped on.** In the trial it covers it: over the middle of Cuisine, nothing on screen says Cuisine. It floats above the finger instead, its bottom edge above the finger by the height of the row aimed at, so never lower than the top of that row; the frame and the line stay on the place itself. That distance only grows during a drag: an edge set at the top of each row in turn would make the floating row jump at every row while the list scrolls by itself.
- **A list still moving is not grabbed.** Catching a handle during a fling gave the touch to both: the list followed the finger and the drop changed nothing. The view takes the touch only once the list has been still for 100 ms; before, the touch stops the list, as anywhere in iOS.
- **The auto-scroll is faster at the edge**: 300 points a second where its zone begins, up to 900 at the very edge. At a constant 300, crossing 83 rows took over ten seconds.
- Above every row means before the first root, as on the mock-up.
- The insets of the list are measured rather than supposed, and the mark follows the list by a native `Animated.event`.
- While a row is dragged, « Annuler » and « Terminé » are disabled: a second finger on the bar would leave, or send, without what the first one still holds.

### D11 — « Déplacer vers… »

- In the menu after « Modifier… », offered when another place than its own exists (a lone root has none). It opens `move/[id].tsx`, a sheet like « Fusionner dans… »: « Tout en haut, sans parent », then every category but itself and those below it (`placeChoices`), with icons, the current parent checked. A touch on another place sends `PATCH {"parent_id": …}` at once, without confirmation: it can be undone by the same gesture. The current place closes the sheet and sends nothing.
- `PlacePicker`, the emplacement of the form, keeps its form: it changes a field, this one writes. They share the list of places.
- A taken name is said in an alert, and the sheet stays open.
- Once answered, the category it went into and those above are unfolded on the shelves, as on the mock-up, so that it does not vanish. The sheet is another route: `moveEvents`, on the model of `mergeEvents`.

### D12 — Without dragging, and at every text size

- A row is one element for VoiceOver, with the label of the shelves and its place, « 2 sur 5 »; the handle is not one. Its actions: « Monter » and « Descendre », absent at an end, which arrange the siblings; « Déplacer vers… », the list of places as a second view of the same screen, laid over the list so that it keeps where it was, which changes the draft and sends nothing. A double tap folds or unfolds.
- `announceForAccessibility` says the result of each change. The app has no passing message on the screen and gets none: the moved row is the visible answer. The short messages of the mock-ups are what VoiceOver says.
- Whether VoiceOver stays on a row that moved is unverified: the row keeps its key. To be checked with the Accessibility Inspector.
- The handle is 44 points wide on the whole height of the row. At the accessibility sizes the name has its own line, as on the shelves (`ShelfRow`).
- **Reduced motion**: nothing moves but the row under the finger, which is the gesture itself, and the arrow, which already follows the setting.

### D13 — « Organiser » in the heading

At the right of « Catégories », after « Tout replier », as soon as the copy holds two categories. « Tout replier » keeps its room when it is not offered (library-shelves design D8): the heading keeps one height. Disabled while a management write waits.

## Risks / Trade-offs

- [The touch and the native scroll are proved by reading the source only] → tried first, with a stop (D10).
- [Dragging driven by JavaScript stutters on an old iPhone] → React draws only when the place changes; `Animated` moves one view.
- [The shelves show the former order for a moment after « Terminé »] → as after every management gesture; seen on the simulator (task 8.2).
- [A merge forgets how the moved categories were arranged] → RG-132 says so; arranging them again is one gesture.
- [The server goes back to an older image] → it ignores the column: the order comes back with the newer one. A category moved meanwhile keeps its old position among its new siblings until the next arrangement.
- [An older app] → alphabetical order, nothing lost.

## Migration Plan

Contract, migration and server first, then the order in the app, then « Déplacer vers… », then « Organiser ». Each group leaves `make check` green. The server updates itself at night; the app is installed by Ghislain; either order works.

No question blocks the implementation.
