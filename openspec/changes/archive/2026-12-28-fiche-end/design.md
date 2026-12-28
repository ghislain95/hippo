# Design

## Context

App only: `app/src/features/fiche/`, `app/src/ui/art/`, `app/src/ui/motion/`, `app/src/features/offline/` (one read of the copy). No Go package, no operation of `api/openapi.yaml`, no migration, no prompt nor fiche schema. The mock-up is « La fin d'une fiche » (28 December 2026).

What exists and is used as it is: `useItemWrites` (`forceReadStatus`, `placeOf`, `restorePlace`, `setPinned`, all queued), `useToast` with `undo`, `FloatingBar`, `useAccessibilityTextSize`. What gets one more prop: `BarButton` and `BarControl` (`onLayout`), `BubbleGroup` (`colour`), `Mascot` (`blinks`). Conventions: `docs/dev/conventions-app.md`, « Mouvement », « Barres », « Taille du texte ».

`user_id`, the private-item guarantee and the budget: no new server path nor AI call. The read of D4 is on the copy of the user of the iPhone, as the block « À lire ».

## Decisions

### D1 — « J'ai lu » is one action, in a hook of its own

`useFinished(id, position, farewell)` in `features/fiche/` gives `finish()`; `farewell` is the jump of the mascot (D5). In order: `position.finish()`, so that neither the timer nor leaving records a position after it; takes `placeOf(id)`; `forceReadStatus(id, 'read')`; waits for `farewell`; closes; shows the message. A second call while one is under way does nothing.

`undo` is decided from what is known before the write: a place, `restorePlace`; otherwise, if the item was `to_read` when its fiche was opened, or is so again when the button is pressed (« Garder à lire »; an item opened before its analysis, that nothing has read), `forceReadStatus(id, 'to_read')`; otherwise no message. The place in the copy may be up to five seconds behind the scroll (`POSITION_INTERVAL_MS`): the position reached is recorded first, so that « Annuler » gives back the one of the press. A fiche read to its end keeps no place: it is the second case. A fiche scrolled back to its very top is not recorded there: « Annuler » gives back the place it had, that the copy still holds. `position.finish()` does both, records then stops, tells whether the item was to read (`wasToRead`), and gives back what turns the recording on again when the write is refused.

A write that fails says `notKept` as the gestures of Aujourd'hui do, the fiche stays, and the recording goes on. The words of the message are those of `itemDoneTexts`; what both screens need moves out of `features/today` rather than being imported from it.

Closing is `router.back()`, only while the fiche is still the screen shown. Opened by a link, it has the first screen of its tab under it (`anchor`), and goes back there.

*Rejected*: closing first, writing after. The screen under it would read the copy before the write.

### D2 — The button: one place, two shapes

`FinishButton` stands at the right of the `FloatingBar` of the fiche, after `ReadingBar`, or alone. `floats` is therefore true for any fiche with content at the standard sizes, and `covered` follows. Round: a glass control with a check, as high as the bar. Open: « J'ai lu » in ink, that looks like a `BarButton`. Open while the end of the fiche shows (`atEnd`, a live value of `useReadingPosition`: the offset is at the end of the template, or all of it holds in the screen), read by the button alone (`useLive`), so that the scroll draws nothing else. Not `percent === 100`: that is what is recorded, 100 from the top in a fiche already read.

The change of width is drawn without laying out the bar at each frame if it can be: the ink opens from the right over the reading bar, whose texts get their final width at once. If a layout is needed, it is one, not one a frame. It takes the time of a control (`movement`), and nothing with reduced motion.

As built: the button takes its new width at once, one layout for the bar, and the reading bar its own. The ink is always laid out over the round glass, cut by its pill; it slides from the right and comes with its opacity, in `enter` (240 ms), both ways. It is one button all along, for VoiceOver and for a finger that is on it. Open, its glass is drawn two points within the ink: its bright edge showed around the pill. It stays open until the mascot is under it (`behind`, D5).

From the review, `bar` is given: no `FinishButton`, no `NextBlock`.

### D3 — « Et maintenant ? »

`NextBlock`, child of the scroll view after « L'original » and before the quiet lines, under a `SectionTitle` in a `Reveal`: it enters as the blocks do. Three equal columns, icon over word, on a plain surface: neither glass, which is for what floats, nor `BarAction`. Done is shown by the ground, the icon and the state read by VoiceOver, not by colour alone. At the accessibility sizes, `Button` in one column, « J'ai lu » first.

« Garder à lire » is the `read` handler of the menu, which already stops the recording. The three handlers are those of the menu, shared, not written again.

### D4 — The next fiche

One query on the copy, the one of the block « À lire » (same filters, same order: `fichesToRead`, that both call), limited to the first two; the first whose id is not this one. Read again when the copy says it changed, as the other queries. It is taken when the fiche comes and followed after: an item captured meanwhile may be the next.

Pressed, `router.replace` with the id: the screen is another one, that starts at its top. To check on the simulator: a fiche that grew from a card (`ui/zoom`) and is replaced must not shrink into the card of the first one. If it does, the replacement closes with the plain transition.

### D5 — The mascot that stays

`MascotPeek` gets a `place`: `greets` (the present curve, but its end is the eyes and not under), `watches` (at the level of the eyes), `under`, `jumps`. The parent holds it: `ended` becomes true, `greets` the first time, `watches` after; false, `under`. `useReadingPosition.ended` tells today that the end was reached by reading and never goes back: the place is `ended` and the end still shown (`atEnd`, D2).

As built, the place is a live value held by `usePeek`, that only `FichePeek` listens to: neither the fiche nor its bar is drawn again. It goes from one place to another by shared values, not by a CSS animation: called back in the middle of its greeting, it leaves from where it is, without a jump. `peekOf(place)` gives the steps, pure.

Where it is: behind the button in ink, in its middle. The upper edge of a bar is flat only between the round ends of each control, and there is a gap between two of them: cut there, the mascot showed its cut in the void. The frame that cuts it goes on under the edge, to half the height of the button, where its pill is the widest; the ink, opaque and drawn after it, hides the cut, and the body is seen going down behind the round corners. The button tells its place at each layout (`onInk`: `FinishButton`, `ReviewBar`), and `FinishButton` the one it has once open, its right side being the same in both shapes. Measured on the drawing, in all its steps, what is under the edge is within 43 points of the middle and the head within 46: narrower than « J'ai lu » (97 points), and clear of the side of the screen, 64 points away. The heights are counted from the edge, so the eyes keep theirs.

It goes under in 280 ms (`leave`), lower than its cut, and the button stays in ink meanwhile (`behind`, which `usePeek` holds): round at once, its glass would show the mascot. It comes back 260 ms after the end, once the ink is there. Its bob goes on until it is out of sight, then stops: taken away on the way, it would jump by up to 4 points.

*Rejected*: raising the cut to the edge as it leaves. It is then seen again in the corners.

Heights are measured on the mock-up: whole at 80 points above the edge, eyes at 41. The bob is 4 points and 2 degrees in 4.2 s, the lid closes every 4.6 s, both for a minute at most and only while the fiche is the screen seen (« Un mouvement qui dure », conventions-app). The lid is the one of the mascot (`Mascot`, blinking), not a new drawing.

The jump lasts 600 ms. `finish()` writes at once, then the mascot jumps, and the fiche closes after it when the mascot is there, at once otherwise: a write that is refused makes nothing jump. The rule « A movement never holds an action » holds for what counts, the write; the closing that waits is the one thing the user chose to see. The back button and the swipe still close meanwhile, once.

### D6 — The stroke

`PEN` starts at 0.90 and is whole at 0.22. The wave has the share from 0.90 to 0.42 and the dot from 0.46 to 0.22: two pure functions of the same `drawn`, tested. The image is a new one, of 70 × 9 points: « Les vaguelettes », six small regular ripples, chosen by Ghislain (28 December 2026). The dot is not in it: it is a round `View` of 5.8 points whose centre is at (78.5, 4.5) of the stroke, in its colour, scaled from 0. As built, `STROKE` (`ui/motion/stroke.ts`) holds all that depends on the drawing, the size of the wave and the middle and radius of the dot, and `STROKE_BOX`, the room of both, comes from it. In « Pas à pas » the wave keeps its 360 ms, the dot comes in the last part of them.

*Rejected*: the dot in the image. The frame that cuts it from the right would show it cut in two.

## Risks

- **The end of a page draws many strokes in 260 points**: that is so today; the last blocks come with their strokes nearly together. Seen on the simulator.
- **The ink of the button over the text**: the button is the only ink at the bottom of the fiche. « J'ai lu » and « Pas à pas », ink too, may be seen together in a short recipe.
- **`floats` true for every fiche** moves « Reprendre », the messages and the end of the reading by the height of the bar in fiches that had none: covered by the present tests of `covered`.

## To see on the simulator, once

A fiche with a bar and one without, light and dark: the button that opens, the mascot that greets, sinks, goes under and comes back, the jump, the message; the block and its next fiche, from a card then from a list; the strokes from the top to the end; the largest standard text size, then an accessibility one.
