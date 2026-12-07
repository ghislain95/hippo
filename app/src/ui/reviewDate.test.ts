import { formatReviewDate } from '@/ui/dates';

const at = (date: string) => Date.parse(date);
// Monday 7 December 2026, 09:41.
const NOW = at('2026-12-07T09:41:00+01:00');

describe('The date of the last review, by local calendar day', () => {
  test.each([
    ['today', '2026-12-07T07:05:00+01:00', 'de 07:05'],
    ['midnight today', '2026-12-07T00:00:00+01:00', 'de 00:00'],
    ['yesterday', '2026-12-06T22:30:00+01:00', "d'hier, 22:30"],
    [
      'the last minute of the day before yesterday',
      '2026-12-05T23:59:00+01:00',
      'de samedi, 23:59',
    ],
    ['two days before', '2026-12-05T08:12:00+01:00', 'de samedi, 08:12'],
    ['three days before', '2026-12-04T08:12:00+01:00', 'de vendredi, 08:12'],
    ['six days before', '2026-12-01T08:12:00+01:00', 'de mardi, 08:12'],
    ['seven days before', '2026-11-30T08:12:00+01:00', 'du 30 novembre, 08:12'],
    ['beyond', '2026-11-28T08:00:00+01:00', 'du 28 novembre, 08:00'],
    ['the first of a month', '2026-11-01T08:00:00+01:00', 'du 1er novembre, 08:00'],
    ['another year', '2025-11-28T08:00:00+01:00', 'du 28 novembre 2025, 08:00'],
  ])('%s', (_name, date, expected) => {
    expect(formatReviewDate(at(date), NOW)).toBe(expected);
  });

  test('the days are counted by calendar, through both clock changes', () => {
    // 25 October 2026 lasts 25 hours, 29 March 2026 lasts 23.
    expect(formatReviewDate(at('2026-10-24T23:30:00+02:00'), at('2026-10-26T00:10:00+01:00'))).toBe(
      'de samedi, 23:30',
    );
    expect(formatReviewDate(at('2026-10-20T00:30:00+02:00'), at('2026-10-26T23:50:00+01:00'))).toBe(
      'de mardi, 00:30',
    );
    expect(formatReviewDate(at('2026-03-23T00:30:00+01:00'), at('2026-03-29T23:50:00+02:00'))).toBe(
      'de lundi, 00:30',
    );
    expect(formatReviewDate(at('2026-03-22T23:30:00+01:00'), at('2026-03-29T00:10:00+01:00'))).toBe(
      'du 22 mars, 23:30',
    );
  });
});
