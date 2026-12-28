# Design

## Context

App only: `app/src/features/fiche/`, `app/src/ui/art/`, `app/src/ui/motion/`, `app/src/features/offline/` (one read of the copy). No Go package, no operation of `api/openapi.yaml`, no migration, no prompt nor fiche schema. The mock-up is « La fin d'une fiche » (28 December 2026).

What exists and is used as it is: `useItemWrites` (`forceReadStatus`, `placeOf`, `restorePlace`, `setPinned`, all queued), `useToast` with `undo`, `BarButton`, `BarControl`, `FloatingBar`, `BubbleGroup`, `usePillRadius`, `useAccessibilityTextSize`. Conventions: `docs/dev/conventions-app.md`, « Mouvement », « Barres », « Taille du texte ».

`user_id`, the private-item guarantee and the budget: no new server path nor AI call. The read of D4 is on the copy of the user of the iPhone, as the block « À lire ».

## Decisions

### D1 — « J'ai lu » is one action, in a hook of its own

`useFinished(id, position)` in `features/fiche/` gives `finish()`. In order: takes `placeOf(id)`; `position.stop()`, so that neither the timer nor leaving records a position after it; `forceReadStatus(id, 'read')`; closes; shows the message. A second call while one is under way does nothing.

`undo` is decided from what is known before the write: a place, `restorePlace`; otherwise, if the item was `to_read` when its fiche was opened (kept by `useReadingPosition`, whose opening already holds it), `forceReadStatus(id, 'to_read')`; otherwise no message. The place in the copy may be up to five seconds behind the scroll (`POSITION_INTERVAL_MS`): the position reached is recorded first, so that « Annuler » gives back the one of the press. A fiche read to its end keeps no place: it is the second case.

A write that fails says `notKept` as the gestures of Aujourd'hui do, the fiche stays, and the recording goes on. The words of the message are those of `itemDoneTexts`; what both screens need moves out of `features/today` rather than being imported from it.

Closing is `router.back()`, or the tab's first screen when nothing is under the fiche (opened by a link).

*Rejected*: closing first, writing after. The screen under it would read the copy before the write.

### D2 — The button: one place, two shapes

`FinishButton` stands at the right of the `FloatingBar` of the fiche, after `ReadingBar`, or alone. `floats` is therefore true for any fiche with content at the standard sizes, and `covered` follows. Round: a glass control with a check, as high as the bar. Open: the ink `BarButton` « J'ai lu ». Open exactly when the ring shows its check (`percent === 100`), read by the button alone (`useLive`), so that the scroll draws nothing else.

The change of width is drawn without laying out the bar at each frame if it can be: the ink opens from the right over the reading bar, whose texts get their final width at once. If a layout is needed, it is one, not one a frame. It takes the time of a control (`movement`), and nothing with reduced motion.

From the review, `bar` is given: no `FinishButton`, no `NextBlock`.

### D3 — « Et maintenant ? »

`NextBlock`, child of the scroll view after « L'original » and before the quiet lines, under a `SectionTitle` in a `Reveal`: it enters as the blocks do. Three equal columns, icon over word, on a plain surface: neither glass, which is for what floats, nor `BarAction`. Done is shown by the ground, the icon and the state read by VoiceOver, not by colour alone. At the accessibility sizes, `Button` in one column, « J'ai lu » first.

« Garder à lire » is the `read` handler of the menu, which already stops the recording. The three handlers are those of the menu, shared, not written again.

### D4 — The next fiche

One query on the copy, the one of the block « À lire » (same filters, same order), limited to the first two; the first whose id is not this one. Read again when the copy says it changed, as the other queries. It is taken when the fiche comes and followed after: an item captured meanwhile may be the next.

Pressed, `router.replace` with the id: the screen is another one, that starts at its top. To check on the simulator: a fiche that grew from a card (`ui/zoom`) and is replaced must not shrink into the card of the first one. If it does, the replacement closes with the plain transition.

### D5 — The mascot that stays

`MascotPeek` gets a `place`: `greets` (the present curve, but its end is the eyes and not under), `watches` (at the level of the eyes), `under`, `jumps`. The parent holds it: `ended` becomes true, `greets` the first time, `watches` after; false, `under`. `useReadingPosition.ended` tells today that the end was reached by reading and never goes back: the place is `ended` and the end still shown (`percent === 100`).

Heights are measured on the mock-up: whole at 80 points above the edge, eyes at 41. The bob is 4 points and 2 degrees in 4.2 s, the lid closes every 4.6 s, both for a minute at most and only while the fiche is the screen seen (« Un mouvement qui dure », conventions-app). The lid is the one of the mascot (`Mascot`, blinking), not a new drawing.

The jump lasts 600 ms. `finish()` writes at once and closes after it when the mascot is there, at once otherwise. The rule « A movement never holds an action » holds for what counts, the write; the closing that waits is the one thing the user chose to see. The back button and the swipe still close meanwhile, once.

### D6 — The stroke

`PEN` starts at 0.90 and is whole at 0.22. The wave has the share from 0.90 to 0.42 and the dot from 0.46 to 0.22: two pure functions of the same `drawn`, tested. The image stays: the dot is a round `View` of 5.8 points whose centre is at (84, 5) of the stroke, in its colour, scaled from 0; `STROKE.width` becomes the room of both. In « Pas à pas » the wave keeps its 360 ms, the dot comes in the last part of them.

*Rejected*: a new image with the dot. The frame that cuts it from the right would show it cut in two.

## Risks

- **The end of a page draws many strokes in 260 points**: that is so today; the last blocks come with their strokes nearly together. Seen on the simulator.
- **The ink of the button over the text**: the button is the only ink at the bottom of the fiche. « J'ai lu » and « Pas à pas », ink too, may be seen together in a short recipe.
- **`floats` true for every fiche** moves « Reprendre », the messages and the end of the reading by the height of the bar in fiches that had none: covered by the present tests of `covered`.

## To see on the simulator, once

A fiche with a bar and one without, light and dark: the button that opens, the mascot that greets, sinks, goes under and comes back, the jump, the message; the block and its next fiche, from a card then from a list; the strokes from the top to the end; the largest standard text size, then an accessibility one.
