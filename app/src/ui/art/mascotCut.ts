import type { Body } from '@/ui/motion/sway';

/** How many strips a body is cut in: fewer cost less, and bend less softly. */
export const STRIPS = 10;

/**
 * The poses that have a body to undulate (living-today design D1): the size of their images, in points
 * of three pixels, and how they are cut by `stripsOf`, for the app and for `app/art/build.mjs`. After a
 * change here, `make art`.
 */
export const bodies = {
  awake: {
    size: { width: 475 / 3, height: 268 },
    axis: 'down',
    still: 0.28,
    amplitude: 1,
    under: 1,
  },
  // Less: its book, which it holds halfway down, is not seen to bend.
  reading: {
    size: { width: 478 / 3, height: 268 },
    axis: 'down',
    still: 0.28,
    amplitude: 0.7,
    under: 1,
  },
  // Shown down to six times smaller than its images: still a pixel there.
  diving: {
    size: { width: 922 / 3, height: 200 },
    axis: 'left',
    still: 0.28,
    amplitude: 1,
    under: 3,
  },
} as const satisfies Record<string, Body & { size: { width: number; height: number } }>;
