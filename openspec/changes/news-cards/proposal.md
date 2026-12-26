# Proposal

Backlog: E10-15 (epic « Refonte visuelle »).

Rules: RG-122 (completed, below), RG-123 (one precision to confirm, below), RG-97, RG-102, RG-114, RG-124, RG-125, RG-128, RG-129, RG-133, RG-134, RG-136 · ADRs: ADR-0018, ADR-0051, ADR-0056, ADR-0057. No new ADR.

## Why

On 25 December 2026 Ghislain said of the news and the watch: « j'aimerais un peu la même chose que t'as fait pour la revue avec les cartes », the list first, then the news touched opening as a card, and « vraiment y aller à fond » on the movements.

Today a line of the edition slides in a flat page from the right. « Précédente » and « Suivante » replace that page at once, without a movement, and after the last event there is nothing: the end of the edition is only in the list.

## What Changes

- **The line touched grows into a card**, by the zoom of iOS the other cards already use.
- **The events are cards side by side.** A swipe brings the next or the one before, one at a time; the edge of the neighbours shows. « Précédente » and « Suivante » do the same.
- **A head in the colour of the section** (« Tu suis », « Actualités », « Ta veille »), with the ink curves of the event above its title.
- **A last card, the end of the edition**: the sea rises with the finger, the mascot reads on it and falls asleep once the edition is read. « J'ai terminé » is there too, and stays at the end of the list.
- **An event is read when its card stops in front**, not when it is only seen at the edge.
- **The list follows.** Left on another event than the one touched, the cards close to the middle of the screen, over the line of the event read last, which settles. Never into the line of another.
- **The sea rises at the end of the list too**, as Ghislain chose for the end of the edition.

**What stays alive, unchanged**: the scene of Aujourd'hui, the ink thread and its swimmer, the strokes and titles that rise, the band of the first event of « Actualités », the swipe and the menu of a line, the bar of glass, « Écartée. » with « Annuler ». Tests that exist hold them, and stay as they are.

**What stays buttons**: « Garder », « Suivre », « Pas pour moi ». No sideways gesture files or dismisses anything.

**What is lost**:

- An event dismissed on the other iPhone while the cards are open keeps its card until they are closed: the cards do not move under the finger. Today it leaves the walk at once.
- The bar that goes down when an event loses its last neighbour: it now always has the end to lead to.
- The page of an event no longer stretches when it is pulled: opened from its line, it closes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `story-screen`: the cards side by side, what makes an event read, the head of a card, the last card, the movements, VoiceOver.
- `card-opening`: a line of the edition grows, goes back into itself or into none, and settles.
- `edition-screen`: the list follows the card in front, « J'ai terminé » on the last card, the sea at the end.
- `floating-bars`: the tabs come back as an event closes; its bar no longer goes down.
- `ink-drawings`: two more places for the mascot.

## Non-goals

- **E10-16**: « Nouvelles suivies » and « Ta veille » made again, the links under the edition as tiles, « À lire » as a pile, « À jour » only when something waits. Nothing of them is touched.
- The list itself: its lines stay flat, its sections, its folds and its gestures as they are.
- The deck of the review reused: it files with a sideways gesture, here a gesture only turns a page (`design.md`, D2).
- A picture for an event: an edition has none, and none is asked for.
- A new gesture setting, a time to stay on a card before it is read, a card kept between two openings.

## Impact

- **AI cost, private items, persisted data, API contract, migration, prompt and fiche schemas**: none. Nothing new is read, sent nor kept; an edition holds public articles only.
- **`user_id`** (RG-90): no query is added or changed, on the server or in the copy.
- **Dependencies**: none, npm or native. The app is not rebuilt natively.
- **Memory and battery**: three cards drawn at most, whatever the edition. Nothing moves by itself but the mascot and the water under it, on the card in front, for a minute.
- **Way back**: `grows` false in `ui/zoom.ts` makes the opening a push again; the cards do not depend on it.
- **Order of merges**: after `filing-sheet`. Both touch `FicheScreen.tsx`, here for one import. No requirement is changed by both.
- **User QA: yes**, by daily use. No measure on the iPhone.

## Decided by Ghislain

On 25 December 2026:

1. The list first; the event touched grows into a card.
2. Cards side by side; a swipe brings the next. « Garder », « Suivre », « Pas pour moi » stay buttons.
3. The tabs leave while one reads.
4. « J'ai terminé » stays at the end of the edition, and RG-123 does not change on it. The sea rises at the end of the edition.
5. Nothing alive leaves.

## Open questions

1. **RG-123, what « opened » means for a card.** The rule says an event is read « dès que son écran s'ouvre »; with cards side by side, two are half on the screen during a swipe. The deltas take the closest reading: read once its card **stops** in front; a card seen at the edge, or passed in the same movement, stays unread. Example: from the first event, two quick swipes to the third leave the second unread. To confirm, then to write in `docs/metier.md` (`design.md`, « Rules to write »). Group 2 waits for the answer.
2. **The mock-up had « Garder », « Suivre » and « Pas pour moi » in the bar at the bottom; the rules want them in the card.** RG-125 has the medium named *before* the gesture on this screen, and RG-128 has « Suivre » *under* « Garder ». The deltas follow the rules: the buttons are in the card, the bar keeps the way to the neighbours. If he prefers the bar of the mock-up, RG-125 and RG-128 change first. Holds nothing up.
