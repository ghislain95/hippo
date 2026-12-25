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

The drawing is cut across its length in a **head**, which never bends (28 % of it, with the eye and its lid), and **ten strips**, each an image of its own. A wave goes down the body: at `v`, from 0 at the neck to 1 at the tail, and at the phase `φ`,

`d(v, φ) = 2.97 % × height × v^1.3 × sin(φ − 3.31 v)`

which is that of the mock-up: 8 points at the tail of the scene (268 points high), 2.4 s a loop, half a wave along the body.

**The seam.** The mock-up slides whole strips: twenty of them leave steps of 1.7 points in the outline at 268 points. Here each strip slides **and leans** (`translateX`, `skewX`), so that its lower edge is exactly on the upper edge of the next one. The outline is a line of ten segments:

| Strips that move | Largest angle between two | Off the true curve | Views |
| --- | --- | --- | --- |
| 12 | 2.5° | 0.22 pt | 12 |
| **10** | **2.9°** | **0.25 pt** | **10** |
| 8 | 3.4° | 0.31 pt | 8 |
| 6 | 4.4° | 0.45 pt | 6 |

The angles do not depend on the size.

**The pieces are images, cut by `make art`.** The first version cut the drawing on the phone: a view a strip, which clips the whole image. A view that clips and leans is clipped apart by iOS, in a pass of its own, once a strip and an image (D9). An upright window with the image leaning inside would not do: the whole mascot leans with the scroll (`useDive`), and `reading` sways by 2°. So each pose that has a body is eleven images, a head and ten strips, by ground: 66 files, the pixels of six drawings, and nothing clips. Each strip has a little of the next one, which hides the smoothing of a leaning edge: 1 point, 3 for `diving`, shown down to six times smaller than its images. The cut is at fixed parts of the drawing, the same at every size. A test compares it with `stripsOf`.

**One clock.** `swayOf(...)` (`ui/motion/movements.ts`) gives each strip one CSS animation: 16 stops, linear, the same duration, no delay. Reanimated reads one time for all the animations of a frame (`Common/cpp/reanimated/Fabric/updates/OperationsLoop.cpp`, `resolveTimestamp`, `beginFrame`), so the strips keep in step for as long as they run; a stop has the same two steps in the same order, which are interpolated one by one. `skewX` and `skewY` are known to both (`CSS/interpolation/transforms/operations/skew.cpp`; `ReactCommon/react/renderer/components/view/conversions.h:902,912`).

**No jump.** The loop starts at `φ = π`, where the body is the straightest (3.8 points at most), and that is the shape at rest, with reduced motion and before the first frame. It goes 24 times and stops by itself, 57.6 s, right before `useAmbient` does: never cut on its way.

`mascotPoses` says, by pose, the axis, the part that stays still, the amplitude:

- `awake`: down, 28 % still, whole amplitude; it keeps its rise of 4 points.
- `reading`: down, 28 % still, 70 %: under 2.1 points at the bottom of its book. If the book is seen to bend, `still` goes to 62 %.
- `diving`: along its length, the head at the right end, `translateY` and `skewY`.
- `asleep`: none. It is curled up: it breathes in one view, one image.

`skew` is not in the list of ADR-0056 (« déplacement, échelle, rotation, opacité »). It is one more transform of a prepared image, never drawn again: the decision holds, no new ADR. ADR-0051 only asks for `transform` and `opacity`.

**Two grounds, one place**: `mascotPoses` says which images each pose takes on a light and on a dark ground, whole or in pieces; `Mascot` alone reads it.

`moves={false}` in « Plonger » (`DiveMascot`): its diver gets the strips, still. It undulates with E10-17's change on the library.

*Discarded*: Skia or a mesh (Ghislain, question 1; ADR-0056); whole strips as in the mock-up (steps); one shared value and ten `useAnimatedStyle` (ten worklets a frame where CSS animations run in C++); strips cut on the phone, the first version (above).

### D2 — The sky of the minute

`lookAt(now, scheme): Look` mixes, channel by channel, the two looks around the minute. The six looks do not change, but the horizon of the evening, `#F5E3CF`, warmer as in the mock-up. Their hours are in the spec. `lookOf(moment, scheme)` stays for « Plonger », whose water is that of the afternoon.

**The top of the sky, in the light theme.** From the ink sky of the dawn to the ivory of the morning, and back at dusk, it goes through greys where neither ink nor ivory is readable: from `#687178` to `#838A8E`. So it jumps over them, once each way:

| | Before | After | Written on it |
| --- | --- | --- | --- |
| 7:10 | `#636C74`, ivory, 4.7:1 or more | `#868D91`, ink, 4.7:1 | turns to ink, with the icons and the status bar |
| 19:44 | `#918D84`, ink, 4.7:1 or more | `#6B6C6B`, ivory, 4.7:1 | turns to ivory |

Two steps of 35 and 38 parts in 255, where there were six larger ones. All the rest moves by less than 2 parts a minute, unseen.

Lowest contrast over 1,440 minutes: light theme, sky 4.70, water 5.20, water over the mascot 4.70; dark theme 14.2, 9.1, 7.9. The three floors on the water are those of today. A test goes through every minute.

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
- **Room for them**: the stretch and the end of the dive lift the crest by up to 3.8 points more than its own rise, the hop of « J'ai terminé » by 3.4; the edge it has on a dark ground goes higher still. The scene has 7 points more of air, over the same mascot, rather than smaller movements: those are the ones seen and liked on the iPhone.
- A touch while one plays: ring and tap only. A touch with `depth` over 60, or `covered`: nothing. A scroll that starts there takes the touch back, as for any `Pressable` of a scroll view.
- `ui/haptics`: `tick()`, only from a finger.
- The place of the mascot across the scene is read from one value, `across`, fixed here: bubbles, rings and `ScenePress` take it from there, not from a constant each. The next change only has to move it, for the mascot to come where the water is touched.

### D5 — Bubbles

`Bubbles` (`ui/art/`): twelve circles in four groups and two rings, always mounted, unseen, moved by one shared progress that `burst(count)` sets off. No render of React, no view made by a touch nor by the scroll; the places come from a pure `bubbleAt(seed, t)`. The groups are there twice, set off in turn: a second touch does not put out the bubbles of the first, which rise to the end.

Under water by the scroll: at `depth = (mascot − tail) / 2 / 0.62`, half of the mascot has gone; 171 points on a large iPhone, 140 on the smallest. `useCrossed` already forgives a finger that trembles there. All the groups on the way down, two of them on the way up.

### D6 — The thread is drawn in the rooms, not behind the page

The texts of the edition are written flat on the page: a line from top to bottom would go behind them. The thread is therefore drawn **only in the rooms between the blocks**; it goes on in the mind behind each. A room is always 72 points high, whatever the length of the edition: a long page costs what a short one does, and nothing is measured but the place of each room.

- **`ThreadGap`** (`ui/art/InkThread.tsx`), before each block; it draws nothing and takes nothing outside a `ThreadScope`. `EditionView` puts one between its sections: the previous mornings, which have no scope, do not change. In place of the 16 or 24 points between two blocks: 48 or 56 more a room, 320 on a full page. A room fades into the page over 14 points at its two ends: what goes behind a block is not cut there.
- **The drawing**: one new source, `app/art/ink-thread.svg`, 393 × 72, a stroke of 3 points from 15 % to 85 % of the width, tinted `accent`, mirrored every other room; the first one starts from the right, where the mascot of the scene goes under. Its curve is `crossing(t)` of `ui/motion/line.ts`; a test of `app/art` compares the two, as `dive.test.js` does.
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
- **Where a room is** comes from `Reveal`: `usePlaceInPage()` gives its place in the page and its rank, through the same nested columns, for a view that is followed and never hidden. `usePageScroll` gives the height seen and the end of the page (`onContentSizeChange`).
- A block that comes under the end the user is at moves the end away. The height of the page then slides over the 300 points that the tip follows (`timingOf('move')`), whatever more there is, or the tip would jump back. It goes faster than a mascot can be followed: the swimmer leaves meanwhile, as when the page is thrown (D8). Only when the page grows and is scrolled into its last 300 points, where the end leads the tip: as it opens, higher up, or when a block leaves, the value is set at once.
- Each value is in a `useDerivedValue`, held between 0 and 1, so that a room the tip is not in writes nothing (as `useGlide`).

### D8 — Who swims there

A mascot diving, 48 points long, with **five** strips, two of its ten images each, led by the tip and not by the time: it undulates because the page goes. It is clipped by its room, so it goes under the block above and the block below. It leans with the line, 34° at most, and undulates once every 48 points of the page; so small, its wave is 2.5 times larger, or it would not be seen.

« Never two at once »: a room has it only when the tip comes into it once the page has passed the point where the bar turns to the water, which has then covered the one of the scene. Bound to the room and not to the bar, a page that is scrolled never makes it appear halfway down one. The first room, right under the scene, goes by before: it has its thread, without a mascot. A single tip is in one room at a time.

Thrown, the page has no swimmer. In the middle of a room it goes sideways six times as fast as the page: at the 1.5 points a millisecond of « Plonger » it would jump 73 points an image, more than its length. It leaves (`useTurn`) while a room goes by in less than a tenth of a second, 0.72 point a millisecond, and fades back in where the tip is, in the middle of a room if the page stops there. `useAlongLine` and the thread measure it with the same hook, `useFollowed`, each with its limit. It is the speed of the page, not of the tip, which goes 1.9 times as fast over the last 300 points: measured there, the swimmer would leave the last room at 0.38 point a millisecond, slower than one reads.

Reduced motion: the thread whole, no swimmer. Accessibility text sizes: no `ThreadGap` at all.

### D9 — What it costs, and what is measured

Reanimated writes all the views moved in a frame in one commit (`NativeModules/ReanimatedModuleProxy.cpp`, `performOperations`); a scroll event makes one more. Its cost follows the number of moved views and of their parents (`Fabric/ShadowTreeCloner.cpp`). It runs at 120 a second (`apple/READisplayLink.h`). No layout and no drawing of an image in any of it.

| | Views moved, by frame |
| --- | --- |
| The scene today | 4 |
| By day: 3 waves, bands, glitter in 3, body, 10 strips | 18 |
| Dusk, 20:59 to 21:29: stars and glitter together | 20 |
| Night: asleep, no bands | 10 |
| The scene scrolled | 25 by day, 27 at dusk, in two commits |
| An answer or a passage under water | 7 more for 2 s, 9 when bubbles still rise |
| The page past the scene, scrolled | 8, in the room the tip is in; 0 between two |
| A page thrown | 6 more for 0.2 s as the swimmers leave, then as they are back |
| After a minute, page still, another screen, app behind | 0 |

**Budget**, on the iPhone, release build, at 120 Hz (8.3 ms a frame): 2 ms a frame of the main thread at most while the scene is still, and no hitch seen nor recorded while it is scrolled.

**Measured** on 25 December 2026, iPhone 18 Pro, iOS 27.2.1, release build, invented contents, by day, before the thread:

| | Main thread by image | Graphics chip by image | Hitches |
| --- | --- | --- | --- |
| The scene of before, still, 10 s | 1.48 ms | 1.01 ms | 1, of 12.5 ms |
| This one, still, 10 s | 1.86 ms | 2.00 ms | none |
| This one, scrolled and touched by hand, 32 s | 2.84 ms | 1.82 ms | 5, 62 ms in all: 1.9 ms a second (Apple: good under 5) |
| This one after a minute, untouched | nothing drawn | | |

Still, it is within the budget. Scrolled, it is not: five hitches recorded, where none was asked for. The scene of before was not scrolled for this measure, so what of it is new is not known. Three of the five are of the render server, and that is where the scene costs more: 38 passes off the screen an image instead of 18, 2.0 ms of graphics chip instead of 1.0, about eleven of them for the windows that leaned.

The pose measured was `reading`, between 14:04 and 14:18: a head and ten strips that lean at every moment.

So, before any step down: the pieces are images (D1), and the opacity of the whole path of light, and of the shade, goes to what they are made of. React Native still sets `clipsToBounds` on the view of each image (`RCTImageComponentView.mm`), which has nothing else in it: iOS should not need a pass for that, unproved. That the passes come from the strips is deduced from their number, not proved either.

**Measured again** the same day, with the thread, between 16:22 and 16:50, same iPhone, same pose. Every process was recorded this time, as attaching to one failed: some 100 images a second at rest instead of 115, so the first line, the scene of the table above, is what the others compare with. The recorder tells each hitch twice, for the app and for iOS: they are counted once here.

| | Main thread by image | Graphics chip by image | Hitches |
| --- | --- | --- | --- |
| The scene before the thread, still, 7 s | 1.90 ms | not read | 1, of 12.5 ms |
| With the thread, still, 10 s | 2.55 ms | 1.53 ms | none |
| Its rooms taken out of the page off the screen, still, 7 s | 2.30 ms | not read | none |
| The blocks kept to themselves too, scrolled, thrown and touched by hand, 31 s | 3.12 ms | 1.60 ms | 3, 37.5 ms in all: 1.2 ms a second |

The cut pieces did what was hoped: 25 passes off the screen an image instead of 38. The thread moves nothing at rest, and still cost 0.6 ms an image, for what it adds to the page. After each commit React Native goes through every native view of the page (`RCTScrollViewComponentView.mm`, `_remountChildren`), and compares the content of every block that does not keep it to itself (`sliceChildShadowNodeViewPairs.cpp`). Hence, with nothing changed on screen:

- a room has `removeClippedSubviews` and holds one view: off the screen, one view is gone through for it. For a drawing only: VoiceOver does not find what is out of the page;
- a `RevealColumn` is never flattened (`collapsable={false}`): a block that did not change is not looked into.

**Not known**: what the second brings at rest, its recording failed; how the scene of before scrolled, as it never was for a measure.

**The budget is not met**: 2.30 ms at rest instead of 2, three hitches in the scroll instead of none, one or two images each. No step below is taken. Each takes away something that moves; Ghislain, with it in hand, found nothing heavy, and asked that nothing that lives leaves. 1.2 ms a second is what Apple calls good (under 5).

Read and not taken: `IOS_SYNCHRONOUSLY_UPDATE_UI_PROPS` of Reanimated, which writes on the views without a commit. Its documentation says that a `Pressable` in a view that moves may lose its `onPress`.

**If it has to be lighter, in this order**:

1. glitter, bands and stars drawn still (`LIVELY`);
2. ten strips to six (`STRIPS`, then `make art`: 4.4° between two, hardly seen at 268 points);
3. the strips move for ten seconds after the scene is shown, scrolled or touched, not for a minute;
4. the pieces do not move (`swayOf` not given): the body moves in one block, as today.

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

- **The cost of ten strips that move**: measured before the merge, four steps down.
- **A body that comes in pieces**: eleven images to load instead of one; to look at when the app opens and when the pose changes.
- **A seam seen on a leaning strip**: smoothing is hidden by one point of overlap; to look at closely, at 268 and at 48 points.
- **A tired sea**: the more it moves, the more the minute of `useAmbient` matters. It does not change.
- **`make art` runs on a Mac only**: the PNG is committed, as the others.
- **The rooms add 320 points of scroll** on a full page.

## Migration

None. The order of the tasks keeps each commit shippable: body, sky, touch, bubbles, thread. If the review finds the whole too large, group 5 leaves as a change of its own: nothing before it needs it.

## To measure and to look at on a device

Release build, once, when all is done.

1. `xcrun xctrace record --template 'Animation Hitches'`, attached to the app, for 70 s: the scene still at 9:00 for a minute, then the page scrolled to its end and back, twice. Time of the main thread by frame, hitches, then nothing after the minute.
2. The outline of the body at 268 points, then the swimmer at 48: a seam, a kink, a light line between two strips.
3. The bands under the text in the morning, in full sun; the two minutes where the top of the sky jumps.
4. The four answers, awake, reading, asleep; a scroll that starts on the mascot.
5. The thread on a long edition, on a day with « Rien à lire » and an edition, and at the end of the page.
