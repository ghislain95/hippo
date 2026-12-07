import { CATEGORY_PALETTE } from './categoryPalette';
import tokens from './theme/tokens.json';

/** A colour as the app's tokens and the server write it. */
const HEX = /^#[0-9a-f]{6}$/i;

/** The most a category's colour may tint a surface: beyond, a text on it loses its contrast (D7). */
export const MAX_TINT = 0.12;

/** The least contrast of a category colour drawn on the dark surface (design D4). */
const DARK_CONTRAST = 4.5;

/** The step by which a colour outside the palette is mixed with white in the dark theme. */
const LIGHTEN_STEP = 0.05;

const DARK_PAIRS = new Map<string, string>(
  CATEGORY_PALETTE.map((swatch) => [swatch.light, swatch.dark]),
);

/**
 * The colour drawn for a category (RG-59, design D3): `fallback` when it is no `#RRGGBB`; in the
 * light theme the colour itself; in the dark theme the dark colour of its palette pair, or a colour
 * outside the palette lightened until it reads on the dark surface.
 */
export function categoryColour(
  colour: string | null | undefined,
  scheme: 'light' | 'dark',
  fallback: string,
): string {
  if (typeof colour !== 'string' || !HEX.test(colour)) {
    return fallback;
  }
  if (scheme === 'light') {
    return colour;
  }
  const upper = colour.toUpperCase();
  return DARK_PAIRS.get(upper) ?? lighten(upper, tokens.colors.dark.surface);
}

/** `colour` mixed with white by the smallest 5 % step that reads at 4.5:1 on `surface` (D4). */
function lighten(colour: string, surface: string): string {
  const steps = Math.round(1 / LIGHTEN_STEP);
  for (let step = 0; step < steps; step += 1) {
    const mixed = mix(colour, '#FFFFFF', step * LIGHTEN_STEP);
    if (contrast(mixed, surface) >= DARK_CONTRAST) {
      return mixed;
    }
  }
  // 100 %: white reads at 17.0:1 on the dark surface; the loop ends at 95 % at the latest.
  return '#FFFFFF';
}

/** `surface` tinted with `colour`, `MAX_TINT` at most; both as `#RRGGBB`. */
export function tint(colour: string, surface: string, amount: number = MAX_TINT): string {
  return mix(surface, colour, Math.min(Math.max(amount, 0), MAX_TINT));
}

/** The WCAG contrast of two `#RRGGBB` colours, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** `base` moved towards `top` by `part` (0 to 1), as `#RRGGBB` in upper case. */
function mix(base: string, top: string, part: number): string {
  const over = channels(top);
  const channel = channels(base).map((value, i) =>
    Math.round(value + ((over[i] ?? value) - value) * part),
  );
  return `#${channel.map((value) => value.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = channels(hex).map((value) => {
    const part = value / 255;
    return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function channels(hex: string): number[] {
  return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
}
