# Proposal

Backlog: E10-17 (epic « Refonte visuelle »), first change of « more alive ».

Rules: RG-90, RG-100, RG-122, RG-123, RG-124, RG-151, none of which changes · ADRs: ADR-0051, ADR-0056, ADR-0057. No new ADR.

## Why

Ghislain uses the redesign every day and wrote on 25 December 2026 that nothing alive must ever leave it, and that he wants more of it: the mascot more present, answering, effects on the scroll, light and matter. A research and a mock-up followed.

Today the mascot goes up and down in one block, 4 points each way, and does not see the finger. The sky jumps from one look to the next six times a day. Past the scene, the page of Aujourd'hui has nothing left of the sea.

## What Changes

- **The body of the mascot undulates**, from the neck to the tail, wherever it moves by itself awake, reading or diving (the one of « Plonger » keeps its shape until the change on the library): the same drawing, cut by `make art` into a head and ten strips that slide and lean. No image is redrawn while it moves.
- **The sky and the sea go through the day without a jump**: the colours between two hours are drawn every minute, the sun sets, the moon rises, the stars twinkle, the light glitters under the sun and moves on the water.
- **The mascot answers the finger** in four ways, in turn: a loop, bubbles, a dive, a sway, each with a light tap.
- **It leaves bubbles** as it goes under the water by the scroll, and as it comes back.
- **An ink thread links the blocks** of Aujourd'hui: it is drawn in the room between two of them as the page is scrolled, and the mascot, small, swims at its tip.

**What stays alive, unchanged**: the six looks of the day (one horizon is warmer) and the pose of each hour, the drift of the three waves, the dive and its lean, the blink, the hop of « J'ai terminé », the strip of water with its ink line, the blocks that enter once, « Plonger » with its line and its sleeper, the mascot of the four other places. Their tests are kept as they are; the ones that say how the body moves, and at which hour a look is whole, are written again, with the same rests. A new test, « Nothing that lived has left Aujourd'hui », holds the whole list on one screen.

## Capabilities

### New Capabilities

- `today-thread`: the ink thread between the blocks of Aujourd'hui, and who swims at its tip.

### Modified Capabilities

- `ink-drawings`: the body undulates; the mascot may be seen a second time in Aujourd'hui, never twice at once.
- `today-scene`: colours at every minute, light on the water, an answer to the finger, bubbles.
- `app-motion`: a line of the page may be drawn by the scroll, not only followed.

## Non-goals

- The sea and the mascot at the end of the edition: with E10-15, which draws that end again.
- What the second mock-up of 25 December adds, agreed to in principle, comes in the next changes, so that this one can be read again in one go. For Aujourd'hui: **the mascot that comes where the water is touched** (it would swim behind the date, which `today-scene` forbids: the date, the finger and the four answers have to be thought of together), and **the shadows that follow the sun** (they need the three levels of E10-13 first, and take from here the place of the sun). Everywhere: ink under the finger, titles that rise, strokes, rolling numbers, cards that open, elastic lists, the sea that rises to the review.
- The patterns that slide in the cards of Aujourd'hui: when its cards are drawn again (E10-16).
- The other screens of E10-17: the library, the fiche, the review, the hundredth item.
- A launch screen that undulates: iOS shows a still image there.
- Skia, a video, a new pose, a sound.

## Impact

- **AI cost, private items, persisted data, API contract, migration, prompt and fiche schemas**: none.
- **Dependencies**: none, npm or native. One new drawing, made by `make art` on a Mac; the drawings of `app/assets/art` go from 613 to 679 KB, most of it the body cut in pieces. The app is not rebuilt natively.
- **Battery**: more views move while the scene is seen, for a minute at most, as today. It is measured on the iPhone before the merge, with a budget and four steps down (`design.md`, D9).
- **Order of merges**: `glass-bars` first. Nothing else.
- **What is lost**: 48 or 56 points of scroll for each room of the thread, some 320 on a full page. The night is complete at 22:00, not 21:30.
- **User QA: yes**, by daily use.

## Decided by Ghislain

On 25 December 2026, on an interactive mock-up which he agreed to:

1. **The body undulates with the drawing of today, cut in strips**, without any new dependency (turned down: Skia, a drawing made again in layers).
2. **The ink thread of Aujourd'hui is there at every scroll** (turned down: once a day, or at the end of the page only).
3. **Everything alive in the app stays**: each change says what it touches of it, and a test holds the rest.

4. **Go further, on the texts, the titles, the cards, the shadows and the touches**: a second mock-up, the same day, is the green light to code in that spirit. The body, the sky and the thread are the same on both.

What differs from the mock-up is in `design.md`, « What is not as on the mock-up ».
