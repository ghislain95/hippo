import type { Pose } from '@/ui/art/mascotPoses';
import tokens from '@/ui/theme/tokens.json';
import type { Theme } from '@/ui/theme/theme';

/** The part of the day whose look the scene of Aujourd'hui takes (today-scene design D1). */
export type Moment = 'night' | 'dawn' | 'morning' | 'afternoon' | 'evening' | 'dusk';

/** When each begins, in minutes since midnight. The night lasts until the first one. */
const STARTS: [from: number, Moment][] = [
  [6 * 60, 'dawn'],
  [7 * 60 + 30, 'morning'],
  [11 * 60, 'afternoon'],
  [18 * 60, 'evening'],
  [20 * 60, 'dusk'],
  [21 * 60 + 30, 'night'],
];

/** By the clock of the phone, not of Paris: the light is the one the user sees. */
function minuteOf(now: number): number {
  const date = new Date(now);
  return date.getHours() * 60 + date.getMinutes();
}

export function momentAt(now: number): Moment {
  const minute = minuteOf(now);
  return STARTS.findLast(([from]) => minute >= from)?.[1] ?? 'night';
}

/** What the mascot does at each moment, whatever the theme. */
export const poses: Record<Moment, Pose> = {
  night: 'asleep',
  dawn: 'awake',
  morning: 'awake',
  afternoon: 'reading',
  evening: 'awake',
  dusk: 'awake',
};

/** Ink on a light sky, ivory on a dark one; ivory on the water at every hour. */
const WRITTEN = { light: tokens.colors.light.text, dark: tokens.colors.dark.text };
export const ON_WATER = WRITTEN.dark;

/** How opaque the near sea is: the mascot shows a little through it. */
export const WATER = 0.95;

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

function look(
  ground: Look['ground'],
  [top, horizon]: [string, string],
  [far, middle, near]: [string, string, string],
  sun: string,
): Look {
  return {
    ground,
    written: WRITTEN[ground],
    sky: { top, horizon },
    sea: { far, middle, near },
    sun,
  };
}

const NIGHT = look('dark', ['#14191F', '#1C232B'], ['#2A4A50', '#223E45', '#1B333A'], '#F5F2EB');

/**
 * The colours of a drawing, not of the theme: nothing else takes them, but « Plonger » its water
 * (`features/library/dive/light.ts`). Any change goes through the contrasts of `moments.test.ts`. In
 * the dark theme the sky is dark at every hour, and the hour tints its horizon.
 */
const LOOKS: Record<Theme['scheme'], Record<Moment, Look>> = {
  light: {
    night: NIGHT,
    dawn: look('dark', ['#4A5660', '#D9B8A0'], ['#4E7F7D', '#3A6C6B', '#2A5657'], '#E8C58A'),
    morning: look('light', ['#F5F2EB', '#F5F2EB'], ['#6FA59E', '#478985', '#2F6F6D'], '#C89B3C'),
    afternoon: look('light', ['#F5F2EB', '#F0E4CE'], ['#79AFA6', '#4C908A', '#2F6F6D'], '#C89B3C'),
    evening: look('light', ['#F0DFC2', '#F5F2EB'], ['#4F8580', '#397370', '#2B6260'], '#D95338'),
    dusk: look('dark', ['#2F3843', '#9A6A5C'], ['#35656A', '#29545A', '#20474B'], '#E8A96B'),
  },
  dark: {
    night: NIGHT,
    dawn: look('dark', ['#1C232B', '#5C4A48'], ['#2F5558', '#274A4E', '#1F3D42'], '#E8C58A'),
    morning: look('dark', ['#1C232B', '#2F4A4E'], ['#34605F', '#2A5152', '#214345'], '#C89B3C'),
    afternoon: look('dark', ['#1C232B', '#3A5254'], ['#376664', '#2C5656', '#224748'], '#C89B3C'),
    evening: look('dark', ['#1C232B', '#5A3F38'], ['#2F5759', '#274B4F', '#1F3F43'], '#D95338'),
    dusk: look('dark', ['#171D24', '#4A3634'], ['#2C5055', '#24464B', '#1D393E'], '#E8A96B'),
  },
};

export function lookOf(moment: Moment, scheme: Theme['scheme']): Look {
  return LOOKS[scheme][moment];
}

/** The way of the sun, in minutes since midnight: up a little before dawn, down as dusk begins. */
const SUN = { rises: 5 * 60, sets: 19 * 60 + 35 };
const MOON = { across: 0.26, up: 0.67 };

/**
 * Where the middle of the sun is, or of the moon at night: `across` is a part of the width of the
 * scene, `up` goes from 0 on the horizon to 1 at its highest. The scene says how high that is: under
 * the date, never behind it, where nothing written would be readable.
 */
export function sunAt(now: number): { across: number; up: number } {
  if (momentAt(now) === 'night') {
    return MOON;
  }
  const part = Math.min((minuteOf(now) - SUN.rises) / (SUN.sets - SUN.rises), 1);
  // At its end, the sine is a hair off zero.
  return { across: 0.25 + 0.45 * part, up: part === 1 ? 0 : Math.sin(Math.PI * part) };
}
