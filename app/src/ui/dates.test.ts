import { formatAgo, formatCopyDate, formatSyncedAt, formatToday, nextMidnight } from '@/ui/dates';

const at = (date: string) => Date.parse(date);

describe('Dates are French, by local calendar day', () => {
  test('the tests run in Paris time', () => {
    expect(new Date(at('2026-12-03T00:30:00+01:00')).getHours()).toBe(0);
  });

  test.each([
    ['2026-12-03T00:30:00+01:00', 'Jeudi 3 décembre'],
    ['2026-12-02T23:59:59+01:00', 'Mercredi 2 décembre'],
    ['2026-08-15T12:00:00+02:00', 'Samedi 15 août'],
    ['2027-01-01T12:00:00+01:00', 'Vendredi 1er janvier'],
    ['2026-12-21T12:00:00+01:00', 'Lundi 21 décembre'],
  ])('today, at %s', (now, expected) => {
    expect(formatToday(at(now))).toBe(expected);
  });

  test.each([
    ['2026-12-03T00:10:00+01:00', 'de 00:10'],
    ['2026-12-02T23:50:00+01:00', "d'hier, 23:50"],
    ['2026-12-02T00:00:00+01:00', "d'hier, 00:00"],
    ['2026-12-01T23:59:00+01:00', 'du 1er décembre, 23:59'],
    ['2026-11-28T18:04:00+01:00', 'du 28 novembre, 18:04'],
    ['2025-11-28T18:04:00+01:00', 'du 28 novembre 2025, 18:04'],
  ])('the copy of %s', (ms, expected) => {
    expect(formatCopyDate(at(ms), at('2026-12-03T00:30:00+01:00'))).toBe(expected);
  });

  test('yesterday is the day before, through both clock changes', () => {
    // 25 October 2026 lasts 25 hours, 29 March 2026 lasts 23.
    expect(formatCopyDate(at('2026-10-25T00:30:00+02:00'), at('2026-10-26T00:10:00+01:00'))).toBe(
      "d'hier, 00:30",
    );
    expect(formatCopyDate(at('2026-03-28T23:50:00+01:00'), at('2026-03-30T00:10:00+02:00'))).toBe(
      'du 28 mars, 23:50',
    );
    expect(formatCopyDate(at('2026-03-29T00:30:00+01:00'), at('2026-03-30T00:10:00+02:00'))).toBe(
      "d'hier, 00:30",
    );
  });

  test.each([
    ['2026-12-03T08:04:00+01:00', 'à 08:04'],
    ['2026-12-02T18:04:00+01:00', 'hier à 18:04'],
    ['2026-11-28T18:04:00+01:00', 'le 28 novembre à 18:04'],
    ['2025-11-28T18:04:00+01:00', 'le 28 novembre 2025 à 18:04'],
  ])('a sync of %s', (ms, expected) => {
    expect(formatSyncedAt(at(ms), at('2026-12-03T10:00:00+01:00'))).toBe(expected);
  });

  test.each([
    ['2026-12-03T10:00:00+01:00', "à l'instant"],
    ['2026-12-03T09:59:01+01:00', "à l'instant"],
    ['2026-12-03T09:58:00+01:00', 'il y a 2 min'],
    ['2026-12-03T09:00:01+01:00', 'il y a 59 min'],
    ['2026-12-03T09:00:00+01:00', 'à 09:00'],
    ['2026-12-02T18:04:00+01:00', 'hier à 18:04'],
    // A clock set back: the sync is in the future.
    ['2026-12-03T10:05:00+01:00', "à l'instant"],
    ['2026-12-05T10:05:00+01:00', 'le 5 décembre à 10:05'],
  ])('how long ago was %s', (ms, expected) => {
    expect(formatAgo(at(ms), at('2026-12-03T10:00:00+01:00'))).toBe(expected);
  });

  test.each([
    ['2026-12-03T23:59:00+01:00', '2026-12-04T00:00:00+01:00'],
    ['2026-12-31T12:00:00+01:00', '2027-01-01T00:00:00+01:00'],
    ['2026-10-25T00:30:00+02:00', '2026-10-26T00:00:00+01:00'],
    ['2026-03-29T00:30:00+01:00', '2026-03-30T00:00:00+02:00'],
  ])('the midnight after %s', (now, expected) => {
    expect(nextMidnight(at(now))).toBe(at(expected));
  });
});
