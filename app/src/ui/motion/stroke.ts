import { drawnOf, TIP } from './thread';

/**
 * The stroke of ink under the title of a block (`app/art/ink-stroke.svg`), in points: its size, and how
 * far under its title it is.
 */
export const STROKE = { width: 74, height: 9, under: 4 };

/** What a stroke adds under its title, in points. */
export const STROKE_ROOM = STROKE.under + STROKE.height;

/**
 * Where the title of a block is, in parts of what shows of the page from its top, when its stroke starts
 * to be drawn and when it is whole. Over the last points of the page the ink goes on by itself, until
 * even a title at the very bottom of the screen has its own.
 */
const PEN = { starts: 0.97, whole: 0.73, landing: TIP.landing };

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
