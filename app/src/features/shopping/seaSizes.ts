/** What the mascot shows of itself once it is out, and what the sea rises by, for a height of window. */
const OUT = { ofWindow: 0.085, least: 60, most: 78 };
const RISE = { ofWindow: 0.08, least: 52, most: 72 };

/** Over the crest of the mascot: it goes up by a few points as it breathes, and nothing may cut it. */
const ROOM = 8;

/** How deep its tail goes behind the near sea. */
export const TAIL = 42;

/** How high the sea behind begins over the near one. */
export const BEHIND = 16;

/** The height of the sky at which the sun has its full size, as in Aujourd'hui (`sceneSizes`). */
const FULL_SKY = 212;

export type SeaSizes = {
  /** How far the sea goes up, from nothing taken to all of it. */
  rise: number;
  /** From the bar to the line of the near sea at its lowest. */
  air: number;
  /** The mascot, its tail included, and where its crest is once it is out, from the bar. */
  mascot: number;
  crest: number;
  /** The size of the sun, 1 for its full one. */
  unit: number;
};

const part = (height: number, { ofWindow, least, most }: typeof OUT) =>
  Math.round(Math.min(Math.max(ofWindow * height, least), most));

/**
 * The heights of the sea of the list that are not those of its text, in points (bare-screens design D2):
 * the water at its lowest is as tall as what is written on it, whatever the text size, and the sky over
 * it holds the way of the sea, then the mascot.
 */
export function seaSizes({ height }: { height: number }): SeaSizes {
  const [out, rise] = [part(height, OUT), part(height, RISE)];
  const air = ROOM + out + rise;
  return { rise, air, mascot: out + TAIL, crest: ROOM, unit: air / FULL_SKY };
}
