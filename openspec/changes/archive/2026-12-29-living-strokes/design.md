# Design

Folders: `app/src/ui/motion/`, `app/src/ui/Title.tsx`, `app/src/features/fiche/`. No migration, no contract, no prompt. Conventions: `docs/dev/conventions-app.md`, « Le trait sous un titre » and « La pile qui se met de côté ».

## What was found

On the simulator (iPhone 18 Pro), on the code of `main`, before any change:

- in a fiche never opened, a stroke goes back as the finger goes up, from the middle of the fiche as from its end, « Lu » included. The thresholds (90 % to 22 % of what is seen) and the end of the page are not at fault;
- `FicheScreen` gives `null` to `StrokeScope` and to `RevealScope` when `plays` is false, that is in a fiche begun, read, or opened since the app started. `InkStroke` then has neither a page nor a part, and draws itself whole, with nothing to move it.

## Decisions

### D1. A page can be followed without anything entering

`RevealScope` takes `enters`, true by default. False, the page still says where its parts are and none is ever hidden. `useReveals(position, false)` already said so for a previous morning, but for good from the first drawing; a fiche knows it only once its item has come. `FicheScreen` always gives its `reveals`, with `enters={plays === true}`, and always gives its `page` to `StrokeScope`.

Not chosen: a stroke that measures its own place. It would need a layout for each view between it and the page, which the parts already do.

### D2. A part that does not enter still has a place

In such a page `Reveal` stays a plain view, without an animated style, and tells its place through the same path as `useComingIn` (`placedStill`): never hidden, whatever the scroll. The part it gives to what is in it has `showsAt`, for the stroke, and `entered: null`. A `Title` reads `entered`: null, it is a simple text, without a frame, as before. `InkedReveal` already checked `enters`: no paragraph is pale.

### D3. Three quarters of the time for « Plus tard »

`shuffle` goes from 1 050 to 790 ms, `unshuffle` from 800 to 600 ms. Everything else follows from them: the moment the card changes sides (0.475 of the time), the timers of `useShuffle`, and the faster pace of a second card within four seconds (0.64 of the time: 506 and 384 ms). The window of four seconds and the 240 ms of a pile hurried by another gesture do not change.

## Seen on the simulator

iPhone 18 Pro, development build, fictional items, 29 December 2026:

- a fiche begun (light), one opened from the review, closed and opened again (dark), « Reprendre à 37 % » in a fiche of forty sections (dark): each stroke is drawn, goes back, and is drawn again; at the kept place, the strokes are right from the start;
- « Plus tard » in 790 ms: the card stays out about 250 ms, long enough to read its mark, and is seen going under; « Précédente » in 600 ms; two in a row, the second in 506 ms, still readable;
- reduced motion: the strokes are whole and still, the pile does not step aside.

Not seen there: a fiche marked « Lu » opened again (held by a test), the largest text sizes, a production build.

## Risks

- **A fiche of forty sections opened again** computes forty strokes at each image, as at its first reading, which was accepted then (touch-and-depth). Its parts are `collapsable={false}`, as the animated ones are of themselves: a write elsewhere on the page does not compare their content. Nothing is written for a stroke whole or not started, and a test holds it.
- **The first image of a fiche opened again**: a stroke waits for its measure, then is where its title is. It may appear one image after its title; it never goes from whole to less.
