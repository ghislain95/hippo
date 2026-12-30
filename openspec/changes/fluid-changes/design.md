# Design

Folder: `app/src/`. No migration, no contract, no prompt. Conventions: `docs/dev/conventions-app.md`, « Interface », « Mouvement ».

## What was found

Five readings of the code, one for each part of the app, gave some 130 places. The cause is one: no layout ever moved. `docs/dev/conventions-app.md` says why (« seuls `transform` et `opacity` bougent »), for the cost of a layout at each image. ADR-0051 does not forbid it. The cost is met here by three limits: a block moves for a third of a second, one at a time, and never more than a window of it (D1).

Not chosen:

- **Reanimated's layout transitions** (`layout={…}`, `exiting`): each neighbour, up to the scroll view, must be an animated view told about it; a leaving view stays in the way of the ones below; and the places the app measures (landing, « Reprendre », « Sommaire ») would be read halfway without a way to say « at once ».
- **React Native's `LayoutAnimation`**: it animates whatever changes in the next image, the sync's own changes included, and cannot be taken back halfway.

## Decisions

### D1. `Fold`: one brick animates a height

`ui/motion/Fold.tsx`. `open` says where it goes. It measures what it holds before iOS draws it (`useLayoutEffect`, `getBoundingClientRect`), then moves its height with `withTiming`; at rest it is a plain view with an `auto` height, so a text that grows or a row that comes needs nothing. Closed, it renders nothing.

- While it moves, what it holds is out of the flow: Yoga would otherwise make it no higher than the block it is in, which is nothing at the first image. Seen on the simulator.
- It keeps what it last held open while it closes: the caller may already give nothing.
- No more than a window of height is animated. The rest of a long list comes at the end, out of sight.
- `gap`: the gap of its parent, which would come and go in one image. `bleed`: the room of the shadow of what it holds, cut any closer.
- `still`: at once. For what the app unfolds to bring it in sight, whose place is measured right after (`useUnfolded.unfold`, `LandingPlace`), and with reduced motion.

### D2. The tree of categories is drawn as a tree

`branchesOf` turns the flat rows of `shownRows` back into branches; each category is followed by a `Fold` that holds those under it. What the rows are, their order and their depth do not change.

### D3. Rows: `FoldRows` and `useFoldedRows`

`rowsAfter` (`ui/motion/foldedRows.ts`), pure, gives the rows to draw: those of the list, and those that left it, each still after the one it followed. A list that shares no row with the one before takes its place at once: another filter, another search, a first read. One row that comes to nothing, or the last one that leaves, does move.

`FoldRows` draws them for a list drawn whole. A list that draws only what is in sight (`ItemList`) uses `useFoldedRows`: what left stays in its data until it has folded.

`RowGroup` uses `FoldRows`, so every group of rows has it.

### D4. States

- `ChoiceSegment`: one plate, under the options, that slides (`move`). Where the options are one under the other (large text), the same, vertically.
- `CheckCircle` and `ChoiceRow`: the disc grows and the check is drawn (`Unrolled`); what is ticked at the first drawing does not play.
- `Chip`: its « chosen » look is a second face over the first, which fades in (`turn`).
- A number that counts what is on the screen: `RollingNumber`, already there.
- An error, a footnote, a button that depends on a choice: `Fold`.

None of them moves the size of what is touched: ticks, choices and swatches still do not give way (`app-motion`).

### D5. A toast leaves

`Toast` goes down (`leave`), without fading: a half transparent message is hard to read. Its button is dead from the moment it leaves. The exit is the toast's own: who shows it still says for how long.

### D6. What does not move

The living scene of Aujourd'hui, the night of the review, a fiche shown for the first time, the cards of « Ta veille », a card opened whole (`whole`), and any scroll the app makes. The bricks that measure (`Reveal`, `usePageEnd`, `useReadingPosition`, `useContents`, `LandingPlace`, `useCardList`, `useDrag`) get what they measure at rest: where a `Fold` would move under them, it is `still`.

## Risks

- **A height moved on a page with much under it** costs a layout at each image. Limited by D1; `Fold` is never put around a list that draws only what is in sight.
- **A row that leaves is on the screen for a quarter of a second more**: hidden from VoiceOver and deaf to touches at once, so nothing can be done to it twice.
- **Tests that count rows** right after a write see the state after the movement: the mock of Reanimated ends each movement at once.
