# Proposal

Backlog: E10-13, second half (the opening that grows from each card); E10-17 (epic « Refonte visuelle »), third step of « more alive », second half.

Rules: RG-75, RG-100, RG-101, RG-131, RG-137, RG-148, RG-151, RG-152, none of which changes · ADRs: ADR-0018, ADR-0051, ADR-0057. No new ADR.

## Why

On 25 December 2026 Ghislain chose, on the second mock-up of « Hippo vivant », cards that open by growing from their place and come back to it, that settle with a slight bounce and an outline of ink, and a tile of the Bibliothèque that opens while its neighbours make room.

Today three cards do the first part: « Reprendre la lecture », a card of « Plonger », a card of the review. The cards he touches most, those of « À lire », slide in from the right like any row, and so does the page of a category. Nothing says that a card is back in its place.

## What Changes

- **The cards of « À lire », the card of « Remonté à la surface » and the tile of a category without subcategory open by growing from their place**, by the zoom of iOS that the three others use. Same brick, one property more on the long-press menu.
- **A screen goes back into its own card, or into none.** A card of « À lire » has gone once its item is « En cours » (RG-75): its fiche closes to the middle of the screen, over a page already up to date. It never shrinks into the card of another item, which « Reprendre la lecture » can do today.
- **A card that gets its screen back settles**: a slight bounce, an outline of ink that leaves its edge. « Reprendre la lecture », « Plonger », the tiles.
- **The neighbours of a tile make room** as it opens, and come back with the shelves.
- **The page keeps still while a card grows.** What the touch changes on it (« À lire » loses the item, « Reprendre la lecture » takes it) is drawn once the fiche covers it, not under the card.
- **The tabs come back with the fiche that closes**, not a second later.
- **A touch right after a return is not lost.** iOS tells the app late that a zoomed screen has gone; a card touched meanwhile does nothing today.
- **A fiche never read arrives as its card grows**, as on the mock-up: its first screen comes in turn whatever card opened it, but one of the review.

A trial on the simulator answered nine closed questions first (`design.md`, « The trial »): every part is kept.

**What stays alive, unchanged**: the scene of Aujourd'hui, the ink thread and its swimmer, the strokes, the titles that rise, the blocks that enter once, the drop of ink, the three shadows and their sun, the swipe, the menu and the two buttons of a card, the curves that glide on the tiles, « Plonger », the deck of the review.

**What changes in what lives**: a fiche opened from « À lire » or « Remonté à la surface » closes when it is pulled down, instead of stretching its cover. The stretch stays where a fiche opens by a push: rows, searches, links, « Ouvrir » of the menu, « Reprendre » of the scene.

## Capabilities

### New Capabilities

- `card-opening`: what opens by growing, what its screen goes back into, the touch that is not lost, the card that settles.

### Modified Capabilities

- `library-shelves`: the neighbours of a tile make room.
- `library`: a page opened from its tile is still pulled to sync.
- `floating-bars`: the tabs come back as a fiche that grew closes.
- `item-fiche`: the first screen of a fiche opened by a card, its titles, its cover.

## Non-goals

- **The rows of lists**, the accesses, « Tout <name> », types and tags: they keep the push. Seen a hundred times a day, and a thin row does not zoom well (`design.md`, D1).
- **The news as cards** (E10-15): an event of the edition keeps its push until then.
- **A card of « À lire » kept in its place until the fiche is closed**, or longer: it would show an item « En cours » under « À lire », against RG-100 and RG-151 (`design.md`, D3).
- The card of the review that settles: it already flies to its category. With `living-review`.
- The cover that folds in the fiche: `living-fiche`.
- A transition of our own, Skia, a patch of react-native-screens, Reanimated 4.8.

## Impact

- **AI cost, private items, persisted data, API contract, migration, prompt and fiche schemas**: none. Nothing new is read, sent nor kept.
- **Dependencies**: none, npm or native. The app is not rebuilt natively.
- **Speed**: the opening starts as soon as that of a push (some 120 ms, measured by Expo). After a closing, iOS tells the app some 0.6 s after the last movement, against 0.1 s for a push: hence the touch that is kept, and the tabs asked back before.
- **Battery**: nothing moves by itself. Each movement is under half a second but the outline (620 ms), after a touch or a return only.
- **What is lost**: the stretch of the cover in the fiches above; on the page of a category opened from its tile, the swipe back from anywhere: from the left edge only, so that a pull still syncs.
- **Way back**: one line in `ui/zoom.ts` makes every opening a push again.
- **Order of merges**: after PR 142 (`touch-and-depth`).
- **User QA: yes**, by daily use. No measure on the iPhone.

## Decided by Ghislain

On 25 December 2026, on the second interactive mock-up:

1. **A card grows from its place and comes back to it; it settles; the neighbours of a tile make room.** Go all in on the transitions.
2. **Nothing alive leaves.** What this change touches of it is said above.
3. **Professional, never gadget nor slow.** What the trial shows slow or damaged keeps the push of today.

No open question. One thing to tell him, not to ask: the fiche of a card of « À lire » closes to the middle, because its card has gone. If he misses the return, keeping the card is a rule to decide with him (`design.md`, D3).
