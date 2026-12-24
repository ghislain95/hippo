// The light of « Plonger »: how dark the water is, and what is read on it (dive design D6).
import type { DatedItem } from '@/features/offline/queries';
import { blend } from '@/testing/blend';
import { contrast } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import { darknessAt, darknessOf, NIGHT, ON_DIVE, seaOf } from './light';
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
  blend(NIGHT, seaOf(scheme), darkness);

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
    expect(water('light', darkAt(0))).toBe(tokens.colors.light.accent);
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
  test('The texts are readable at every depth', () => {
    for (const scheme of SCHEMES) {
      const contrasts = Array.from({ length: 101 }, (_, hundredth) =>
        contrast(ON_DIVE, water(scheme, hundredth / 100)),
      );
      expect(Math.min(...contrasts)).toBeGreaterThanOrEqual(4.5);
    }
  });

  // The table of the design (D6): months, the water of each theme, and the contrast of ivory on it.
  test.each([
    [0, '#2F6F6D', 5.2, '#224748', 9.1],
    [1, '#2C6463', 6.0, '#204143', 9.9],
    [6, '#234749', 9.1, '#1C3235', 12.1],
    [12, '#1E393C', 11.0, '#192A2E', 13.3],
    [24, '#1A2C31', 13.0, '#172328', 14.4],
    [60, '#172227', 14.5, '#151E23', 15.1],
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
