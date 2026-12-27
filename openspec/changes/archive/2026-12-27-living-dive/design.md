# Design

## Context

See `proposal.md` for why. What is there today, and what it holds us to:

- `DiveScreen` is a `FlatList` over the water. Under it, in the order they are drawn: `DiveWater` (the sea, then the night, whose opacity follows the scroll), then the page (`dive-page`, which `useLeap` fades and moves): the line, the mascot, the list. Over it, a strip of the same water, as high as the native bar, hides what slides under the clock: the water is drawn twice, with one style.
- Every place is known before anything is drawn (`placesOf`): the line, the stops, the height at which the mascot is (`places.mascot` under the bar), the darkness of each stop. At the accessibility sizes `places` is null: a plain list, on the plain water.
- `useAlongLine` holds the mascot on the line by `translateX` alone, at one height of the screen. `ThreadMascot` (Aujourd'hui) already bends five strips cut from the same drawing by the way made (`leanOf(strip, AT_REST + 2π · way / beat)`).
- `useAmbient` says when a decoration may move: screen focused, app in front, a minute at most, never with reduced motion.
- Ivory on the sea of the surface is at 5.20:1 in the light theme (`light.test.ts`). Any light laid over it takes from that.
- iOS draws a view with an opacity under 1 and several children in a pass apart: the new renderer never sets `allowsGroupOpacity` (only the old one does, `RCTComponentData.mm:95`, `RCTViewManager.m:203`, react-native 0.88.2), and its default is yes. That is what the engine itself does on 0.88.2 with an opacity that changes, besides: it draws the background of the view again, gradient and round border included, at each image (`RCTViewComponentView.mm:357`, `:736`, `:1289`); a transform changes nothing but the place (`:423`). **An opacity that follows the scroll goes on views without children, and never on the one that has the gradient or the border.**

**Touched**: `app/src/features/library/dive/` (the screen; `Rays`, `Dust`, `Halo`, `WakeBubbles`, `SurfaceButton` new); `app/src/ui/motion/` (`useCarried`, `useSwim`, `useWake` new; `movements`: one entry, `climb`); `app/src/ui/art/` (`SwimmingBody` new, taken out of `ThreadMascot`; `Mascot` exports its eyelid); `app/src/ui/glass/` (`ground` on `Glass`, `BarControl`, `BarButton`); `app/src/features/navigation/useSeen.ts`. **No change** to `api/openapi.yaml`, the backend, the copy, a prompt or a fiche schema; no migration; no dependency; no image. No request is added or changed: `user_id`, private items and the budget are not on the paths touched, and nothing here logs.

Conventions followed: conventions-app, « Interface » (movement, reduced motion, bars at the bottom); testing, « Mouvement ».

## Goals / Non-Goals

**Goals:** a water that lives by the scroll, at a cost that does not grow with the library: the same number of views and of functions an image for one stop or for sixty.

**Non-Goals:** those of the proposal. No new kind of drawing: circles, gradients and the images the app has.

## Decisions

### D1 — The surface is darker, and the rays bring its green back

Light on a light water cannot be read through: at 5.20:1, ivory rays at a tenth already take the titles to 4.3. So the water is darkened first: `waterOf(scheme)` is the sea of Aujourd'hui under a quarter of the night (`SHADOW = 0.24`). Ivory on it is at 6.9:1 in the light theme, 10.6 in the dark one. A ray, at 0.15 in its middle, brings it back to about the green of today: what one saw as the colour of the water becomes its light.

- `darknessOf` does not change: 0 for the current month, 1 at the bottom, and the same month has the same light in any library. Only the base changes, in both `DiveWater` and at the accessibility sizes, and before the copy answers: no flash when it does.
- The rays are under the night, the halo over it: they are never both strong. Worst cases computed over every darkness, in both themes, with the rays whole: 4.85:1 on the water, the rays and the halo; the test decides (`light.test.ts`), the values are written in `light.ts` and nowhere else.
- A grain is 2 to 5 points wide, smaller than a letter: 3:1 at least under the ivory, the threshold of what is not a text. The nearest grains are at 0.24: 3.08:1 at worst.

*Discarded*: bands of shade as in the scene of Aujourd'hui (`Shade`): the same contrast, but it reads as clouds, not as light; the rays over the page, on the cards too (the titles of the cards would lose their own contrast).

### D2 — The rays

`Rays`: five views without children, each with one `radial-gradient(50% 100% at 50% 0%, …)` written in the ink itself, as `Shade` does. An ellipse from the top fades on its sides and at its foot by itself: no blur, no mask. Their places are shares of the width, those of the mock-up; they open like a fan of 7° a ray, and start half a ray apart at least on the narrowest iPhone, so that two never add up to more than one.

- The group leaves slower than the page (`useParallax`, -0.18 of the way), and each ray sways about its top (`swingOf`, ±3.5°, its own duration, one to the left as the next one goes to the right). Transforms alone.
- `swingOf` (`movements.ts`) is `ambientOf` without end, which one stops and never takes away, as the sea of the library did by hand: a ray put back at its place while a fiche comes over it would be seen to jump by twenty points.
- `dive-water` is cut at its edges, as its strip is: the rays go past them, and beside the screen that comes in there is the one it covers.
- **They fade under a veil**: a plain view of the colour of the surface, between them and the night, whose opacity is `distance / 900`, up to 1. What is seen is the same as if they faded, and nothing that has a gradient is drawn again.
- `useLight` (`useNight` before) holds and releases the night and the veil together during a leap: both are the light. The way of the group is that of the veil, and not of the scroll, or a leap from the surface would take the rays away at once.
- Once the veil is whole, `useAmbient` is `covered` for them: they do not sway behind it.
- **Drawn twice**, for the page and for the strip under the bar, as the night is: a ray cut at the bar would show the strip. The strip clips them, along its own edges.
- With reduced motion `useParallax` is still and `moves` false: in place, and fading.

*Discarded*: an opacity on each ray (ten gradients of 760 points drawn again at each image, over the first screen); on their group (iOS would draw it apart, twice).

### D3 — The dust, and a scroll that never jumps

`Dust`: three layers (far, middle, near) of 12, 9 and 6 grains, each layer drawn twice, one period under the other: 54 views without children nor image, a round corner and a colour. The period is a little more than the height of the window, so that a grain is seen once. A layer is moved whole: three functions an image, whatever the number of grains.

- Their places come from a sequence that spreads points evenly (two irrational steps), not from chance: the same at each start, no clump, nothing to store.
- **Their strength is in their colour, and does not follow the scroll**: the same grain is seen more and more as the water darkens around it. An animated opacity would be on 54 views, or on three groups each drawn apart by iOS.
- `useCarried(distance)` (`ui/motion/`) adds up the scroll, each step capped at 60 points: a thrown screen streams, a list sent elsewhere moves the dust by one step at most. The place of a layer is `carried × share` modulo its period, always counted up from it, since the way is negative as soon as one goes back above where one came in (shares 0.2, 0.42, 0.72). So the dust has no place of its own at the top of the screen: nothing tells two of its places apart, and `app-motion` says so.
- `stream(by)` adds a movement of its own to it: what makes the climb (D6).
- They float by themselves: `swingOf` on a view in each layer, a few points up and down, each depth at its pace.
- Not in the strip: a grain behind the clock would look like a dead pixel.
- Not drawn with reduced motion.

*Discarded*: an image of dust repeated by `resizeMode="repeat"`: iOS tiles it (`RCTImageComponentView.mm:162`), at the size of its pixels, so that it would need a file by density, the first of the app; 34 grains each with its own function, as on the mock-up.

### D4 — The halo

`Halo`: a view without children, a circle in `radial-gradient`, `#7DBDB8` at 0.42 in its middle, 0.13 at a bit more than half, 0 at its edge. Its radius is `places.mascot`, the height of the mascot under the bar: it ends right where the strip starts, and needs no second drawing.
- Two views: the outer one has its place and its strength, the inner one swells and has the gradient, which iOS would draw again at each change of an opacity of its own.
- In `DiveScene`, first of what is on the page: under the line and the mascot, over the dust, and it leaves with the page during a leap.
- Across, `xAt` of the line, as the mascot. At the bottom the line ends in the middle, at the height of the one that sleeps, which is in the list: the halo goes up with it when the page is pulled past its end, by `min(0, places.bottom.y - distance)`.
- Strength: `(darkness - 0.12) × 1.5`, from 0 to 1, times whether the mascot is seen (`followed`, by the same `turn`).
- ±4 % of its size while the screen is seen (`swingOf`).
- With reduced motion no mascot dives: a still halo is drawn behind the sleeper, in `DiveBottom`.

### D5 — The body and the wake

**`SwimmingBody`** (`ui/art/`): the head and the strips of a pose, bent by a `phase` it is given. It is what `ThreadMascot` draws today, taken out as it is: `ThreadMascot` keeps its size, its bend, its test names and its tests, unchanged. The one of « Plonger », 104 points wide, has five strips of two images too: with a tail that goes 5 points aside, each is off the curve by a quarter of a point. It blinks as the others do while the screen is seen: `Mascot` exports its eyelid.

**`useSwim(way, { beat, moves })`** (`ui/motion/`): `phase = AT_REST + 2π · way / beat + idle`. `beat` is 180 points: four strokes a screen. `idle` runs by itself while `moves`, one turn in 2.4 s as the other mascots, at an even pace, and is stopped where it is: the body neither starts nor stops with a jump. The scroll and the minute add up, so nothing has to be handed over between them. Once the screen is at its bottom, `moves` is false: nobody sees this body any more.

**`useWake(distance, height, { line, seen })`** (`ui/motion/`): six bubbles, used in turn. Each time the mascot has made 22 points on the line, the oldest one is put where it was, in the page, and lives 900 ms at most: it rises by 14 points, grows a little, fades. It fades by the way made since, too, to nothing after the 132 points of the six: at more than some 150 points a second a bubble is taken back before its time, and would go out at once. It is held by the page (`at - distance`), so that it goes away with it: above on the way down, under on the way up, without anything that knows which way one goes. Nothing runs once the last one is gone.

- Nothing is left while the screen is thrown (`followed`), nor when the distance changes by more than 200 points at once: a leap, or a list sent somewhere.
- Each is a thin ivory ring as those of `Bubbles`, a few points beside the line, alternately; its movement and its opacity are on a view around it, as there.
- Drawn over the line, under the mascot, in the room it already has: they meet no text that the mascot does not.

*Discarded*: a tail of bubbles stretched by the speed (as `useElastic` for a list): it folds back into the mascot when the finger stops, as a spring would, not as water.

### D6 — « Remonter », and the climb

`SurfaceButton`: a `BarButton` (`arrow.up`, « Remonter », `ground="dark"`, its name for VoiceOver by a new `accessibilityLabel`) in the middle of a `FloatingBar`, `gone` until the surface is out of sight. It is of the width of its text, in a row that takes no touch: a `BarButton` alone grows to both sides. It is drawn over the water and the strip, beside `dive-page` and not in it: a leap puts that one at an opacity of 0, under which iOS draws no glass.

- **When**: `useCrossed(distance - from)` with `from = min(height of the window under the bar, places.bottom.y - 40)`: the second term is the bottom as `useArrived` has it, for a library shorter than a screen. React is told once each way (`useTold`), in a component of its own: the list is not drawn again.
- **`ground` on `Glass`, `BarControl`, `BarButton`**: the same prop, with the same meaning, as on `Button` and `Mascot`. Without it nothing changes for the bars that exist.
- **No `PageFade`**: it fades the page into its own colour, and this one changes with the depth; one pill of the width of its text hides nothing.
- **The tabs leave**: `useWithoutTabs`, and `useBottomInset` for the end of the page. A tab bar and a bar of actions would be two glasses one over the other, which ADR-0057 discards. The one difficulty is the way back from a fiche: a fiche that goes back into its card gives the tabs back at once, before its screen is gone. « Plonger » therefore keeps asking while the fiche right above it closes: `useSeen({ under: 'item/[id]' })`. Not under the list of a period, which has its tabs: `gone` as well when the screen is not the one seen, or the pill would be under the tabs as that list goes back. The room of a message (`useToastRoom`) keeps to `useSeen()` alone.
- **At the accessibility sizes** the button ends the page, as those of the review do, and nothing floats.
- The end of the page is above it: `useBarHeight`. The message of an action too: `useToastRoom`, 0 while it is gone.

**The climb** is the leap that exists, `useLeap` unchanged, with more time for the water (`climb`, 900 ms, the curve of the swell: with one that leaves at once, all would be over in a third of it and the dust would shake):

| ms | |
| --- | --- |
| 0 | the page leaves (`fade`, 160 ms); the dust starts to stream down, 900 points (`climb`) |
| 160 | out of sight, the list is put at its top; the night and the veil go from what they were to those of the surface (`climb`) |
| 400 | the page is in (`enter`, 240 ms): everything can be read and touched, on a water that is still clearing |
| 1 060 | the water is that of the surface |

- « La surface » of the menu takes the same way, since it is the same place. The leaps to a period are as they are.
- `useLight` releases by `climb` for this one, by `sheet` for the others.
- Less than a screen away, the list is scrolled, as today. With reduced motion, at once.

*Discarded*: an empty water for 300 ms before the page comes back, to be looked at (it would hold the reading for an effect); the scroll of the mock-up through the whole page, in a second and a half: the list only draws the stops around what is seen (`windowSize` 7), and thousands of points in a second would cross empty water.

### D7 — When it moves

`DiveWater` asks `useAmbient` twice, for the rays, `covered` once their veil is whole, and for the dust; `DiveScene` for the halo and the mascot. The same answer at the same moments, and neither draws the list again. A thrown screen is at its bottom in a few seconds, and each return from a fiche opens another minute: what is out of sight says so by itself, without waiting for the end of the minute.

Counted by views written at an image, as `conventions-app` does, for any library, and held by a test:

| | by themselves, at rest | by the scroll |
| --- | --- | --- |
| rays, their group, the veil, the night (all drawn twice) | 10 | 6 |
| dust | 3 | 3 |
| halo | 1 | 1 |
| mascot | 5 strips, 2 images each | the same strips, its place; its turn, where the line changes side |
| wake | 0 | those that are seen, 6 at most; none once they are gone |

Aujourd'hui moves 18 to 20 by itself (`living.test.tsx`).

## Risks / Trade-offs

- [The rays may be too pale to be seen on a real screen, being held by the contrast of the titles] → their values are three numbers in `light.ts`, looked at in the simulator by the mother session; the test says how far they may go.
- [Some thirty views written at an image on a screen that already had eight] → all by a `transform`, or by an opacity on a plain or a small view; the strips are the largest part, and are those of Aujourd'hui. Not measured on a phone: Ghislain reports from daily use.
- [The gradient of a ray, 760 points high, drawn ten times] → once each when the screen opens, then only moved (D2); unverified on a phone.
- [Dark glass over a white cover] → the same glass as the native buttons at the top of this screen (`headerUserInterfaceStyle: 'dark'`); to look at in the simulator.
- [`ThreadMascot` changes hands] → its tests are not touched; the drawing it gives has to be the same tree.

## Migration Plan

App only. It comes with the next build; nothing to undo but the commits.
