// The light of « Plonger »: how dark the water is, and what is read on it (dive design D6).
import type { DatedItem } from '@/features/offline/queries';
import { blend } from '@/testing/blend';
import { contrast } from '@/ui/colour';

import {
  darknessAt,
  darknessOf,
  DUST,
  HALO,
  haloAt,
  NIGHT,
  ON_DIVE,
  RAYS,
  raysAt,
  waterOf,
} from './light';
import { placesOf } from './places';
import { stopsOf } from './stops';

const NOW = new Date(2026, 11, 16, 10).getTime();
const DAY_MS = 86_400_000;

const captured = (ms: number, n: number): DatedItem => ({
  id: `${ms}-${n}`,
  createdMs: ms,
  hasFiche: true,
});

/** `count` items in this month and in each of the `months` before it, newest first. */
const libraryOf = (months: number, count: number): DatedItem[] =>
  Array.from({ length: months + 1 }, (_, month) =>
    Array.from({ length: count }, (_unused, n) =>
      captured(new Date(2026, 11 - month, 10, 12).getTime() - n * 60_000, n),
    ),
  ).flat();

function dive(items: DatedItem[]) {
  const stops = stopsOf(items, NOW);
  const places = placesOf(stops, { width: 393, height: 852 }, 1, 98);
  return { stops, places, darkAt: (distance: number) => darknessAt(places.light, distance) };
}

const SCHEMES = ['light', 'dark'] as const;
/** The water as it is seen, in a theme. */
const water = (scheme: (typeof SCHEMES)[number], darkness: number) =>
  blend(NIGHT, waterOf(scheme), darkness);

describe('The light falls with the months', () => {
  test('The same month has the same light in any library', () => {
    // The large one goes back twice as far: the light is no share of the page.
    const [small, large] = [dive(libraryOf(12, 3)), dive(libraryOf(24, 90))];
    const sixMonthsAgo = ({ stops, places, darkAt }: ReturnType<typeof dive>) => {
      const index = stops.findIndex(({ title }) => title === 'Juin');
      expect(stops[index]?.monthsAgo).toBe(6);
      const { y } = places.stops[index]!;
      return { y, darkness: darkAt(y) };
    };
    const [inSmall, inLarge] = [sixMonthsAgo(small), sixMonthsAgo(large)];

    // Not at the same place: ninety items have « Tout voir » at each stop.
    expect(inLarge.y).toBeGreaterThan(inSmall.y);
    expect(inLarge.darkness).toBeCloseTo(inSmall.darkness, 10);
    expect(inSmall.darkness).toBeCloseTo(6 / 13, 10);
    for (const { darkAt } of [small, large]) {
      expect(darkAt(0)).toBe(0);
    }
  });

  test('The bottom is dark for a young library', () => {
    const { places, darkAt } = dive(
      Array.from({ length: 21 }, (_, day) => captured(NOW - day * DAY_MS, day)),
    );
    // As far as the screen can be scrolled.
    const end = 98 + places.bottom.y + places.bottom.height - 852;

    expect(darkAt(0)).toBe(0);
    expect(darkAt(end)).toBe(1);
    expect(water('light', darkAt(0))).toBe(waterOf('light'));
    expect(water('light', darkAt(end))).toBe(NIGHT);
  });

  test('it only falls on the way down, and stays the same beyond both ends', () => {
    const { places, darkAt } = dive(libraryOf(12, 5));
    const depths = Array.from({ length: Math.ceil(places.bottom.y / 10) + 1 }, (_, n) =>
      darkAt(n * 10),
    );

    expect(depths).toEqual(depths.toSorted((a, b) => a - b));
    // By the distance: halfway between two stops, halfway between their two darknesses.
    const [june, may] = places.light.slice(6, 8);
    expect(darkAt((june!.y + may!.y) / 2)).toBeCloseTo((june!.darkness + may!.darkness) / 2, 10);
    // Pulled below its top, then past its end.
    expect(darkAt(-80)).toBe(0);
    expect(darkAt(places.bottom.y + 80)).toBe(1);
  });

  test('each month is darker than the one before, and none is quite dark', () => {
    const decade = Array.from({ length: 121 }, (_, months) => darknessOf(months));

    expect(decade[0]).toBe(0);
    expect(darknessOf(7)).toBe(0.5);
    expect(new Set(decade).size).toBe(121);
    expect(decade).toEqual(decade.toSorted((a, b) => a - b));
    expect(Math.max(...decade)).toBeLessThan(1);
    expect(dive([]).darkAt(0)).toBe(1);
  });
});

describe('What is written on the water is readable', () => {
  const hundredths = Array.from({ length: 101 }, (_, hundredth) => hundredth / 100);
  /** The brightest grain of dust. */
  const grain = Math.max(...DUST.strengths);

  test('The texts are readable at every depth', () => {
    for (const scheme of SCHEMES) {
      for (const darkness of hundredths) {
        // The rays go with the way made, not with the months: the worst is all of them at any darkness.
        const lit = [waterOf(scheme), blend(ON_DIVE, waterOf(scheme), RAYS.strength)].map(
          (surface) => blend(NIGHT, surface, darkness),
        );
        const grounds = lit.flatMap((ground) => [
          ground,
          blend(HALO.colour, ground, HALO.strength * haloAt(darkness)),
        ]);
        for (const ground of grounds) {
          expect(contrast(ON_DIVE, ground)).toBeGreaterThanOrEqual(4.5);
          // A grain is smaller than a letter: what is asked of what is not a text.
          expect(contrast(ON_DIVE, blend(ON_DIVE, ground, grain))).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  // The table of the design (D1): months, the water of each theme, and the contrast of ivory on it.
  test.each([
    [0, '#295A5A', 6.9, '#1F3C3E', 10.6],
    [1, '#265253', 7.8, '#1E383A', 11.2],
    [6, '#1F3C3F', 10.6, '#1A2C30', 13],
    [12, '#1C3135', 12.2, '#18262A', 13.9],
    [24, '#19282C', 13.6, '#162126', 14.7],
    [60, '#162025', 14.8, '#151D22', 15.3],
    [Number.POSITIVE_INFINITY, '#14191F', 15.8, '#14191F', 15.8],
  ])('%s months ago', (months, light, onLight, dark, onDark) => {
    const darkness = months === Number.POSITIVE_INFINITY ? 1 : darknessOf(months);
    const seen = SCHEMES.map((scheme) => water(scheme, darkness));

    expect(seen).toEqual([light, dark]);
    expect(seen.map((colour) => Math.round(contrast(ON_DIVE, colour) * 10) / 10)).toEqual([
      onLight,
      onDark,
    ]);
  });
});

describe('The light of the first metres, and the one around the mascot', () => {
  test('the rays are whole at the top, only fade on the way down, and are gone before two screens', () => {
    const way = Array.from({ length: 200 }, (_, n) => raysAt(n * 10));

    expect(raysAt(-80)).toBe(1);
    expect(way[0]).toBe(1);
    expect(way).toEqual(way.toSorted((a, b) => b - a));
    // The smallest iPhone that iOS 27 runs on is 667 points high.
    expect(raysAt(2 * 667)).toBe(0);
  });

  test('the halo is unseen in the current month, only grows with the dark, and is whole at the bottom', () => {
    const grown = Array.from({ length: 101 }, (_, hundredth) => haloAt(hundredth / 100));

    expect(haloAt(darknessOf(0))).toBe(0);
    expect(grown).toEqual(grown.toSorted((a, b) => a - b));
    expect(haloAt(1)).toBe(1);
  });
});
