import { lookOf, ON_WATER } from '@/features/today/scene/moments';
import { mix } from '@/ui/colour';
import type { Theme } from '@/ui/theme/theme';
import tokens from '@/ui/theme/tokens.json';

/** What is laid over the water, the more opaque the deeper: the bottom, in both themes. */
export const NIGHT = tokens.colors.dark.background;

/** How much of the night there is in the water of the surface already. */
const SHADOW = 0.24;

/**
 * The water of « Plonger » at the surface: the near sea of Aujourd'hui in the middle of the day, a little
 * deeper. The rays bring its green back; laid over that sea itself, they would leave what is written
 * under 4.5:1 (living-dive design D1).
 */
export function waterOf(scheme: Theme['scheme']): string {
  return mix(lookOf('afternoon', scheme).sea.near, NIGHT, SHADOW);
}

/** What is written on the water, at every depth. */
export const ON_DIVE = ON_WATER;

/** The edge of a card, that a picture or a pattern of the colour of the water would lose. */
export const EDGE = `${ON_DIVE}40`;

/** The water is half dark at this many months. */
const HALF_DARK = 7;

/**
 * How opaque the night is at a stop, by its age alone (dive design D6): 0 for the current month, each
 * month darker than the one before, and never 1, which is the bottom's.
 */
export function darknessOf(monthsAgo: number): number {
  return monthsAgo / (monthsAgo + HALF_DARK);
}

/** How dark the water is once the screen is scrolled by `y`. */
export type Depth = { y: number; darkness: number };

/**
 * How dark the water is once the screen is scrolled by `distance`: between two depths, by the distance;
 * beyond the ends of `light`, as at them. It may run on the UI thread.
 */
export function darknessAt(light: readonly Depth[], distance: number): number {
  'worklet';
  const next = light.findIndex(({ y }) => y >= distance);
  const to = next === -1 ? light[light.length - 1] : light[next];
  const from = light[next - 1];
  if (to === undefined || from === undefined) {
    return to?.darkness ?? 0;
  }
  return from.darkness + ((to.darkness - from.darkness) * (distance - from.y)) / (to.y - from.y);
}

/**
 * The light over the water, held together by the contrast of what is written on it (`light.test.ts`): how
 * opaque a ray is in its middle, and how far down the last of the rays is seen, in points.
 */
export const RAYS = { strength: 0.15, reach: 900 };

/** How much of the rays is left once the screen is scrolled by `distance`: 1 at the top, then to 0. */
export function raysAt(distance: number): number {
  'worklet';
  return Math.min(Math.max(1 - distance / RAYS.reach, 0), 1);
}

/** The light around the mascot, and how opaque it is in its middle at the darkest. */
export const HALO = { colour: '#7DBDB8', strength: 0.42 };

/** How much of the halo there is in a water so dark: none in that of the current month. */
export function haloAt(darkness: number): number {
  'worklet';
  return Math.min(Math.max((darkness - 0.12) * 1.5, 0), 1);
}

/**
 * How opaque the grains of dust are, from the farthest to the nearest. It does not change on the way
 * down: the darker the water, the more they are seen.
 */
export const DUST = { strengths: [0.14, 0.19, 0.24] } as const;
