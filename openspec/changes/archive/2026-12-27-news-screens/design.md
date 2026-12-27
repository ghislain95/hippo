# Design

## Context

- `ShownFollow.thread` holds every step of a story with its `date`, in the copy; `followList` gives the rows and their captions.
- `NewsTopic.weight` is `more | normal | less`; `useNewsWrites().updateTopic` sends one change at a time, online, and applies what the server answered.
- `ProposalCard` is drawn on a card of the review and in its list; `useProposalGestures` does its writes; the review answers the number of its items, not the items.
- `categoryFill`, `InkPattern`, `CoverPicture`, `Entrance`, `markedCard`, `usePanGesture` through `useCardPan` as the model of a gesture.

**Touched**: `app/src/features/follow/`, `app/src/features/news/`, `app/src/features/review/` (the proposal), `app/src/features/edition/Disagreement.tsx`, `app/src/ui/motion/` (one movement, an optional prop of `CardDeck`), `app/art/`. **No change** to `api/openapi.yaml`, the backend, the schema of the copy, a prompt or a fiche schema. No request is added: `user_id`, private items and the budget are not on the paths touched, and nothing here logs.

## Goals / Non-Goals

**Goals:** three screens that look like the rest of the app, where what matters shows before it is read.

**Non-Goals:** those of the proposal.

## Decisions

### D1 — A thread is a drawing, its dots are its mornings

`mornings.ts` (`features/follow/`, pure) places a story on a window of 15 mornings: 14 steps, the time a quiet story lives (RG-128). The thread starts at the first morning of the story and grows by one step a day; once 14 steps long, its window slides and the last morning is at its right end. A quiet story that is about to stop is then a thread whose last dot reaches the left end. A stopped one ends on the day it stopped. A day is counted by the calendar (`dates.ts`), not in milliseconds.

- A story whose steps are not read yet has the dots of its first and last mornings, which the head of the story tells.
- `StoryThread` draws, over the whole window, the thread pale (`border`), what is to come, and over it the ink up to the last morning, with its dots. The drawing `story-thread.svg` waves around its middle and crosses it at each morning: a dot is on the line without any measure.
- The ink is `accent`, `textMuted` once the story is stopped. The dot of this morning is larger, ringed. Nothing is told by the drawing alone: the caption is written, and the label of the card adds « 3 matins avec du nouveau ».
- It is drawn from its left end when the page opens, once (`EntranceScope`), by a frame and its content that slide against each other, as `InkStroke`. With reduced motion it is there.

*Discarded*: a thread stretched to the width of its card whatever its age (two mornings would look like ten, and two stories could not be compared).

### D2 — A story is a card

`FollowCard`: the title, the thread, the caption, raised as a card, with the drop of ink; it opens the same screen. The two parts, their headers, their order and their captions stay.

### D3 — A topic is a card in its colour

`FilledCard`, for a topic (`TopicCard`) and the general news: the ground of `categoryFill`, the curves of `InkPattern`, the symbol, the name in the title font, how many sources, the first line of its words; under them the gauge (D4). What opens the topic and the gauge are side by side in the card, not one in the other: VoiceOver meets both. « Actualité générale » is the first card, without a gauge; a failing source is told on it with a symbol and in words, in the colour of its texts, since the warning colour does not read on a filled ground.

The topics proposed (`ProposedCard`) are cards marked in their colour (`markedCard`), two side by side, one under the other at the accessibility text sizes. The group of the cost and « Créer un thème » keep their rows. The cards enter once, with the page.

### D4 — A gauge set by the finger, one write when it is let go

`WeightGauge`, the gauge of `ui/InkGauge` with the three weights: a track of three places, filled by ink from the left: 1 for « Moins », 2 for « Normal », 3 for « Plus », the places the topic takes (RG-141). Beside its title, the name of the weight and « 2 événements au plus ».

- **The finger**: `useGaugePan` follows it sideways on the UI thread; up and down stay to the scroll. The ink follows it, the words and a light tap of the haptic engine change as a third is crossed (`gauge.ts`, pure: `placeAt`). Let go, the ink goes to its place and one change is sent, none if the weight is the same. Interrupted by iOS, it goes back. A finger that crosses no place asks for nothing, even when the weight changed meanwhile; one that takes ink still on its way starts from its place.
- **Without a gesture**: a touch on a third sets it. For VoiceOver it is one adjustable element, whose value is said, with increment and decrement: each sends one change, as a touch does. A double tap does nothing: iOS would otherwise touch its middle and set « Normal ».
- **At the accessibility text sizes** the gauge keeps its height, and its texts go one under the other.
- **The write**: `useWeight(topic)`, shared with the page of the topic: the weight asked shows until the server answers, then the one it answered, or the one before with the reason (RG-127). While a change waits, another gesture is refused as everywhere on the page, and the ink goes back. Offline, the gauge shows and does not move.
- iOS goes back on a swipe to the right from anywhere: this screen gives it up, but from the left edge (`fullScreenGestureEnabled: false`), as the review does.

*Discarded*: a slider of the system (it has no steps on iOS, nor the colour of the card); a `ChoiceSegment` on each card (it is the look of the settings we leave; it stays on the page of the topic).

### D5 — The items of a proposal, read in the copy

`useProposalItems(ref)` reads the five latest items of the category or of the type in the copy (`listItems`), with every category below it as its count does. The first ones, five at most, are a fan of covers (`ProposalFan`), and three titles are written under it, one line each, with « et 2 autres » from the count the review answered. An item without cover has its ink pattern. Nothing is drawn when the copy holds none or cannot be read. In the list, and at the accessibility text sizes, there is no picture: the titles alone.

The fan opens from a pile when its card is first in front (`transform` only); with reduced motion it is open. It is a decoration for VoiceOver, which reads the titles.

Once treated, the items are not read again and the fan stays: it is what was accepted, or where it was before a merge took its items elsewhere.

### D6 — The name is changed on the card

« Renommer », or a touch on the name, turns the name into a field, filled with it, focused, with the sentence about the AI for a category, and « Annuler » and « Accepter » right under it, above the keyboard. The decision is `proposalRenameDecision`, unchanged: the same name accepts only, a blank one sends nothing, one too long is said under the field. One write, name and status together (RG-72). A name already taken, or no network, is said, and the field keeps what was typed.

- The keyboard has its room under the card (`useKeyboardHeight`), never `automaticallyAdjustKeyboardInsets`, and the page moves as little as shows the field with its buttons (`useRevealFocused`, whose optional `block` is all that is under the field). It goes back to its top once the name is no longer changed.
- While a name is changed, the card is not taken by a finger: a selection would throw it (`CardDeck`, `locked`, an optional prop).
- In the list and at the accessibility text sizes, the native prompt stays: iOS keeps it above the keyboard at any size, where a field in a long list would go under it.

### D7 — The two warnings

`markedCard(warning, surface)` gives the ground and the edge of `FeedTrouble`, for a source that fails only, and of `Disagreement`. A silent source keeps the surface: it is no alert.

## Risks / Trade-offs

- A drag on the gauge that is a little oblique scrolls the page → the finger must go sideways first, as for a card.
- Twenty topics make a long page of cards → each is under 170 points at the standard size, and the topics proposed are two a line.
- A weight changed by mistake while scrolling → a tap needs a still finger, and the change shows and is undone the same way.

## Migration Plan

None.
