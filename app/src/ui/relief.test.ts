// The levels of shadow of a surface and what the sun does to them (ink-relief, touch-and-depth design D2,
// D3), computed; what casts which: `features/today/relief.test.tsx`.
import { sunAt } from '@/features/today/scene/moments';

import { castBy, type Light } from './relief';
import tokens from './theme/tokens.json';
import { SHADOW_LEVELS, themeFor } from './theme/theme';

/** React Native's own reading of a shadow: one it does not understand is dropped, with no error. */
const { default: readShadow } = jest.requireActual<{
  default: (value: readonly unknown[]) => unknown[];
}>('react-native/Libraries/StyleSheet/processBoxShadow');

const SCHEMES = ['light', 'dark'] as const;
/** The levels a page has: what is held is on « Organiser » alone, which no sun lights. */
const ON_A_PAGE = ['row', 'card'] as const;
const at = (time: string) => sunAt(Date.parse(`2026-12-07T${time}:00+01:00`));

const cast = (level: (typeof SHADOW_LEVELS)[number], light: Light | null) => {
  const { offsetX, offsetY, blurRadius } = castBy(themeFor('light').shadows[level], light);
  return { x: Number(offsetX), y: Number(offsetY), blur: Number(blurRadius) };
};

/** The strength of a colour `#RRGGBBAA`, from 0 to 1. */
const strengthOf = (colour: string) => parseInt(colour.slice(7), 16) / 255;

describe('Three levels of ink raise what opens on a page', () => {
  test('The three levels are told apart in both themes', () => {
    expect(SHADOW_LEVELS).toEqual(['row', 'card', 'held']);
    for (const scheme of SCHEMES) {
      const { shadows, colors } = themeFor(scheme);
      const levels = SHADOW_LEVELS.map((level) => shadows[level]);
      for (const [index, { y, blur, spread, color }] of levels.entries()) {
        const below = levels[index - 1];
        // How far below its surface the shadow is seen: what the surface hides of it is lost.
        const reach = y + spread + blur;
        expect(reach).toBeGreaterThan(below ? below.y + below.spread + below.blur : 0);
        expect(blur).toBeGreaterThan(below?.blur ?? 0);
        expect(strengthOf(color)).toBeGreaterThan(below ? strengthOf(below.color) : 0);
        // The ink of the text in light, black in dark: never the page itself.
        expect(color.slice(0, 7)).toBe(scheme === 'light' ? colors.text : '#000000');
        expect(color.slice(0, 7)).not.toBe(colors.background);
      }
      // What a row casts starts under the row above it (RG-131).
      expect(shadows.row.y - shadows.row.spread).toBeGreaterThanOrEqual(shadows.row.blur);
    }
    // The share extension and the widget draw none: they take `colors` whole.
    expect(Object.keys(tokens.colors)).toEqual(['light', 'dark']);
  });

  test('without a light, a shadow falls straight down, as React Native reads it', () => {
    for (const scheme of SCHEMES) {
      for (const level of SHADOW_LEVELS) {
        const { y, blur, spread, color } = themeFor(scheme).shadows[level];
        const shadow = castBy(themeFor(scheme).shadows[level], null);
        expect(shadow).toEqual({
          offsetX: 0,
          offsetY: y,
          blurRadius: blur,
          spreadDistance: spread,
          color,
        });
        expect(readShadow([shadow])).toHaveLength(1);
      }
    }
  });
});

describe("On Aujourd'hui the shadows follow the sun", () => {
  test('The shadows point away from the sun', () => {
    for (const level of ON_A_PAGE) {
      const { y, blur } = themeFor('light').shadows[level];
      const [morning, noon, evening] = ['06:00', '12:17', '18:30'].map((time) =>
        cast(level, at(time)),
      ) as [ReturnType<typeof cast>, ReturnType<typeof cast>, ReturnType<typeof cast>];

      // The sun is on the left in the morning, on the right in the evening.
      expect(morning.x).toBeGreaterThan(y / 4);
      expect(evening.x).toBeLessThan(-y / 4);
      expect(Math.abs(noon.x)).toBeLessThan(y / 10);
      expect(noon.y).toBeCloseTo(y, 1);
      expect(noon.blur).toBeCloseTo(blur, 1);
      for (const low of [morning, evening]) {
        expect(low.y).toBeGreaterThan(noon.y);
        expect(low.blur).toBeGreaterThan(noon.blur);
      }
    }
  });

  test('neither sun nor moon in the sky: straight down, on whichever side it went', () => {
    for (const across of [0.7, 0.26, 0.5]) {
      expect(cast('card', { across, up: -1 }).x).toBeCloseTo(0);
    }
    // The moon lights as the sun does.
    expect(cast('card', at('23:00')).x).toBeGreaterThan(0);
  });

  test('The shadows change from one minute to the next without a jump', () => {
    const start = Date.parse('2026-12-07T00:00:00+01:00');
    for (const level of ON_A_PAGE) {
      const minutes = Array.from({ length: 1_440 }, (_, minute) =>
        cast(level, sunAt(start + minute * 60_000)),
      );
      const steps = minutes.flatMap((now, minute) => {
        // The one before midnight for the first.
        const before = minutes.at(minute - 1)!;
        return [now.x - before.x, now.y - before.y, now.blur - before.blur].map(Math.abs);
      });
      expect(Math.max(...steps)).toBeLessThanOrEqual(1 / 3);
      expect(Math.max(...steps)).toBeGreaterThan(0);
    }
  });

  test('at any minute, what a row casts starts under the row above it', () => {
    for (let minute = 0; minute < 1_440; minute += 1) {
      const { y, blur } = cast(
        'row',
        sunAt(Date.parse('2026-12-07T00:00:00+01:00') + minute * 60_000),
      );
      expect(y - themeFor('light').shadows.row.spread).toBeGreaterThanOrEqual(blur);
    }
  });
});
