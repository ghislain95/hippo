import { CATEGORY_PALETTE, type Shades } from './categoryPalette';
import tokens from './theme/tokens.json';

/** A colour as the app's tokens and the server write it. */
const HEX = /^#[0-9a-f]{6}$/i;

/**
 * The most a colour may tint a surface: beyond, a text on it loses its contrast (art-direction D3), but
 * for `notedGround`, where `text` alone is written.
 */
export const MAX_TINT = 0.08;

const WHITE = '#FFFFFF';
const BLACK = '#000000';

/** The least contrast of a category colour drawn on a card. */
const MARK_CONTRAST = 4.5;

/** The step by which a colour outside the palette is mixed with white or black. */
const MIX_STEP = 0.05;

const SHADES = new Map<string, Shades>(CATEGORY_PALETTE.map((swatch) => [swatch.stored, swatch]));

/**
 * The colour drawn for a category (RG-59, art-direction design D4): `fallback` when it is no
 * `#RRGGBB`; the shade of the theme for a colour of the palette, case ignored; any other one keeps
 * its hue, darkened in the light theme and lightened in the dark one until it reads on a card.
 */
export function categoryColour(
  colour: string | null | undefined,
  scheme: 'light' | 'dark',
  fallback: string,
): string {
  if (typeof colour !== 'string' || !HEX.test(colour)) {
    return fallback;
  }
  const upper = colour.toUpperCase();
  return SHADES.get(upper)?.[scheme] ?? readable(upper, scheme);
}

/** A surface filled with the colour of a category, and what is drawn on it. */
export type CategoryFill = {
  fill: string;
  /** What is written on it. */
  on: string;
  /**
   * The curves that pass under what is written, its opposite: in the colour of the texts, they would
   * leave them 2.7:1 (library-tiles design D3).
   */
  curves: string;
};

/**
 * A surface filled with the colour of a category, the same in both themes, and what is written on
 * it: white, or ink on the ochre. Without a category, the teal of the light theme.
 */
export function categoryFill(colour: string | null | undefined): CategoryFill {
  const fill = SHADES.get(colour?.toUpperCase() ?? '')?.fill;
  const ink = tokens.colors.light.text;
  return fill === undefined
    ? {
        fill: categoryColour(colour, 'light', tokens.colors.light.accent),
        on: WHITE,
        curves: ink,
      }
    : { fill, on: ink, curves: WHITE };
}

/** The ochre of the art direction, the one of the palette that fills a surface. */
const OCHRE = categoryFill(CATEGORY_PALETTE.find(({ name }) => name === 'Ocre')?.stored).fill;

/** Beyond `MAX_TINT`, under which it is not seen on the page: `text` alone is written on it. */
const NOTED_TINT = 0.2;

/** The ground, on the page of a theme, of what the user adds to a fiche (RG-155): tinted ochre. */
export function notedGround(page: string): string {
  return mix(page, OCHRE, NOTED_TINT);
}

/** The ground and the edge of a card that stands apart from the others. */
export type CardColours = { ground: string; edge: string };

/** How much of its colour the edge of a tinted card takes: seen at a glance, quieter than a text. */
const EDGE = 0.4;

/**
 * A card marked with a colour that reads on `surface`. On the page of the light theme its ground alone
 * is not seen, 1.00:1 for a warning: its edge shows it.
 */
export function markedCard(mark: string, surface: string): CardColours {
  return { ground: tint(mark, surface), edge: mix(surface, mark, EDGE) };
}

/** A card in a colour of the palette, light enough for every text of the theme. */
export function tintedCard(
  name: (typeof CATEGORY_PALETTE)[number]['name'],
  scheme: 'light' | 'dark',
): CardColours {
  const { surface, accent } = tokens.colors[scheme];
  const stored = CATEGORY_PALETTE.find((swatch) => swatch.name === name)?.stored;
  return markedCard(categoryColour(stored, scheme, accent), surface);
}

/**
 * What iOS must take the ground for when it draws over that surface: its clock, the glass of its buttons
 * and the hint of its search field then go with what is written there.
 */
export function groundOf({ on }: Pick<CategoryFill, 'on'>): 'light' | 'dark' {
  return on === WHITE ? 'dark' : 'light';
}

/** `colour` mixed by the smallest 5 % step that reads at 4.5:1 on a card of the theme. */
function readable(colour: string, scheme: 'light' | 'dark'): string {
  const { surface } = tokens.colors[scheme];
  const end = scheme === 'light' ? BLACK : WHITE;
  const steps = Math.round(1 / MIX_STEP);
  for (let step = 0; step < steps; step += 1) {
    const mixed = mix(colour, end, step * MIX_STEP);
    if (contrast(mixed, surface) >= MARK_CONTRAST) {
      return mixed;
    }
  }
  // 100 %: black or white reads at 15:1 at least; the loop ends long before.
  return end;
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
export function mix(base: string, top: string, part: number): string {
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

/** A colour in the ink itself, `opacity` of 1, as `#RRGGBBAA`: iOS draws apart a view that is not opaque. */
export function seeThrough(colour: string, opacity: number): string {
  return `${colour}${Math.round(opacity * 255)
    .toString(16)
    .padStart(2, '0')}`;
}
