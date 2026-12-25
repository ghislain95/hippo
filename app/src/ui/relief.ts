import { createContext, use, useMemo } from 'react';
import type { BoxShadowValue, ViewStyle } from 'react-native';

import { SHADOW_LEVELS, type Shadow, type ShadowLevel } from './theme/theme';
import { useTheme } from './theme/useTheme';

/**
 * Where what lights a page is: `across` from its left (0) to its right (1), `up` from 0 on the horizon to
 * 1 at its highest, down to -1 once it has gone.
 */
export type Light = { across: number; up: number };

const LightContext = createContext<Light | null>(null);

/** What lights a page; without it, the light comes from straight above. */
export const LightScope = LightContext.Provider;

/** How far from the middle the light is when a shadow leans the most. */
const FURTHEST = 0.43;

const between = (value: number, least: number, most: number) =>
  Math.min(Math.max(value, least), most);

/**
 * What a surface casts under a light (ink-relief, touch-and-depth design D3): away from it, longer and
 * softer the lower it is. It straightens as the light goes under the horizon: the sun is gone on one side
 * when the moon comes up on the other. Its colour and its spread do not change.
 */
export function castBy({ y, blur, spread, color }: Shadow, light: Light | null): BoxShadowValue {
  const low = light === null ? 0 : 1 - between(light.up, 0, 1);
  const side =
    light === null
      ? 0
      : between((0.5 - light.across) / FURTHEST, -1, 1) * Math.min(1, 1 + light.up);
  return {
    offsetX: side * y * (0.6 + 1.2 * low),
    offsetY: y * (1 + 0.8 * low),
    blurRadius: blur * (1 + 0.5 * low),
    spreadDistance: spread,
    color,
  };
}

/** One level less for what a finger holds: a row then has none. */
const shownLevel = (level: ShadowLevel | null, pressed: boolean): ShadowLevel | null =>
  level === null || !pressed ? level : (SHADOW_LEVELS[SHADOW_LEVELS.indexOf(level) - 1] ?? null);

/**
 * The style of a surface at a level, of one layer; `pressed`, one level less, at once: a shadow is never
 * animated. A surface that clips, and that goes to none, would change the place of its content under the
 * finger: it is at the level of a card, or is not pressed. Only what has a level is drawn again when
 * the light changes: give the texts of a surface as its children.
 */
export function useShadow(
  level: ShadowLevel | null,
  pressed = false,
): Pick<ViewStyle, 'boxShadow'> | null {
  const { shadows } = useTheme();
  const light = level === null ? null : use(LightContext);
  const shown = shownLevel(level, pressed);
  return useMemo(
    () => (shown === null ? null : { boxShadow: [castBy(shadows[shown], light)] }),
    [light, shadows, shown],
  );
}
