# Design

## Context

- `ReadingBlock` draws five `ItemCard`, each with its `SwipeRow` and its `CardButtons`; `useItemActions(entry)` binds the actions of one item.
- `CardDeck` (`ui/motion/`) is the pile of the review: the card in front, the next, the one leaving, the edge of a fourth. Its pan always leaves by the right and never by the left. The place in the pile and the cards are given by the screen.
- `useToday` reads the five newest and the total from the copy, again after each write. `useStillWhileOpening` keeps what the page shows while a card grows.
- `ElasticScope`, `useSlack` (`ui/motion/elastic`): the spring of the shelves. Every part of a list has to follow it.
- The blocks of Aujourd'hui are parts that enter (`Reveal`), in columns of columns (`RevealColumn`), with rooms of 72 points between them where the ink thread goes (`ThreadGap`).

**Touched**: `app/src/features/today/` (`ReadingBlock`, `ItemCard`, `CardButtons`, `CoverCard`, `useItemActions`, `TodayScreen`; `pileOrder`, `useReadingPile`, `ReadingPile` new), `app/src/features/edition/` (`EditionBlock`, the parts of `EditionView`; `EditionTiles` new), `app/src/features/offline/SyncLine`, `app/src/features/shopping/ShoppingScreen`, `app/src/features/covers/WrittenCover`, `app/src/ui/motion/` (`CardDeck`, `DeckEdge`, `useCardPan`, `cardPan`, `pile`, `elastic`; `ElasticReveal` new), `app/src/ui/art/InkThread`. **No change** to `api/openapi.yaml`, the backend, the schema of the copy, a prompt or a fiche schema; no migration; no dependency. No request is added or changed: `user_id`, private items and the budget are not on the paths touched. Nothing here logs.

Conventions followed: conventions-app, « Interface »; testing, « Un écran entier avec le vrai moteur ».

## Goals / Non-Goals

**Goals:** one card to read at a time, handled as those of the review; a page that says only what is worth saying, and answers the scroll.

**Non-Goals:** those of the proposal.

## Decisions

### D1 — The pile is the deck of the review, whose sides become ways

`CardDeck` is extended, not copied: the same gesture has to stay the same in both places, and it is 1 000 lines of thresholds and of movements taken back in flight. A side says what a card does there:

- `Side.leaves`: the card goes off by that side, or acts and comes back to its place, resisting past the third. By default the right leaves and the left stays: the review.
- `Sides.right` may be null, as `left`: the card does not go there.
- The pan reads `ways: { right, left }`, each `'leaves' | 'stays' | null`, in place of `goesLeft`. Its thresholds do not change.
- `goalOf` may answer `'left'`: a card passed by a button goes off by the left. `onTouch`, `onAim` and `topInset` become optional.
- `testName` names the deck in the tests: the review opens over Aujourd'hui, so that two decks are mounted at once.
- The shadows are a component of their own (`CardShadow`): the sun that turns draws them again, not the texts of the cards.

*Discarded*: a second deck in `features/today` (two gestures that drift apart); `SwipeRow` over a pile (another feel, no throw, no lean: not « the same gestures »).

### D2 — What is in the pile is pure

`pileOrder.ts`, without React: `Pile = { entries, passed, front, taken, wanted, ways, focus }`, and the functions that change it.

- **The order** is the one of the copy, newest first, seen as a circle that starts at the card in front.
- `front` is the id of the card in front, null without any: at the launch, the newest.
- `passed` are the cards that left, in order: `CardDeck` knows a card that leaves by its place just before the front. A card is `{ key, entry, way }`, `way` the side it left by; its key is its id and how many times it was passed, so that an item can leave in front and wait behind at once.
- `taken` are the items an action took out, until the copy says so: the next card is in front without waiting for the copy (`leaves` of `ItemAction`).
- `wanted` is the item that comes back, by « Annuler » or because its write failed: once the copy holds it, it is in front, coming back by the side it left by when it was the last to leave.
- `followCopy(pile, entries, touched)`: the copy was read again. A newest item that was not known takes the front, unless a finger is on the card there (`onTouch`, `onRelease` of the deck): it would act on the wrong item. The new one then waits for its turn. One that « Annuler » brings back does not wait: the user asked for it, and the gesture of a card stays bound to it; when the item in front is gone, the one that followed it does, or the first that remains.
- The place said is that of the item in the order of the copy, not in the circle: « 1 sur 5 » is always the newest.

An « Annuler » after which the copy does not give the item (a newer one took the fifth place meanwhile) brings nothing back: the block shows five. The item is still wanted: it comes in front if a place frees before another card is passed.

`useReadingPile(entries)` holds it, set while drawing as `CardDeck` does. `ReadingBlock` calls it, and is always mounted, as `ResumeBlock`: the last card may come back by « Annuler », with VoiceOver's focus. Nothing is persisted: at the next launch the pile starts with the newest.

`CardDeck` starts anew when `cards` changes. It now goes on when the cards already passed are the same: the sixth item comes up while the first is on its way out. A card that the copy puts in place of the one in front is simply there: it neither comes from the side nor takes VoiceOver's focus. The review gives one array for a whole review: nothing changes for it.

### D3 — One runner of actions, two ways to bind it

`useItemRunner()` gives `run(summary, action, { undoAfter, onUndo })`: what `useItemActions` did, with the item as an argument and the place kept by item. `useItemActions(entry)` binds it for `ResumeCard`, unchanged for it. The pile runs it for the card in front: an action that takes the item out passes the card first, and takes it back if it was not kept.

### D4 — The card and its buttons

- `ItemCard` is the card alone: its zoom, its menu, its cover, always large. Its press shows after 200 ms, as in the review: a slow finger that takes the card sideways has started by then. `CoverCard` and `WrittenCover` lose `appears`: the next picture is drawn already.
- `CardButtons` is under the pile, for the card in front: the two actions, then the place and an arrow, « 1 sur 5 › », one control of 44 points that passes the card. In the same row, it wraps with them. The place rolls (`RollingNumber`). Hidden from VoiceOver, which has the actions and the value of the card.
- `REST_MS` stays: after « Lu », the next card is under the finger. « Suivante » does not make the block rest: twice in a row passes two cards. The block rests as long when a newer item comes in front, under a finger that was about to press; not when the item in front is gone, for a card touched right after a fiche is closed has to open.
- The last card gone, its room and that of its buttons stay (`minHeight`) until the copy says that nothing is left: what is under does not come up twice.
- A side whose action keeps the item (« Épingler ») keeps its word while the card comes back (`useLetGo` in `ReadingPile`): the copy already says « pinned », and the word would turn into its contrary under the eyes. Forgotten at the next touch.
- A card passed by a button goes off by the side of that button; « Suivante » goes off by the left, as a page that is turned.

### D5 — The fan

`fanAt(depth, open)` (`pile.ts`): how far above its place a card behind is, and how much it is turned: 16 points for each place, then -2.6° for the next one and 3.8° for the one after, in between on their way. `open` goes from 0 to 1 while the top of the pile goes from 8 % to 53 % of the window above its bottom (the mock-up), read from `useComingIn` by `useFan` (`ui/motion/`), for the part the pile is in. `CardDeck` takes it as `fan`, a shared value; without it, the pile of the review, whose edges show below. A card behind turns around its centre, apart from the lean of the finger, which keeps the point where it was taken.

The pile keeps 40 points for it above the first card (`FAN_ROOM`); the corner of the last sheet, turned up, goes some points into the gap under the title. The sheet of the third one is of the colour of its category (`DeckEdge`, `colour`), as on the mock-up. With reduced motion and at the accessibility sizes there is no fan, nor that room.

### D6 — The line of the sync

`SyncLine` keeps what `syncLineText` says of every state but `upToDate`, which says nothing. `syncing` is held back for 2 s: meanwhile the line stays what it was, so that a failure tried again does not blink. The state of a sync says when it started and what the copy was worth then (`SyncState.run`), so that a screen opened meanwhile says what the others say, from its first image, and that a sync after a cancelled one waits too. The first sync (`lastSuccessMs` null) is said at once, for there is nothing else on the screen. A list draws no empty view in its place, which would keep a gap. « Courses » writes its row only when one of its two parts is there, and « · » only between the two.

*Discarded*: a room always kept (a hole at the top of four screens); said at once (the page would move by 40 points twice at each opening).

### D7 — The spring of Aujourd'hui

The bricks of the shelves, around the page (`ElasticScope`, `distance` of the scene, never under 0). What changes is how a part knows its place: the blocks are parts that enter, in columns of columns, and already tell when they come into view.

- `ElasticPage` (`ui/motion/ElasticReveal`): an `ElasticScope` for a page whose parts enter. It counts from the top of the window, a bar above the page, and says what shows of the page.
- `ElasticReveal`: a `Reveal` whose content is moved by the spring, from the place that `useComingIn` tells. A view of its own: the entrance already writes the transform of the part. Outside an `ElasticPage`, a `Reveal`: `elastic.tsx` does not change.
- It takes the place of `Reveal` in Aujourd'hui and in the edition. What did not enter still does not (`enters={false}`, a `RevealColumn`): the notices, the line of an edition read, its end, the tiles, « Rien à lire ». The last one, which may come right under the scene, only goes down (`onlyDown`): what is above it goes up, never over it.
- `InkThread`: a room adds the spring to its own transform. The first room moves down only; up, what it draws goes up within it and is cut at its top, so that nothing is drawn behind what is above.
- **The border**: the scene and the lines above the first room do not follow. The block after goes up by 34 points at most, in a room of 72.
- `still` at the accessibility sizes, where there is no room.

*Discarded*: each block as one part (an edition is taller than the screen: its lines would not spread); the scene too (it is its own depth, and the sea would tear from the bar).

### D8 — The tiles

`EditionTiles`: a row of `Pressable`, drawn as the accesses at the top of the shelves (`Shortcuts`): the icon, with the number of active follows beside it, above the name, on the surface of a card, at the level of a row (`ink-relief`). They share the width, a gap of `sm` between; the highest gives its height to the others. Where the longest word, « précédents », does not hold in a tile (`tilesFit`: from the two largest standard text sizes, by the width of the iPhone) and at the accessibility sizes, they are rows, one under the other. VoiceOver reads the number as before, « Nouvelles suivies · 3 ». They are a part of the page, as one.

## Risks / Trade-offs

- **A long press on a card that a finger can take sideways** (menu of iOS and pan together): `SwipeRow` had both, the review has no menu. To look at on the simulator: the menu opens from a card that is flat again.
- **The next card under the finger**: after « Lu » by a swipe, a second swipe acts on the next one. It is what is wanted; « Annuler » is there for 5 s.
- **The fan and the shadows of the sun**: the shadow of a turned card is turned with it, by 2.6° at most.
- **A write that fails** is told once the card has left: it comes back by the same side.
- **`CardDeck` is shared with the review**: its tests are run at each step, and none is changed but for `ways`.

## Migration Plan

None: nothing is persisted.

## Open Questions

None that stops the change. What is decided here and is to be confirmed by use is in the proposal.
