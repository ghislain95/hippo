import { contrast, tint } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import {
  lookAt,
  lookOf,
  momentAt,
  ON_WATER,
  poses,
  starsAt,
  sunAt,
  WATER,
  type Look,
  type Moment,
} from './moments';

/** An hour of the phone, on the day of the mock-up. */
const at = (hour: number, minute = 0) => new Date(2026, 11, 24, hour, minute).getTime();
const EVERY_MINUTE = Array.from({ length: 24 * 60 }, (_, minute) => at(0, minute));
const [INK, IVORY] = [tokens.colors.light.text, tokens.colors.dark.text];

const THEMES = ['light', 'dark'] as const;

test('The scene has the look of the hour', () => {
  const hours: [number, Moment][] = [
    [at(5), 'night'],
    [at(6, 40), 'dawn'],
    [at(8, 40), 'morning'],
    [at(14), 'afternoon'],
    [at(18, 30), 'evening'],
    [at(20, 35), 'dusk'],
    [at(22), 'night'],
    // And the whole night.
    [at(23, 59), 'night'],
    [at(0), 'night'],
  ];
  for (const scheme of THEMES) {
    for (const [now, moment] of hours) {
      expect(lookAt(now, scheme)).toEqual(lookOf(moment, scheme));
    }
    const looks = hours.map(([now]) => JSON.stringify(lookAt(now, scheme)));
    expect(new Set(looks).size).toBe(6);
  }
});

/** The colours of a look, each with its name. */
const coloursOf = ({ sky, sea, sun }: Look) => Object.entries({ ...sky, ...sea, sun });
/** How far a colour is from another, in parts of 255, at most. */
const farFrom = (one: string, other: string) =>
  Math.max(
    ...[1, 3, 5].map((start) =>
      Math.abs(
        Number.parseInt(one.slice(start, start + 2), 16) -
          Number.parseInt(other.slice(start, start + 2), 16),
      ),
    ),
  );

test('The colours go from one hour to the next without a jump', () => {
  for (const scheme of THEMES) {
    const jumps: [string, string][] = [];
    EVERY_MINUTE.forEach((now, minute) => {
      const after = coloursOf(lookAt(EVERY_MINUTE[(minute + 1) % EVERY_MINUTE.length]!, scheme));
      coloursOf(lookAt(now, scheme)).forEach(([name, colour], index) => {
        if (farFrom(colour, after[index]![1]) > 2) {
          jumps.push([name, new Date(now).toTimeString().slice(0, 5)]);
        }
      });
    });

    // The last minute before the sky turns to ivory, then to ink.
    const turns = [
      ['top', '07:09'],
      ['top', '19:43'],
    ];
    expect(jumps).toEqual(scheme === 'light' ? turns : []);
  }
});

test('what is written on the sky turns with it, and only then', () => {
  const written = EVERY_MINUTE.map((now) => lookAt(now, 'light').written);
  const changes = written.flatMap((colour, minute) =>
    minute > 0 && colour !== written[minute - 1] ? [[minute, colour]] : [],
  );

  expect(changes).toEqual([
    [7 * 60 + 10, INK],
    [19 * 60 + 44, IVORY],
  ]);
  expect(new Set(EVERY_MINUTE.map((now) => lookAt(now, 'dark').written))).toEqual(new Set([IVORY]));
});

test('the mascot changes at its own hours', () => {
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

/** On the sky, on the near sea, then on it over the lightest colour of the mascot, ivory. */
function contrastsOf({ written, sky, sea }: Look): [number, number, number] {
  return [
    contrast(written, sky.top),
    contrast(ON_WATER, sea.near),
    contrast(ON_WATER, tint(IVORY, sea.near, 1 - WATER)),
  ];
}

test('Every hour is readable in both themes', () => {
  expect(ON_WATER).toBe(IVORY);
  const lowest = THEMES.map((scheme) => {
    const day = EVERY_MINUTE.map((now) => contrastsOf(lookAt(now, scheme)));
    return [0, 1, 2].map((place) => Math.min(...day.map((contrasts) => contrasts[place]!)));
  });
  expect(Math.min(...lowest.flat())).toBeGreaterThanOrEqual(4.5);
  // The margins of the design (living-today D2).
  expect(lowest.map((places) => places.map((value) => Math.round(value * 10) / 10))).toEqual([
    [4.7, 5.2, 4.7],
    [14.2, 9.1, 7.9],
  ]);

  const computed = rows.map(([scheme, moment]) => {
    const { written } = lookOf(moment, scheme);
    const contrasts = contrastsOf(lookOf(moment, scheme));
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

/** From a minute to another, each in turn. */
const between = (from: number, to: number) =>
  EVERY_MINUTE.filter((now) => now >= from && now <= to).map(sunAt);

test('The sun sets and the moon rises', () => {
  const evening = between(at(19), at(22));
  const morning = between(at(3), at(6));
  for (const [minutes, first] of [
    [evening, 'sun'],
    [morning, 'moon'],
  ] as const) {
    const turn = minutes.findIndex(({ body }) => body !== first);
    expect(turn).toBeGreaterThan(0);
    // One goes down until nothing of it shows, then only the other comes out.
    const [setting, rising] = [minutes.slice(0, turn), minutes.slice(turn)];
    expect(new Set(rising.map(({ body }) => body)).size).toBe(1);
    expect(setting.at(-1)!.up).toBeLessThan(-0.95);
    expect(rising[0]!.up).toBeLessThan(-0.95);
    expect(Math.min(...setting.map(({ up }) => up))).toBe(setting.at(-1)!.up);
    expect(Math.min(...rising.map(({ up }) => up))).toBe(rising[0]!.up);
    // Neither by a jump: a thirtieth of the way at a time.
    for (const part of [setting, rising]) {
      part.slice(1).forEach(({ across, up }, index) => {
        expect(Math.abs(up - part[index]!.up)).toBeLessThan(0.04);
        expect(Math.abs(across - part[index]!.across)).toBeLessThan(0.01);
      });
    }
  }
  // On the horizon when dusk begins, and at sunrise.
  expect([sunAt(at(19, 35)).up, sunAt(at(5)).up]).toEqual([0, 0]);
});

test('the sun crosses the sky by day, and leaves it to a moon that stays by night', () => {
  const day = EVERY_MINUTE.filter((now) => sunAt(now).body === 'sun');
  expect([day[0], day.at(-1)]).toEqual([at(4, 30), at(20, 4)]);
  const suns = day.map(sunAt);
  suns.forEach((sun, index) => {
    expect(sun.across).toBeGreaterThanOrEqual(suns[index - 1]?.across ?? 0);
    expect(sun.across).toBeLessThan(1);
    expect(sun.up).toBeGreaterThanOrEqual(-1);
    expect(sun.up).toBeLessThanOrEqual(1);
  });

  // Well up at dawn, at its highest near noon.
  expect(sunAt(at(6)).up).toBeGreaterThan(0.1);
  const highest = day[suns.findIndex(({ up }) => up === Math.max(...suns.map((sun) => sun.up)))]!;
  expect(highest).toBeGreaterThan(at(12));
  expect(highest).toBeLessThan(at(13));

  const moons = [...between(at(21, 35), at(23, 59)), ...between(at(0), at(3))];
  expect(new Set(moons.map((moon) => JSON.stringify(moon))).size).toBe(1);
  expect(moons[0]!.up).toBeGreaterThan(0.5);
});

test('the stars come and go with the dark, without a jump', () => {
  const stars = EVERY_MINUTE.map(starsAt);
  stars.forEach((opacity, minute) => {
    expect(Math.abs(opacity - stars[(minute + 1) % stars.length]!)).toBeLessThan(0.02);
  });

  expect([at(23), at(0), at(4)].map(starsAt)).toEqual([1, 1, 1]);
  expect([at(8), at(12), at(19)].map(starsAt)).toEqual([0, 0, 0]);
  expect(starsAt(at(20, 35))).toBeGreaterThan(0.5);
});
