import tokens from '@/ui/theme/tokens.json';

/** What is written on the water, at every hour and in both themes: ivory. */
export const ON_WATER = tokens.colors.dark.text;

/** How opaque the near sea is: the mascot shows a little through it. */
export const WATER = 0.95;

/** The colours of a sky and of its sea. Those of each hour: `features/today/scene/moments.ts`. */
export type Look = {
  /** What the sky is: for the mascot, the edge of the waves and the status bar. */
  ground: 'light' | 'dark';
  /** The colour of what is written on the sky, readable on `sky.top` only. */
  written: string;
  /** `top` is held down to under the date; the gradient starts below it. */
  sky: { top: string; horizon: string };
  sea: { far: string; middle: string; near: string };
  /** The sun, or the moon. */
  sun: string;
};

/** What a wave needs of it. */
export type SeaLook = Pick<Look, 'ground' | 'written' | 'sea'>;

/**
 * The sea of an edition, at its end: that of a morning (`moments.ts`), whatever the hour. What is written
 * on `near` is in `ON_WATER`.
 */
export const EDITION_SEA: Record<'light' | 'dark', SeaLook> = {
  light: {
    ground: 'light',
    written: tokens.colors.light.text,
    sea: { far: '#6FA59E', middle: '#478985', near: '#2F6F6D' },
  },
  dark: {
    ground: 'dark',
    written: ON_WATER,
    sea: { far: '#34605F', middle: '#2A5152', near: '#214345' },
  },
};
