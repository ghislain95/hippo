import { contrast, tint } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import { lookOf, momentAt, ON_WATER, poses, sunAt, WATER, type Moment } from './moments';

/** An hour of the phone, on the day of the mock-up. */
const at = (hour: number, minute = 0) => new Date(2026, 11, 24, hour, minute).getTime();
const EVERY_MINUTE = Array.from({ length: 24 * 60 }, (_, minute) => at(0, minute));
const [INK, IVORY] = [tokens.colors.light.text, tokens.colors.dark.text];

test('The scene has the look of the hour', () => {
  const hours: [number, Moment][] = [
    [at(5, 59), 'night'],
    [at(6), 'dawn'],
    [at(7, 30), 'morning'],
    [at(11), 'afternoon'],
    [at(18), 'evening'],
    [at(20), 'dusk'],
    [at(21, 30), 'night'],
    // And the last minute of each.
    [at(0), 'night'],
    [at(7, 29), 'dawn'],
    [at(10, 59), 'morning'],
    [at(17, 59), 'afternoon'],
    [at(19, 59), 'evening'],
    [at(21, 29), 'dusk'],
  ];
  expect(hours.map(([now]) => momentAt(now))).toEqual(hours.map(([, moment]) => moment));

  for (const scheme of ['light', 'dark'] as const) {
    const looks = new Set(EVERY_MINUTE.map((now) => lookOf(momentAt(now), scheme)));
    expect(new Set([...looks].map((look) => JSON.stringify(look))).size).toBe(6);
  }
});

test('The mascot sleeps, wakes and reads', () => {
  const shown = [at(23), at(8), at(15), at(19)].map((now) => poses[momentAt(now)]);

  expect(shown).toEqual(['asleep', 'awake', 'reading', 'awake']);
  expect([poses.dawn, poses.dusk]).toEqual(['awake', 'awake']);
});

// The contrasts of the table of the design (D1): on the sky, on the near sea, on it over the mascot.
const rows = [
  ['light', 'night', 'ivory', 15.8, 11.9, 10.3],
  ['light', 'dawn', 'ivory', 6.7, 7.3, 6.5],
  ['light', 'morning', 'ink', 14.2, 5.2, 4.7],
  ['light', 'afternoon', 'ink', 14.2, 5.2, 4.7],
  ['light', 'evening', 'ink', 12.1, 6.2, 5.6],
  ['light', 'dusk', 'ivory', 10.6, 9.1, 7.9],
  ['dark', 'night', 'ivory', 15.8, 11.9, 10.3],
  ['dark', 'dawn', 'ivory', 14.2, 10.4, 9.1],
  ['dark', 'morning', 'ivory', 14.2, 9.6, 8.4],
  ['dark', 'afternoon', 'ivory', 14.2, 9.1, 7.9],
  ['dark', 'evening', 'ivory', 14.2, 10.2, 8.8],
  ['dark', 'dusk', 'ivory', 15.2, 11.0, 9.6],
] as const;

test('Every hour is readable in both themes', () => {
  expect(ON_WATER).toBe(IVORY);
  const computed = rows.map(([scheme, moment]) => {
    const { written, sky, sea } = lookOf(moment, scheme);
    // The lightest colour of the mascot is ivory, and shows through the near sea.
    const overMascot = tint(IVORY, sea.near, 1 - WATER);
    const contrasts = [
      contrast(written, sky.top),
      contrast(ON_WATER, sea.near),
      contrast(ON_WATER, overMascot),
    ];
    expect(Math.min(...contrasts)).toBeGreaterThanOrEqual(4.5);
    return [
      scheme,
      moment,
      written === INK ? 'ink' : written === IVORY ? 'ivory' : written,
      ...contrasts.map((value) => Math.round(value * 10) / 10),
    ];
  });

  expect(computed).toEqual(rows);
});

test('the sky is dark at every hour in the dark theme, and where ivory is written on it', () => {
  for (const [scheme, moment, written] of rows) {
    expect(lookOf(moment, scheme).ground).toBe(written === 'ink' ? 'light' : 'dark');
  }
  const dark = rows.filter(([scheme]) => scheme === 'dark');
  expect(new Set(dark.map(([, , written]) => written))).toEqual(new Set(['ivory']));
});

test('the sun crosses the sky from dawn to dusk, and leaves it to a moon that keeps its place', () => {
  const day = EVERY_MINUTE.filter((now) => momentAt(now) !== 'night');
  const suns = day.map(sunAt);
  suns.forEach((sun, index) => {
    expect(sun.across).toBeGreaterThanOrEqual(suns[index - 1]?.across ?? 0);
    expect(sun.across).toBeLessThan(1);
    expect(sun.up).toBeGreaterThanOrEqual(0);
    expect(sun.up).toBeLessThanOrEqual(1);
  });

  // Already up at dawn, at its highest near noon, on the horizon at dusk.
  expect(suns[0]?.up).toBeGreaterThan(0.1);
  const highest = day[suns.findIndex(({ up }) => up === Math.max(...suns.map((sun) => sun.up)))]!;
  expect(highest).toBeGreaterThan(at(12));
  expect(highest).toBeLessThan(at(13));
  expect(day.filter((now) => momentAt(now) === 'dusk').map((now) => sunAt(now).up)).toEqual(
    Array(90).fill(0),
  );

  const moons = EVERY_MINUTE.filter((now) => momentAt(now) === 'night').map(sunAt);
  expect(new Set(moons.map((moon) => JSON.stringify(moon))).size).toBe(1);
  expect(moons[0]?.up).toBeGreaterThan(0.5);
});
