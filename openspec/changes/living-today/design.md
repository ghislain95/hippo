# Design

## Context

- `Mascot` (`ui/art/Mascot.tsx`) is one `Image` in one `Animated.View` that rises, breathes or sways by a CSS animation of Reanimated. `useAmbient` says when it may: screen shown, app in front, in sight, a minute, no reduced motion. `TodayScene` asks it once for the whole scene.
- `lookOf(moment, scheme)` gives six fixed looks (`features/today/scene/moments.ts`); the scene is already drawn again each minute (`useNow('minute')`).
- `useDive` moves the mascot by 0.62 of the scroll. `Reveal` knows where each block of the page is, through nested columns.
- « Plonger » has a line drawn beforehand and what swims along it: `ui/motion/line.ts`, `useAlongLine`.

**Touched**: `app/src/ui/art/` (`Mascot`, `mascotPoses`, `Bubbles` and `InkThread` new), `app/src/ui/motion/` (`movements`, `Reveal`, `thread.ts` new), `app/src/features/today/` (`scene/`, `TodayScreen`, `usePageScroll`), `app/src/features/edition/EditionView.tsx`, `app/art/` (`ink-thread.svg` new), `app/assets/art/`. **No change** to `api/openapi.yaml`, the backend, the schema of the copy, a prompt or a fiche schema; no migration; no dependency. No request is added or changed: `user_id`, private items and the budget are not on the paths touched, and nothing here logs.

Conventions followed: conventions-app, « Interface » (movement, bars at the bottom), testing, « Mouvement qui dure » and « Un écran entier avec le vrai moteur ».

## Goals / Non-Goals

**Goals:** a body that lives, a sea of the minute, an answer to the finger, a page that has the sea of its scene; as still and as cheap as today once a minute has passed or the finger has stopped.

**Non-Goals:** those of the proposal.

## Decisions

### D1 — The body is ten strips that slide and lean

The drawing is cut across its length in a **head**, which never bends (28 % of it, with the eye and its lid), and **ten strips**, each a `View` that clips the same image at its own place. A wave goes down the body: at `v`, from 0 at the neck to 1 at the tail, and at the phase `φ`,

`d(v, φ) = 2.97 % × height × v^1.3 × sin(φ − 3.31 v)`

which is that of the mock-up: 8 points at the tail of the scene (268 points high), 2.4 s a loop, half a wave along the body.

**The seam.** The mock-up slides whole strips: twenty of them leave steps of 1.7 points in the outline at 268 points. Here each strip slides **and leans** (`translateX`, `skewX`), so that its lower edge is exactly on the upper edge of the next one. The outline is a line of ten segments:

| Strips that move | Largest angle between two | Off the true curve | Views |
| --- | --- | --- | --- |
| 12 | 2.5° | 0.22 pt | 12 |
| **10** | **2.9°** | **0.25 pt** | **10** |
| 8 | 3.4° | 0.31 pt | 8 |
| 6 | 4.4° | 0.45 pt | 6 |

The angles do not depend on the size. Edges are at whole points; each strip goes one point further under the next one, which hides the smoothing of a leaning edge.

**One clock.** `swayOf(...)` (`ui/motion/movements.ts`) gives each strip one CSS animation: 16 stops, linear, the same duration, no delay. Reanimated reads one time for all the animations of a frame (`Common/cpp/reanimated/Fabric/updates/OperationsLoop.cpp`, `resolveTimestamp`, `beginFrame`), so the strips keep in step for as long as they run; a stop has the same two steps in the same order, which are interpolated one by one. `skewX` and `skewY` are known to both (`CSS/interpolation/transforms/operations/skew.cpp`; `ReactCommon/react/renderer/components/view/conversions.h:902,912`).

**No jump.** The loop starts at `φ = π`, where the body is the straightest (3.8 points at most), and that is the shape at rest, with reduced motion and before the first frame. 2.4 s goes 25 times in a minute: `useAmbient` stops it where it started, to less than a point (a timer two frames late moves the tail by 0.4).

`mascotPoses` says, by pose, the axis, the part that stays still, the amplitude:

- `awake`: down, 28 % still, whole amplitude; it keeps its rise of 4 points.
- `reading`: down, 28 % still, 70 %: under 2.1 points at the bottom of its book. If the book is seen to bend, `still` goes to 62 %.
- `diving`: along its length, the head at the right end, `translateY` and `skewY`.
- `asleep`: none. It is curled up: it breathes in one view, one image.

`skew` is not in the list of ADR-0056 (« déplacement, échelle, rotation, opacité »). It is one more transform of a prepared image, never drawn again: the decision holds, no new ADR. ADR-0051 only asks for `transform` and `opacity`.

**The image** is decoded once for all the strips: `imageNamed` keeps one `UIImage` by asset (`Libraries/Image/RCTLocalAssetImageLoader.mm:39`). In a development build it comes from Metro, through a cache of 2 MB an image (`RCTImageCache.mm:21`), under which the drawings of 2.2 MB are decoded once a strip: measure in release only.

`moves={false}` in « Plonger » (`DiveMascot`): its diver gets the strips, still. It undulates with E10-17's change on the library.

*Discarded*: Skia or a mesh (Ghislain, question 1; ADR-0056); whole strips as in the mock-up (steps); one shared value and ten `useAnimatedStyle` (ten worklets a frame where CSS animations run in C++); strips cut by `make art`, kept as the way out if clipping is what costs (D9).

### D2 — The sky of the minute

`lookAt(now, scheme): Look` mixes, channel by channel, the two looks around the minute. The six looks do not change, but the horizon of the evening, `#F5E3CF`, warmer as in the mock-up. Their hours are in the spec. `lookOf(moment, scheme)` stays for « Plonger », whose water is that of the afternoon.

**The top of the sky, in the light theme.** From the ink sky of the dawn to the ivory of the morning, and back at dusk, it goes through greys where neither ink nor ivory is readable: from `#687178` to `#838A8E`. So it jumps over them, once each way:

| | Before | After | Written on it |
| --- | --- | --- | --- |
| 7:10 | `#636C74`, ivory, 4.7:1 or more | `#868D91`, ink, 4.7:1 | turns to ink, with the icons and the status bar |
| 19:44 | `#918D84`, ink, 4.7:1 or more | `#6B6C6B`, ivory, 4.7:1 | turns to ivory |

Two steps of 35 and 38 parts in 255, where there were six larger ones. All the rest moves by less than 2 parts a minute, unseen.

Lowest contrast over 1,440 minutes: light theme, sky 4.70, water 5.20, water over the mascot 4.70; dark theme 14.2, 9.1, 8.0. The three floors on the water are those of today. A test goes through every minute.

**The sun and the moon.** `sunAt(now)` lets `up` go under 0, to −1 where the outer ring is wholly behind the far sea: sun up from 4:30 to 5:00, on its path of today, down from 19:35 to 20:05; moon up from 20:05 to 21:35, down from 3:00 to 4:30. One changes into the other while neither is seen. `starsAt(now)` gives the opacity of the stars.

**The bar.** `SceneBar` is a `memo` that takes `ground` and `written`, no longer the whole look: iOS builds its items again twice a day, not each minute. `SceneStrip` and `scene-pull` take the look of the minute.

### D3 — Light on the water

- **Stars**: the nine of today, in three groups that twinkle by their opacity, out of step.
- **Glitter**: seven dashes, in three groups, on the far and the middle sea, in the layer of the sun: they follow its place of the hour and its share of the scroll. `scaleX` and `opacity`. None while `up` is under 0.
- **Bands of shade**: one view wider than the scene, a gradient of ink at 14 % (`backgroundImage`, as the sky), that slides under the text and above the front sea. The mock-up *lightens* the water: at 5.2:1 in the morning there is no room for that under a text. What is between two bands of shade reads as light, and the contrast only rises, from 5.2 to 6.0:1. None at night, where they would not be seen (1.03:1).

At rest, with no reduced motion needed: all are drawn, still.

### D4 — An answer to the finger

- `ScenePress`: a plain `Pressable` over the part of the mascot above the water, 44 points at least, `DECORATION` (hidden from VoiceOver), `accessible={false}`. It is not `ui/motion/Pressable`: it is no control and does not give way at 97 %.
- `useAnswers()` plays one of four on one shared value, in a view between the dive and the drawing: the dive, the rise, the strips and the hop go on under it. 900, 620, 1,900 and 900 ms, as on the mock-up; the way down is the height above the water plus 20 points, to go wholly under. The counter lives as long as the screen, and is not kept.
- A touch while one plays: ring and tap only. A touch with `depth` over 60, or `covered`: nothing. A scroll that starts there takes the touch back, as for any `Pressable` of a scroll view.
- `ui/haptics`: `tick()`, only from a finger.
- The place of the mascot across the scene is read from one value, `across`, fixed here: bubbles, rings and `ScenePress` take it from there, not from a constant each. The next change only has to move it, for the mascot to come where the water is touched.

### D5 — Bubbles

`Bubbles` (`ui/art/`): twelve circles in four groups and two rings, always mounted, unseen, moved by one shared progress that `burst(count)` sets off. No render of React, no view made by a touch nor by the scroll; the places come from a pure `bubbleAt(seed, t)`.

Under water by the scroll: at `depth = (mascot − tail) / 2 / 0.62`, half of the mascot has gone; 171 points on a large iPhone, 140 on the smallest. `useCrossed` already forgives a finger that trembles there. All the groups on the way down, two of them on the way up.

### D6 — The thread is drawn in the rooms, not behind the page

The texts of the edition are written flat on the page: a line from top to bottom would go behind them. The thread is therefore drawn **only in the rooms between the blocks**; it goes on in the mind behind each. A room is always 72 points high, whatever the length of the edition: a long page costs what a short one does, and nothing is measured but the place of each room.

- **`ThreadGap`** (`ui/art/InkThread.tsx`), before each block; it draws nothing and takes nothing outside a `ThreadScope`. `EditionView` puts one between its sections: the previous mornings, which have no scope, do not change. In place of the 24 points between two blocks: 48 more a room, 290 on a full page.
- **The drawing**: one new source, `app/art/ink-thread.svg`, 393 × 72, a stroke of 3 points from 15 % to 85 % of the width, tinted `accent`, mirrored every other room. Its curve is `crossing(t)` of `ui/motion/line.ts`; a test of `app/art` compares the two, as `dive.test.js` does.
- **Its side** is given by its rank among the rooms laid out, from top to bottom: a block that goes away leaves no two crossings on the same side.
- **How it is drawn**: two views, a frame that slides up and clips, its content that slides down as much. `transform` alone, no image drawn again.

### D7 — The tip follows the finger

`ui/motion/thread.ts`, pure, on the UI thread:

```ts
/** How far down the page the ink is, for a page scrolled by `distance`, of `end` at most. */
function tipOf(distance: number, visible: number, end: number): number;
/** How much of a crossing is drawn, from 0 to 1. */
function drawnOf(tip: number, top: number, height: number): number;
```

- The tip is at 60 % of what is seen of the page, and goes down to all of it over the last 300 points: the last rooms are always drawn at the end, and a page that does not scroll has its thread whole.
- On the mock-up it follows with a delay. Not here: « it stops when the finger stops » (the rule of « Plonger »), and nothing runs once the page is still.
- **Where a room is** comes from `Reveal`: `useShowsAt()` gives `showsAt` and `onLayout`, through the same nested columns, for a view that is followed and never hidden. `usePageScroll` gives the height seen and the end of the page (`onContentSizeChange`).
- Each value is in a `useDerivedValue`, held between 0 and 1, so that a room the tip is not in writes nothing (as `useGlide`).

### D8 — Who swims there

A mascot diving, 48 points long, with **five** strips led by the tip and not by the time: it undulates because the page goes. It is clipped by its room, so it goes under the block above and the block below. It turns to the side of the crossing.

« Never two at once »: it is seen only once the bar has turned to the water (`onWater`), which has then covered the one of the scene. The first room, right under the scene, goes by before: it has its thread, without a mascot. A single tip is in one room at a time.

Reduced motion: the thread whole, no swimmer. Accessibility text sizes: no `ThreadGap` at all.

### D9 — What it costs, and what is measured

Reanimated writes all the views moved in a frame in one commit (`NativeModules/ReanimatedModuleProxy.cpp`, `performOperations`); a scroll event makes one more. Its cost follows the number of moved views and of their parents (`Fabric/ShadowTreeCloner.cpp`). It runs at 120 a second (`apple/READisplayLink.h`). No layout and no drawing of an image in any of it.

| | Views moved, by frame |
| --- | --- |
| The scene today | 4 |
| By day: 3 waves, bands, glitter in 3, body, 10 strips | 18 |
| Dawn and dusk: the same with 3 groups of stars | 21 |
| Night: asleep, no bands | 10 |
| The scene scrolled | 25 at most, in two commits |
| An answer or a passage under water | 7 more, for 2 s |
| The page past the scene, scrolled | 8, in the room the tip is in; 0 between two |
| After a minute, page still, another screen, app behind | 0 |

**Budget**, on the iPhone, release build, at 120 Hz (8.3 ms a frame): 2 ms a frame of the main thread at most while the scene is still, and no hitch seen nor recorded while it is scrolled. Unverified until measured.

**If it is over, in this order**, each one a constant:

1. ten strips to six (4.4° between two, hardly seen at 268 points);
2. glitter, bands and stars drawn still;
3. the strips move for ten seconds after the scene is shown, scrolled or touched, not for a minute;
4. no strips: the body moves in one block, as today. That way stays in the code, since `asleep` takes it.

If the time is in the render server and not in the app (clipping of leaning views, unverified), the strips are cut by `make art` instead of by the view: eleven images a pose, no clip, same movement.

## What is not as on the mock-up

- Strips that lean as well as slide: the outline of the mock-up has steps at the size of the app.
- The top of the light sky jumps twice a day, for what is written on it. In the dark theme the sky stays dark by day, as today; the mock-up shows it light.
- Shade in the water, not light.
- No delay between the finger and the thread; no mascot in the first room.
- The loop is made in place, without rising: the mascot is larger here, it would leave the scene.
- The sea at the end of the page is not here (E10-15), nor what the second mock-up adds (`proposal.md`, « Non-goals »).

## Vocabulary

- **Fil d'encre** (`InkThread`, `ThreadGap`): new, to the glossary. The line that the scroll draws between the blocks of Aujourd'hui. Not the « ligne d'encre » (`InkLine`), which ends a surface.
- **Moment**: made precise. It gives the pose, and a look the scene has at one hour; between two, the scene mixes them.

## Risks

- **The cost of eleven clipped images**: unverified, measured before the merge, four steps down.
- **A seam seen on a leaning strip**: smoothing is hidden by one point of overlap; to look at closely, at 268 and at 48 points.
- **A tired sea**: the more it moves, the more the minute of `useAmbient` matters. It does not change.
- **`make art` runs on a Mac only**: the PNG is committed, as the others.
- **The rooms add 290 points of scroll** on a full page.

## Migration

None. The order of the tasks keeps each commit shippable: body, sky, touch, bubbles, thread. If the review finds the whole too large, group 5 leaves as a change of its own: nothing before it needs it.

## To measure and to look at on a device

Release build, once, when all is done.

1. `xcrun xctrace record --template 'Animation Hitches'`, attached to the app, for 70 s: the scene still at 9:00 for a minute, then the page scrolled to its end and back, twice. Time of the main thread by frame, hitches, then nothing after the minute.
2. The outline of the body at 268 points, then the swimmer at 48: a seam, a kink, a light line between two strips.
3. The bands under the text in the morning, in full sun; the two minutes where the top of the sky jumps.
4. The four answers, awake, reading, asleep; a scroll that starts on the mascot.
5. The thread on a long edition, on a day with « Rien à lire » and an edition, and at the end of the page.
