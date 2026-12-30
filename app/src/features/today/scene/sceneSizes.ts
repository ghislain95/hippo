import { INK_LINE } from '@/ui/art/InkLine';
import type { Pose } from '@/ui/art/mascotPoses';
import { waveUnit } from '@/ui/art/Wave';

/**
 * What there is over the mascot for what lifts it, in points (living-today design D4): its answers
 * (`useAnswers`) and its hop (`useDive`), on top of its own rise. The top of the scene would cut its
 * crest, or the edge it has by night, which goes further.
 */
const ROOM = 7;

/** The mascot over the water, without its tail: at the accessibility text sizes, then at the others. */
const LARGE_TEXTS = 120;
const AIR = { ofWindow: 0.26, least: 170, most: 212 };

/** The air above the water at the accessibility text sizes, and the least the date leaves of it. */
export const LEAST_AIR = LARGE_TEXTS + ROOM;

/** How deep the tail of the mascot goes behind the front wave. */
export const TAIL = 56;

/** How high the seas behind begin over the front one, at the full size of the scene. */
export const SEAS = { far: 88, middle: 50 };

/** How far what is behind a wave goes under it: past the hollows of its swell. */
export const UNDER = 24;

/** The date on one line, at the largest standard text size: asleep, the mascot takes its whole width. */
const DATE = 32;

/**
 * The heights of the scene that are not those of its texts, in points (today-scene design D4): the
 * air between the native bar and the front wave, and the mascot in it. `unit` is the size of what is
 * drawn in the air, 1 when it is at its highest: the sun and the waves behind keep their place in it.
 * `underDate` says that the mascot begins lower than the date, which then has the whole width: at the
 * accessibility sizes, where the air is the one the date leaves, and asleep, when it is wider.
 */
export function sceneSizes(
  window: { height: number },
  accessibility: boolean,
  pose: Pose,
): { air: number; mascot: number; unit: number; underDate: boolean } {
  const over = accessibility
    ? LARGE_TEXTS
    : Math.round(Math.min(Math.max(AIR.ofWindow * window.height, AIR.least), AIR.most));
  const lower = pose === 'asleep' && !accessibility;
  return {
    air: over + ROOM,
    mascot: over + TAIL - (lower ? DATE : 0),
    unit: over / AIR.most,
    underDate: accessibility || lower,
  };
}

/**
 * The bottle of a Sunday (sea-fantasies design D2): the frame of its drawing (`app/art/bottle.svg`), how
 * tall it is in points, how far from the left, and the part of its frame that is over the water: two thirds
 * of the bottle itself.
 */
export const BOTTLE = {
  box: { width: 62, height: 92 },
  least: 54,
  most: 78,
  left: 40,
  over: 0.655,
};

/** The least a finger can aim at, in points. */
export const LEAST_TARGET = 44;

/** What a finger may miss the bottle by, in points: it leans and goes up and down. */
const AROUND = 8;

/**
 * The frame of the bottle, `unit` being the size of what is drawn in the air, and its place for a finger,
 * from the front wave up. On the smallest iPhones and at the accessibility sizes it stays large enough to be
 * seen: what shows of it is less than half of the least air under the date.
 */
export function bottleSizes(unit: number) {
  const { box, least, most, left, over } = BOTTLE;
  const height = Math.max(least, Math.round(most * unit));
  const width = (box.width / box.height) * height;
  return {
    left,
    width,
    height,
    /** How much of it is under the line of the front wave. */
    under: (1 - over) * height,
    place: {
      left: left - AROUND,
      width: Math.max(width + 2 * AROUND, LEAST_TARGET),
      height: Math.max(over * height + AROUND, LEAST_TARGET),
    },
  };
}

/** Where the water is in the scene, in points from its top: where it begins, and where the scene ends. */
export type WaterPlace = { top: number; end: number };

/** How far over its line the front wave swells, and its ink, at the size of its drawing. */
const SWELL = 12;

/** The first points of the ink line, above its highest crest, are under the native bar. */
const LINE_UNDER_BAR = 8;

/** The strip that stays at the top once the scene is passed (design D5). */
export type StripSizes = {
  /** Where its edge, the ink line, begins in the window, and how tall it is. */
  top: number;
  line: number;
  /** How far over its line the front wave swells, its ink with it. */
  swell: number;
};

export function stripSizes(window: { width: number }, bar: number): StripSizes {
  return {
    top: Math.max(bar - LINE_UNDER_BAR, 0),
    line: (window.width * INK_LINE.height) / INK_LINE.width,
    swell: SWELL * waveUnit(window),
  };
}

/**
 * How far the page is scrolled when the strip takes the place of the scene. `water`: the hollows of
 * the front wave have just passed under the bar, so all the page shows below it is water, and the bar
 * turns to it. `edge`: the end of the scene is where the strip ends. A scene whose water is not as
 * tall as that ends first: both come then.
 */
export function passageOf(
  water: WaterPlace,
  bar: number,
  { top, line, swell }: StripSizes,
): { water: number; edge: number } {
  'worklet';
  const edge = bar + water.end - (top + line);
  return { water: Math.min(water.top + swell, edge), edge };
}
