import { lookOf, ON_WATER } from '@/features/today/scene/moments';
import type { Theme } from '@/ui/theme/theme';
import tokens from '@/ui/theme/tokens.json';

/** The water of « Plonger » at the surface: the near sea of Aujourd'hui, in the middle of the day. */
export function seaOf(scheme: Theme['scheme']): string {
  return lookOf('afternoon', scheme).sea.near;
}

/** What is laid over that water, the more opaque the deeper: the bottom, in both themes. */
export const NIGHT = tokens.colors.dark.background;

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
