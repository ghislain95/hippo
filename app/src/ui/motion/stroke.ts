import { drawnOf, TIP } from './thread';

/**
 * The stroke of ink under the title of a block, in points: all that depends on its drawing is here. The size
 * of its wave, which is the image (`app/art/ink-stroke.svg`), and how far under its title it is; then its
 * dot, whose middle is counted from the top left corner of the wave.
 */
export const STROKE = { width: 70, height: 9, under: 4, dot: { x: 78.5, y: 4.5, radius: 2.9 } };

/**
 * The stroke in the margin of what the user wrote (`MarginStroke`), in points: the size of its image
 * (`app/art/margin-stroke.svg`), which is stretched to the height of the text, less `inset` at each end, and
 * how far to the left of the text it is.
 */
export const MARGIN_STROKE = { width: 10, height: 100, inset: 4, aside: 11 };

/** The room of both, the wave and the dot whole. */
export const STROKE_BOX = {
  width: Math.ceil(Math.max(STROKE.width, STROKE.dot.x + STROKE.dot.radius)),
  height: Math.ceil(Math.max(STROKE.height, STROKE.dot.y + STROKE.dot.radius)),
};

/** What a stroke adds under its title, in points. */
export const STROKE_ROOM = STROKE.under + STROKE_BOX.height;

/**
 * Where the title of a block is, in parts of what shows of the page from its top, when its stroke starts
 * to be drawn and when it is whole: most of its way up the screen, for one to see it being drawn (fiche-end
 * design D6). The wave is whole first, and the dot, that starts just before, comes last. Over the last
 * points of the page the ink goes on by itself, until even a title at the very bottom of the screen has
 * its own.
 */
const PEN = { starts: 0.9, waveWhole: 0.42, dotStarts: 0.46, whole: 0.22, landing: TIP.landing };

/** How much of what shows of the page the ink of a stroke takes to go from one of its ends to the other. */
const LONG = PEN.starts - PEN.whole;

/**
 * How far down the page the ink of the strokes is, for a page scrolled by `distance`, of `end` at most,
 * of which `visible` points show: a stroke starts when it comes to its title. At one height of the
 * screen, it stops when the finger does; at the end of the page it is beyond all of them.
 */
export function strokeTipOf(distance: number, visible: number, end: number): number {
  'worklet';
  const left = Math.min(Math.max(end - distance, 0), PEN.landing) / PEN.landing;
  // A little further than what the last title needs, for its stroke to be whole and not almost.
  const beyond = 1.02 + LONG - PEN.starts;
  return distance + visible * (PEN.starts + beyond * (1 - left));
}

/**
 * How much of a stroke is drawn, from 0 to 1, when its title comes into view once the page is scrolled by
 * `showsAt`: held there, so that nothing is written for one that is whole or not started. Not started as
 * long as one of them is not known: seen whole, it would then go back.
 */
export function strokeDrawnOf(tip: number, showsAt: number, visible: number): number {
  'worklet';
  return drawnOf(tip, showsAt + visible, LONG * visible);
}

/** The part of the stroke that is drawn when its title is there, in parts of what shows from its top. */
const drawnUpTo = (down: number) => (PEN.starts - down) / LONG;
const [WAVE_ENDS, DOT_STARTS] = [drawnUpTo(PEN.waveWhole), drawnUpTo(PEN.dotStarts)];

/** How much of the wave is drawn, from 0 to 1, when this much of its stroke is; held once it is whole. */
export function waveShareOf(drawn: number): number {
  'worklet';
  return Math.min(drawn / WAVE_ENDS, 1);
}

/** The same of the dot, by its size: nothing until the wave is nearly whole. */
export function dotShareOf(drawn: number): number {
  'worklet';
  return Math.max((drawn - DOT_STARTS) / (1 - DOT_STARTS), 0);
}
