import { crossing } from './line';

/**
 * The size of a crossing of the ink thread (`app/art/ink-thread.svg`), in points: the height of a room
 * between two blocks, and the width its drawing is stretched from. `from` and `to` are where it starts
 * and ends, as parts of the width; its curve is `crossing`.
 */
export const THREAD = { width: 393, height: 72, stroke: 3, from: 0.15, to: 0.85 };

/** How far down what shows of the page the tip is, and over how many points it goes to its bottom. */
export const TIP = { at: 0.6, landing: 300 };

/**
 * How far down the page the ink is, for a page scrolled by `distance`, of `end` at most, of which
 * `visible` points show. At one height of the screen, it stops when the finger does; over the last
 * points of the page it goes down to all that shows of it, for the last crossings to be drawn whole.
 */
export function tipOf(distance: number, visible: number, end: number): number {
  'worklet';
  const left = Math.min(Math.max(end - distance, 0), TIP.landing) / TIP.landing;
  return distance + visible * (1 - (1 - TIP.at) * left);
}

/**
 * How much of a crossing is drawn, from 0 to 1, when it starts `top` points down the page: held there,
 * so that nothing is written for one the tip is not in. 0 as long as one of them is not a number.
 */
export function drawnOf(tip: number, top: number, height: number): number {
  'worklet';
  const drawn = (tip - top) / height;
  return drawn > 0 ? Math.min(drawn, 1) : 0;
}

/** The most the mascot leans forward, where the thread goes straight down (degrees). */
const LEANS = 34;

/**
 * The transform of what swims along a crossing, `down` points under its top, in a page `width` points
 * wide: its middle is on the line, and it leans as the line does. Over and under it, straight on.
 */
export function swimAt(down: number, width: number) {
  'worklet';
  const { height, from, to } = THREAD;
  const along = Math.min(Math.max(down / height, 0), 1);
  const span = width * (to - from);
  const lean = (Math.atan2(height, 6 * along * (1 - along) * span) * 180) / Math.PI;
  return [
    { translateX: width * from + span * crossing(along) },
    { translateY: down },
    { rotate: `${Math.min(lean, LEANS).toFixed(4)}deg` },
  ];
}
