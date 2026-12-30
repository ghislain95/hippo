import { moonAt, type MoonName } from './moonPhase';

const HOUR = 3_600_000;
const at = (date: string) => moonAt(Date.parse(date));

test('The phases are those of the sky', () => {
  const eclipsed = at('2026-08-12T17:46:00Z');
  expect(eclipsed.name).toBe('Nouvelle lune');
  expect(eclipsed.lit).toBeCloseTo(0, 2);

  const full = at('2025-09-07T18:12:00Z');
  expect(full.name).toBe('Pleine lune');
  expect(full.lit).toBeCloseTo(1, 2);

  // Meeus, example 48.a: 0.6786, by the long way.
  const example = at('1992-04-12T00:00:00Z');
  expect(example.lit).toBeCloseTo(0.68, 2);
  expect(example.grows).toBe(true);
  expect(example.name).toBe('Lune gibbeuse croissante');
});

test('the last quarter of 30 December 2026 is half lit, and wanes', () => {
  const { lit, grows, name } = at('2026-12-30T18:59:00Z');

  expect(lit).toBeCloseTo(0.5, 2);
  expect([grows, name]).toEqual([false, 'Dernier quartier']);
});

test('the eight names follow one another, the four instants for a day', () => {
  const seen: { name: MoonName; hours: number; grows: Set<boolean> }[] = [];
  const start = Date.parse('2026-08-12T17:46:00Z');
  for (let hour = 0; hour < 29 * 24; hour += 1) {
    const { name, grows } = moonAt(start + hour * HOUR);
    const last = seen.at(-1);
    if (last?.name === name) {
      last.hours += 1;
      last.grows.add(grows);
    } else {
      seen.push({ name, hours: 1, grows: new Set([grows]) });
    }
  }

  expect(seen.map(({ name }) => name)).toEqual([
    'Nouvelle lune',
    'Premier croissant',
    'Premier quartier',
    'Lune gibbeuse croissante',
    'Pleine lune',
    'Lune gibbeuse décroissante',
    'Dernier quartier',
    'Dernier croissant',
    'Nouvelle lune',
  ]);
  // The moon goes from 11.8 to 15.3 degrees a day.
  for (const { hours } of [2, 4, 6].map((instant) => seen[instant]!)) {
    expect(hours).toBeGreaterThanOrEqual(18);
    expect(hours).toBeLessThanOrEqual(26);
  }
  expect([1, 2, 3].map((phase) => [...seen[phase]!.grows])).toEqual([[true], [true], [true]]);
  expect([5, 6, 7].map((phase) => [...seen[phase]!.grows])).toEqual([[false], [false], [false]]);
});

test('how much is lit is never out of its bounds, over the century', () => {
  const start = Date.parse('2000-01-01T00:00:00Z');
  for (let day = 0; day < 36_525; day += 7) {
    const { lit } = moonAt(start + day * 24 * HOUR);
    expect(lit).toBeGreaterThanOrEqual(0);
    expect(lit).toBeLessThanOrEqual(1);
  }
});
