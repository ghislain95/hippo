/** The mascot on the night, its tail included, in points, and how much of it is under the front wave. */
const MASCOT = { ofWindow: 0.27, least: 170, most: 236, under: 0.2 };

/** Curled up, it is drawn smaller: at the same height it would be half as wide again. */
const ASLEEP = 0.88;

/** Where the stars are, in parts of the sky from its left and its top: spread by the golden section. */
export const STARS = Array.from(
  { length: 16 },
  (_, star) => [(star * 0.618) % 1, (star * 0.271) % 1] as const,
);

/**
 * How high the mascot is on the night, awake then asleep, and how deep in the water: it leaves its room
 * to the texts on a low window (living-review design D7).
 */
export function nightSizes(window: { height: number }): {
  awake: number;
  asleep: number;
  under: number;
} {
  const awake = Math.round(
    Math.min(Math.max(MASCOT.ofWindow * window.height, MASCOT.least), MASCOT.most),
  );
  return {
    awake,
    asleep: Math.round(ASLEEP * awake),
    under: Math.round(MASCOT.under * awake),
  };
}
