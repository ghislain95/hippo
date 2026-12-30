// Where the water of a tank is, and its colours (bare-screens design D5). Pure: no React.
import { WAVE } from '@/ui/art/Wave';
import type { SeaLook } from '@/ui/art/water';
import { CATEGORY_PALETTE } from '@/ui/categoryPalette';
import { categoryColour } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

/** How deep the water is just before the tank is full, in points: all of it is under the texts. */
export const DEPTH = 72;

/** How far down a full tank its last thin line is, in points: where its texts start. */
export const TEXT_TOP = tokens.spacing.lg;

/** The share by which the swell itself is out of the bottom: an empty tank shows no crest. */
const OUT_BY = 0.1;

/** Where the water is told to be: its level, or beyond it, over the texts, once the tank is full. */
export const FULL = 2;
export const goalOf = (level: number): number => (level >= 1 ? FULL : Math.max(level, 0));

/** How far under the tank its water goes on, for `unit` points a unit of the drawing (`waveUnit`). */
export const underOf = (unit: number): number => WAVE.height * unit;

/** The room kept under the texts: the water at its highest, and its crests. */
export const roomOf = (unit: number): number => DEPTH + WAVE.line * unit;

/**
 * The `translateY` of a water as high as the tank and `underOf` more: a share of that height, in percent,
 * then points. `filled` goes from 0 to 1 with the level, then to `FULL`. Up to 1, its line stands that share
 * of `DEPTH` above the bottom, whatever the height of the texts, so that no wave crosses them. Full, it
 * covers them with its plain water, its lines above.
 */
export function waterAt(filled: number, unit: number): { percent: number; points: number } {
  'worklet';
  const level = Math.min(filled, 1);
  const over = Math.max(filled - 1, 0);
  const swell = Math.min(level / OUT_BY, 1) * WAVE.line * unit;
  const up = WAVE.height * unit + swell + level * DEPTH;
  const lift = WAVE.foot * unit - TEXT_TOP;
  return { percent: 100 * (1 - over), points: -(up * (1 - over) + lift * over) };
}

export type Water = 'cost' | 'spent' | 'night';

/** Ochre for the cost, coral once the budget is reached, teal for the night. */
const COLOURS: Record<Water, (typeof CATEGORY_PALETTE)[number]['name']> = {
  cost: 'Ocre',
  spent: 'Corail',
  night: 'Bleu canard',
};

/**
 * The water of a tank: the shade the palette has for the marks of the other theme, light under ink and
 * deep under ivory, so that `text` reads on it as it does on the surface of the tank.
 */
export function waterLook(water: Water, scheme: 'light' | 'dark'): SeaLook {
  const stored = CATEGORY_PALETTE.find(({ name }) => name === COLOURS[water])?.stored;
  const { accent, text } = tokens.colors[scheme];
  const colour = categoryColour(stored, scheme === 'light' ? 'dark' : 'light', accent);
  return {
    ground: scheme,
    written: text,
    sea: { far: colour, middle: colour, near: colour },
  };
}
