import { periodLines } from './periodLines';
import { stopsOf } from './stops';

const captured = (...dates: string[]) =>
  dates.map((date, n) => ({ id: `${n}`, createdMs: Date.parse(date), hasFiche: true }));

/** The lines of the menu, each with the place of the stop that it goes to. */
const linesAt = (now: string, ...dates: string[]) => {
  const today = Date.parse(now);
  const stops = stopsOf(captured(...dates), today);
  const placeOf = (key: string) => stops.findIndex((stop) => stop.key === key);
  return periodLines(stops, today).map((line) =>
    'lines' in line
      ? [line.title, line.lines.map(({ title, key }) => [title, placeOf(key)])]
      : [line.title, placeOf(line.key)],
  );
};

describe('The lines of the menu of periods', () => {
  test('each goes to its stop, through the years', () => {
    expect(
      linesAt(
        '2026-12-16T10:00:00',
        '2026-12-15T10:00:00',
        '2026-10-05T10:00:00',
        '2025-12-31T10:00:00',
        '2025-05-05T10:00:00',
        '2023-01-01T10:00:00',
      ),
    ).toEqual([
      ['Cette semaine', 0],
      ['Octobre', 1],
      [
        '2025',
        [
          ['Décembre 2025', 2],
          ['Mai 2025', 3],
        ],
      ],
      ['2023', [['Janvier 2023', 4]]],
    ]);
  });

  test('a week that started last year is of this one', () => {
    // Friday 1 January 2027: its week started on Monday 28 December.
    expect(linesAt('2027-01-01T10:00:00', '2026-12-29T10:00:00', '2026-12-20T10:00:00')).toEqual([
      ['Cette semaine', 0],
      ['2026', [['Décembre 2026', 1]]],
    ]);
  });
});
