# Design

Folders: `app/src/features/fiche/templates/`, `app/src/features/review/`, `app/src/ui/`. No migration, no contract, no prompt. Conventions: `docs/dev/conventions-app.md`, « Pas à pas », « Glisser une ligne sur le côté », « La nuit de la revue ».

## What was found

- **« Pas à pas »** (seen on the simulator): iOS tells the end of a scroll that a button started and another one has replaced, where it was replaced. `settle` took the page there for the one chosen, so the next press counted from it.
- React Native (0.88.2, `RCTScrollViewComponentView.mm`, `scrollToOffset`) does nothing, and tells nothing, when it is asked to scroll to where the pager is at that very moment. « Suivante » then « Précédente » before the first image moves leaves the first scroll alone: the pager goes to the next page.
- **The end of a review**: `useCelebration` told `onEnd` as the night was mounted, `RISES_MS` before it can be seen.
- **A swiped row**: `stopAnimation` calls the end of the animation it stops, which did the action. An unmounted row ends its animation the same way, with the same `finished: false`.

## Decisions

### D1. A page asked by a button is the page, until the pager is there

`StepMode` keeps the page a button asked for (`asked`) while the pager goes to it. An end told anywhere else than at that page, to a point, changes no page. The end told there, and a finger (`onScrollBeginDrag`), forget it: from then on, the page is where the pager stops, as before.

An end told elsewhere may still be the last thing iOS says (« What was found », second point). So it starts a wait of 200 ms, put off by each scroll event. If the pager is silent for that long, it is asked again to go to the page. If the wait ended too early, the pager is only asked for what it is already doing.

- **A finger laid on the pages** suspends the wait, even if it moves nothing: a page does not leave from under it. Lifted without a drag, it starts the wait again. Only the fingers laid on the pages count: iOS tells those of the whole screen, a button held included.
- **A page asked where the pager already is** gets no scroll, so no end: fewer steps after an analysis, iOS having brought the pager back by itself. The same wait then forgets it, or the next scroll of VoiceOver would be undone. Not at once: a scroll it replaces may still go on (« What was found », second point).
- **A mode taken away** keeps its content mounted: the wait ends with `visible`, and none starts after.

A finger that lets go right at a page gives no momentum, whose end iOS would tell: the page is then read as it lets go. `staysWhereLetGo` (`drawnPages.ts`) says so for « Pas à pas » as for the cards of an edition, which already did.

Not chosen: taking the page where the pager is after the wait, which would bring the fault back whenever JavaScript is late; counting the ends to come, since iOS does not promise one for each scroll.

### D2. A stroke is drawn while its page is in sight

`inkedOf` (`ui/motion/drawnPages.ts`), pure, says which pages have their stroke: those in sight that are the page shown, or already had it. So a stroke:

- is drawn once its page is the one shown and has entered the screen, so also on a page mounted on the way, which would otherwise be whole at its first drawing;
- stays whole while its page slides out, and while a finger looks at the next one;
- is taken back once its page is out of sight. A page passed on the way draws nothing.

The set of the pages left (`left`) served nothing else: removed.

### D3. The end of a review has three states

`ending`, kept by `ReviewScreen`, replaces `ended`: `new`, `reached` (a card brought it: the iPhone has vibrated), `seen` (the night started to rise, or the review opened there). The entrance plays when a card brings a night not `seen` yet. A review opened on its last page is `seen` at once, as before. The page of the accessibility sizes has no night: it is `seen` as it is drawn.

Back from the list, the night is there at once (`review-screen`), and nothing plays: it does not spend the entrance, which plays the next time a card brings it.

### D4. A movement caught by the finger ends nothing

In `useSwipe`, what follows a movement (the action, or the colour under the row that goes away) is done only if that movement is still the one of the row. A finger that takes the row forgets it, before it stops the animation. An unmounted row forgets nothing: its action is done, whatever `finished` says. A refused action brings the row back only if nothing else has moved it since: neither a finger that holds it, nor its way out for another action.

### D5. The rise of a bar is dropped for good

As `OpeningTitle` does: once reduced motion was seen, `Rise` has no movement left to give back. The actions of a lifted passage (`PassageActions`, change `fiche-passages`) had the same defect, found by the review: they are corrected the same way. No requirement says it of them; theirs is only to be there at once with reduced motion.

## Risks

- **A page let go right at its place** is read from `onScrollEndDrag`, which Apple documents as not promised for a view that scrolls by pages. Not told, the title waits for the next movement, as before this change.
- **A page added or removed above while a finger drags** (a synchronisation at that very moment) brings the pager to the start of its page, under the finger. The title and the page stay the same.
- **The 200 ms of D1** are only met when a turn was stopped. The pager then stands still for that long, then goes to its page.
- **A caught row jumps under the finger**, from where it was: a row caught on its way back already did. To start from its place, it would have to be asked of the native side, which answers later.
