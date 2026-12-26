# Proposal

Backlog: E10-17 (epic « Refonte visuelle »), step « la revue ».

Rules: RG-50, RG-59, RG-71, RG-73, RG-132, RG-148; RG-153 is left its place, not implemented. No rule is added nor changed · ADRs: ADR-0051, ADR-0056, ADR-0057. No new ADR.

## Why

On 25 December 2026, Ghislain asked for more life in the app: « vas-y à fond pour les animations, les effets surtout, même des effets sur le scroll », without losing anything that already moves. They accepted an interactive mock-up of the review the same day. Aujourd'hui, the drops of ink, the relief, the cards that open and the sheet « Ranger » have since taken what the mock-ups showed for them. The review has not: its card slides flat, casts nothing, its numbers jump, and its last page is a plain one.

## What Changes

- **The card in front is a sheet one holds.** Under a finger it leans towards it, comes a little closer, its shadow deepens, and a light follows the finger over its picture, whose curves slide the other way.
- **The rest of the pile shows.** Behind the next card, the edge of one more; the whole pile moves up with the finger.
- **The numbers roll**, digit by digit: the place « 3 sur 12 », and the count of a category as a card lands in it.
- **The category answers more.** The one a card is about to go to grows a little; as the card lands, its ink spreads in the tile.
- **The review has an end.** Once the last card has landed, the night rises over the screen: the sky, a few stars, three waves, the mascot awake, which stretches, then falls asleep. « Tout est vu », what is left, « Terminer la revue » are written on its water. « Précédente » makes it go down again.

**What stays alive**: the flight of a card to its category, the tile that grows when it receives it, the next card that rises under the finger, the vibration of the threshold, the mascot of « Tout est vu » and of « Rien de neuf », the drops of ink. The test that holds this list stays, and takes what is new.

**What is lost**: the card no longer shrinks nor turns grey under the finger: it leans instead (with reduced motion, it still turns grey). The row of categories is no longer on the last page: it receives the last card, then goes under the water.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `review-screen`: the card held, the pile, the numbers, the tile, the end of the review.
- `app-motion`: a number rolls to its new value; the card of the review leans where other cards give way.
- `ink-relief`: a card of the review is raised, and goes up a level when it is held.
- `ink-drawings`: the mascot falls asleep at the end of a review.
- `floating-bars`: the row of categories and the fade leave as the night rises.

## Non-goals

- The hundredth item (RG-153): `hundredth-item`. The end of the review leaves it room, nothing more.
- The sea that surges from Aujourd'hui to the review, shown on the mock-up: it belongs to the passage between two screens. A follow-up of E10-17.
- The card of a proposal redrawn (E10-16): it leans, casts its shadow and is otherwise untouched. The sheet « Ranger ».
- The title « La nuit » of the mock-up: the native bar has the title of the screen. A card that follows the finger up and down: the vertical scroll keeps it.
- The list « Tout voir », the gestures, the thresholds, what is kept of a review left halfway: unchanged.
- `features/library/`, where `living-library` works at the same time.

## Impact

- **AI cost, private items, persisted data, migration, API contract, prompt, fiche schemas**: none.
- **Dependencies**: none, npm or native. The app is not rebuilt natively; no image is added.
- **New bricks in `ui/motion/`**, usable elsewhere: `RollingNumber`, `InkSpread`, `Grown`; `Slide` takes a `pace`, `EntranceScope` a `wait`.
- **Order of merges**: `news-cards` changes the same requirements of `ink-drawings` and `floating-bars`, for its own cards; the second to be archived takes the other in.
- **User QA: yes**, by daily use, after one grouped pass on the simulator by the main session.

## Decided

By Ghislain, 25 December 2026: the mock-up « La carte est une feuille que tu tiens », and nothing alive leaves.

Taken here, to say in the report: what differs from the mock-up, listed in `design.md`.
