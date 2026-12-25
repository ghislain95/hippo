# Proposal

Backlog: E10-17 (epic « Refonte visuelle »), third step of « more alive », first half; takes from E10-13 its three levels of shadow.

Rules: RG-75, RG-90, RG-100, RG-122, RG-124, RG-131, RG-137, RG-151, none of which changes · ADRs: ADR-0051, ADR-0056, ADR-0057. No new ADR.

## Why

On 25 December 2026, after the first mock-up of « Hippo vivant », Ghislain asked to go further on the texts, the titles, the cards that open, the transitions, the shadows, the clicks and the touches. A second mock-up, the same day, is the green light.

Today a control shrinks by 3 % under the finger and says nothing of where it was touched. Every surface lies flat on the page: one shadow exists in the whole app, under the row dragged in « Organiser ». A title comes with its block, as any other text, and nothing sets the head of a block apart from what follows it.

## What Changes

- **A drop of ink spreads from the finger** in what opens something: bounded to what is touched, under half a second, there at the touch only. The shrink at 97 % stays; it shows 130 ms after the touch instead of 50, with the colour and the drop, so that a scroll that takes the touch before then no longer darkens the card it starts on.
- **Three levels of shadow, in ink**: a row, a card, what is held. In the theme, light and dark. What is pressed goes down one level.
- **On Aujourd'hui the shadows follow the sun of the scene**: away from it, longer when it is low, told anew each minute, never animated.
- **Titles rise from behind their line**, once: those of the blocks of Aujourd'hui, and those of a fiche at its first reading.
- **A stroke of ink underlines the title of a block**, drawn by the scroll as the ink thread is.

Where each one applies, screen by screen: `design.md`, D6.

**What stays alive, unchanged**: the whole scene of Aujourd'hui (the body that undulates, the four answers, the bubbles, the sky of the minute, the waves, the glitter, the strip), the ink thread and its swimmer, the hop of « J'ai terminé », the blocks that enter once, the first reading of a fiche, the shrink of what is pressed, the patterns that glide, « Plonger », the deck of the review, the zoom of « Reprendre la lecture », of « Plonger » and of the review. « Nothing that lived has left Aujourd'hui » now holds the thread and its swimmer too, and a second scenario holds the list of what moves by itself: not one view more.

## The cut

The request had a fifth part: **cards that open from their place and come back to it**. It leaves as the next change, `cards-that-open`, right after this one.

- The four effects here are drawing and touch: they change no route, and are read again as one PR of some forty files.
- The fifth is navigation: an alpha API of expo-router, a menu and a zoom on one link, the reset of the stack of the Bibliothèque, a pull that closes against a pull that refreshes, and a question for Ghislain on the cards that leave their list once opened. It fails in other ways and is looked at in other ways.
- It is easier after this one: a card that settles back needs the shadow it settles on.

What was checked for it is kept in `design.md`, « The next change ».

## Capabilities

### New Capabilities

- `ink-relief`: the three levels of shadow, which surface has which, and the sun of Aujourd'hui.

### Modified Capabilities

- `app-motion`: a drop from the finger; the press, shown 130 ms after the touch; a title that rises; the drop and the title still with reduced motion.
- `ink-drawings`: the stroke under the title of a block.
- `today-scene`: the head of « À lire » enters with its block; what lived there is held with the thread, and nothing more moves at rest.
- `item-fiche`: the titles of a first reading.

## Non-goals

- **Cards that open from their place, the card that settles, the tile that parts its neighbours**: `cards-that-open`.
- Paragraphs that take their ink, the cover that folds: `living-fiche`. The card of the review that leans, numbers that roll, relief in the review: `living-review`.
- The news as cards (E10-15), the elastic list (E10-16), « Corriger » and « Ranger » in one sheet (E10-14).
- Relief in forms, sheets and Réglages; on glass, whose material is iOS's (ADR-0057); in the water of « Plonger ».
- Titles that rise on the screens opened many times a day, and the large titles of the native bars, which iOS draws.
- A sound, a new haptic, Skia, a shadow that moves by itself.

## Impact

- **AI cost, private items, persisted data, API contract, migration, prompt and fiche schemas**: none.
- **Dependencies**: none, npm or native. One small drawing more, made by `make art` on a Mac. The app is not rebuilt natively.
- **Battery**: nothing more moves by itself. A drop is two views for half a second. A shadow is one still layer a surface, with a limit in the lists (`design.md`, D7). Not measured on a device, at Ghislain's request: the limits are counted by tests.
- **What is lost**: some 12 points of height for each title with a stroke. A colour a little darker under the finger, for half a second.
- **Order of merges**: none; `living-today` is merged.
- **User QA: yes**, by daily use.

## Decided by Ghislain

On 25 December 2026, on the second interactive mock-up:

1. **Go further, on the texts, the titles, the cards, the shadows and the touches**: green light to code in that spirit.
2. **Nothing alive leaves**: each change says what it touches of it, and a test holds the rest.
3. **No measure on his iPhone**: he says from daily use what is heavy.

What differs from the mock-up is in `design.md`, « What is not as on the mock-up ».
