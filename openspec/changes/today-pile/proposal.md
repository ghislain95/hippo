# Proposal

Backlog: E10-16 (epic « Refonte visuelle »), its first half: « À lire », the links under the edition, « À jour ». The other half (« Nouvelles suivies », « Ta veille », the card of a proposal) is `news-screens`.

Rules: RG-100 and RG-137, rewritten where the pile changes them; RG-122, RG-124 and RG-128, one sentence each (the ways out of the edition, tiles in place of lines); RG-97, RG-101, RG-126 and RG-151, which do not change · ADRs: ADR-0018, ADR-0051, ADR-0057. No new ADR, no new rule: RG-159 and ADR-0062, kept for this change, are not used.

## Why

On 25 December 2026 Ghislain agreed to two interactive mock-ups. Three points of their audit are about Aujourd'hui.

- « Lu » and « Épingler » float under each of the five cards of « À lire »: ten buttons on one screen, for five cards that all look like the one to read.
- The three ways out of the edition are three grey lines in the middle of the page, that nobody takes for doors.
- « À jour » is said on four screens, all day, to say that there is nothing to say.

And the list of Aujourd'hui scrolls as one block, where the Bibliothèque now has some spring.

## What Changes

- **« À lire » is a pile of cards.** The one on top is swiped with the gestures of the review: it follows the finger, leans, says the action in its colour, and goes past a third or when it is thrown. The actions stay those chosen in Réglages. The two buttons are there once, for the card on top. Touched, it opens by growing, as today.
- **How many are left, and the others**: « 1 sur 5 » beside the buttons, which also brings the next card without doing anything to this one; « Tout voir (n) » stays.
- **The pile fans out** as it comes up the screen, as on the mock-up: the two cards behind show above, turned a little each way.
- **Three tiles under the edition**: « Nouvelles suivies », « Matins précédents », « Régler ta veille ».
- **The line of the sync is silent when all is well**: it is there when something is sent, waits or fails, and for a sync only if it lasts. On Aujourd'hui, the shelves, a list and « Courses ».
- **Aujourd'hui has the spring of the Bibliothèque**: scrolled fast, its blocks spread by some points and come back.

**What stays alive, unchanged**: the scene (the sea by the hour, the mascot that undulates and answers the finger, the bubbles), the ink thread and its small seahorse, « Reprendre la lecture », the item that comes back up, the entrances, the strokes under the titles, the shadows that follow the sun, the drop of ink. Their tests are kept as they are, but those that count the cards of « À lire »; one more test holds all of it on one screen.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `today`: « À lire » is a pile, gone through without an action, that fans out; the first card does not lead any more; the page is stretched by a fast scroll.
- `item-gestures`: the gestures of the card in front, its buttons once, VoiceOver on one card.
- `edition-screen`: the ways out of the edition are tiles.
- `app-shell`: the line of the sync is silent when all is well. `library-shelves` and `shopping-list-screen` follow.
- `card-opening`: what Aujourd'hui shows under a fiche that opens and closes.
- `app-motion`, `ink-relief`: what was said of the card of the review is said of the card in front of a pile; the blocks of Aujourd'hui follow the speed of the scroll.
- `today-thread`: a room moves with its block under a fast scroll.
- `today-scene`: « À lire » enters its title, then its pile, no longer each of its cards.
- `settings-screen`: the note of « Gestes de « À lire » » says « sous le paquet », no longer « sous chaque carte ».

## Non-goals

- « Nouvelles suivies », « Ta veille » and the card of a proposal: `news-screens`.
- The swipes of an event of the edition, and those of « Reprendre la lecture »: as they are.
- A setting to pass a card by a swipe: the two sides are the actions of RG-137.
- « Tout voir » and the list it opens: as they are.
- A new dependency, a new drawing, a sound.

## Impact

- **AI cost, private items, persisted data, API contract, migration, prompt and fiche schemas**: none. The pile sends what the cards sent: one item write for each action (RG-12, RG-102).
- **Dependencies**: none.
- **Shared bricks**: `ui/motion/CardDeck` and its pan learn that a card may leave by the left, stay on the right, or fan out; the review keeps what it had, its tests as they are but for the shape of one argument. `ui/motion/ElasticReveal` is new, and `ui/motion/elastic` as it was; `ui/art/InkThread` adds the spring to its rooms.
- **Battery**: three cards drawn instead of five. While a finger scrolls fast, one transform more for each block in sight.
- **What is lost**: the five titles seen at once. « Tout voir » lists them all.
- **User QA: yes**, by daily use, after a pass on the simulator by the mother session. The pull request is not merged by itself.

## Decided by Ghislain

On 25 December 2026, on the mock-ups « Hippo vivant » and « Cartes »: « À lire » as a pile with the gestures of the review and the buttons once, the three tiles, a word on the sync only when it sends, waits or fails, a list with some spring, and nothing alive leaves.

## Decided here, to confirm by use

- **« 1 sur 5 › » passes the card without an action.** Neither the mock-ups nor RG-100 say how to see the second card without marking the first read. A swipe is taken on both sides by RG-137. It writes nothing.
- A card marked read goes off by the side of its action; one that is pinned, annotated or corrected comes back in front.
- An item newer than the whole pile comes in front of it.
- A sync says « Synchronisation… » only after two seconds: said and gone at each opening, it would move the page twice.
- The date of the copy when all is well is in Réglages, « Dernière synchro », where it already was. Offline, the line still says it.
