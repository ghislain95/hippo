import { whenOf } from '@/ui/motion/movements';

import { WAVE, waveUnit } from './Wave';

/** Where each wave of the sea that rises starts, down from the top of the furthest, in units of a wave. */
export const SEA_TOPS = { far: 0, middle: 30, near: 66 };

/** How far under its line a wave has its hollows, its ink included, in the same units. */
const SWELL = 12;

/** How far under the screen the sea starts, in points: nothing of it is seen there. */
const UNDER = 4;

/**
 * The way of the sea that rises over a window (`RisingSea`, rising-sea design D8), in points: how far
 * `over` the top of the window it ends, all but its front wave being out of it; and how long its `way`
 * is, from under the window.
 */
export function seaWayOf(window: { width: number; height: number }): { over: number; way: number } {
  const over = (SEA_TOPS.near + WAVE.line + SWELL) * waveUnit(window);
  return { over, way: window.height + UNDER + over };
}

/** How long after it left the sea covers the whole window (ms): its furthest wave is out of it. */
export function seaCoversAt(window: { width: number; height: number }): number {
  const { way } = seaWayOf(window);
  const left = (SEA_TOPS.near - SEA_TOPS.far) * waveUnit(window);
  return whenOf('tide', 1 - left / way);
}
