// Dates without an offset are those of the phone: the suite holds in any time zone (JEST_TZ, testing.md).
import { bandKeyOf, bandsOf, periodOf } from './bands';

const at = (date: string) => Date.parse(date);
const dated = (date: string, pinned = false) => ({ createdMs: at(date), pinned });

/** The titles and the numbers of the bands, in order. */
const shown = (now: string, dates: ReturnType<typeof dated>[]) =>
  bandsOf(dates, at(now)).map((band) => [band.title, band.count]);

describe('A list is cut in bands by the local calendar day', () => {
  const WEDNESDAY = '2026-12-16T10:00:00';

  test('pinned first, then the week, the month, and month by month', () => {
    // Out of order: the bands come from the dates, not from the order they are given in.
    expect(
      shown(WEDNESDAY, [
        dated('2025-12-24T10:00:00'),
        dated('2026-11-30T10:00:00'),
        dated('2026-12-13T23:59:00'),
        dated('2026-10-02T10:00:00', true),
        dated('2026-12-14T00:00:00'),
        dated('2026-11-02T10:00:00'),
      ]),
    ).toEqual([
      ['Épinglés', 1],
      ['Cette semaine', 1],
      ['Plus tôt en décembre', 1],
      ['Novembre', 2],
      ['Décembre 2025', 1],
    ]);
  });

  test('from Monday at 00:00 to Sunday at 23:59', () => {
    const monday = dated('2026-12-14T00:00:00');
    const before = dated('2026-12-13T23:59:59');

    for (const now of ['2026-12-14T00:00:00', '2026-12-20T23:59:59']) {
      expect(shown(now, [before, monday])).toEqual([
        ['Cette semaine', 1],
        ['Plus tôt en décembre', 1],
      ]);
    }
    expect(shown('2026-12-21T00:00:00', [before, monday])).toEqual([['Plus tôt en décembre', 2]]);
  });

  test('a week over two months takes the days of the one before', () => {
    expect(
      shown('2026-12-03T10:00:00', [
        dated('2026-12-02T10:00:00'),
        dated('2026-11-30T10:00:00'),
        dated('2026-11-29T10:00:00'),
      ]),
    ).toEqual([
      ['Cette semaine', 2],
      ['Novembre', 1],
    ]);
  });

  test('on 1 January, the week is over two years and December has its year', () => {
    expect(
      shown('2027-01-01T00:00:00', [
        dated('2027-01-01T00:00:00'),
        dated('2026-12-28T00:00:00'),
        dated('2026-12-27T23:59:00'),
        dated('2025-12-31T10:00:00'),
      ]),
    ).toEqual([
      ['Cette semaine', 2],
      ['Décembre 2026', 1],
      ['Décembre 2025', 1],
    ]);
  });

  test('both clock changes keep the days in their week', () => {
    expect(
      shown('2026-10-25T23:30:00', [dated('2026-10-19T00:00:00'), dated('2026-10-18T23:59:00')]),
    ).toEqual([
      ['Cette semaine', 1],
      ['Plus tôt en octobre', 1],
    ]);
    expect(
      shown('2026-03-29T23:30:00', [dated('2026-03-23T00:00:00'), dated('2026-03-22T23:59:00')]),
    ).toEqual([
      ['Cette semaine', 1],
      ['Plus tôt en mars', 1],
    ]);
  });

  test('a date in the future is in the week', () => {
    expect(shown(WEDNESDAY, [dated('2027-02-01T10:00:00')])).toEqual([['Cette semaine', 1]]);
  });

  test('a band without item is absent, and no item gives no band', () => {
    expect(shown(WEDNESDAY, [dated('2026-10-02T10:00:00')])).toEqual([['Octobre', 1]]);
    expect(bandsOf([], at(WEDNESDAY))).toEqual([]);
  });

  test('an item is in the band its key names', () => {
    const items = [
      dated('2026-12-15T10:00:00', true),
      dated('2026-12-15T10:00:00'),
      dated('2026-12-01T10:00:00'),
      dated('2025-12-01T10:00:00'),
    ];
    const keys = items.map((item) => bandKeyOf(item, at(WEDNESDAY)));

    expect(bandsOf(items, at(WEDNESDAY)).map((band) => band.key)).toEqual(keys);
    expect(new Set(keys).size).toBe(4);
  });
});

describe('A period is the days of a band', () => {
  const HOUR_MS = 3_600_000;
  /** The band of an item captured at `ms`, its pin ignored, and the period of that band. */
  const periodAt = (ms: number, now: number) => {
    const key = bandKeyOf({ createdMs: ms, pinned: false }, now);
    return { key, ...periodOf(key, ms, now) };
  };

  test('the week has no end, the rest of the month ends where it starts, a month where the next does', () => {
    const now = at('2026-12-16T10:00:00');
    const monday = at('2026-12-14T00:00:00');

    expect(periodAt(at('2026-12-15T10:00:00'), now)).toEqual({
      key: 'week',
      from: monday,
      before: null,
    });
    // By the clock of another iPhone.
    expect(periodAt(at('2027-02-01T10:00:00'), now)).toMatchObject({ from: monday });
    expect(periodAt(at('2026-12-13T23:59:59'), now)).toEqual({
      key: '2026-12',
      from: at('2026-12-01T00:00:00'),
      before: monday,
    });
    expect(periodAt(at('2026-10-31T10:00:00'), now)).toEqual({
      key: '2026-10',
      from: at('2026-10-01T00:00:00'),
      before: at('2026-11-01T00:00:00'),
    });
    expect(periodAt(at('2025-12-24T10:00:00'), now)).toEqual({
      key: '2025-12',
      from: at('2025-12-01T00:00:00'),
      before: at('2026-01-01T00:00:00'),
    });
  });

  test('A period ends where the week starts', () => {
    const now = at('2026-12-03T10:00:00');
    const monday = at('2026-11-30T00:00:00');

    expect(periodAt(at('2026-11-29T23:59:59'), now)).toEqual({
      key: '2026-11',
      from: at('2026-11-01T00:00:00'),
      before: monday,
    });
    expect(periodAt(monday, now)).toEqual({ key: 'week', from: monday, before: null });
  });

  test.each([
    ['in the middle of a month', '2026-12-16T10:00:00'],
    ['on the first of a month, a Tuesday', '2026-12-01T00:00:00'],
    ['on the first of a month, a Monday', '2026-06-01T00:00:00'],
    ['on the last Sunday of a month, at its last minute', '2026-05-31T23:59:59'],
    ['in a week over two years', '2027-01-01T00:00:00'],
    ['on the day the clocks go forward', '2026-03-29T03:30:00'],
    ['on the day after it', '2026-03-30T00:00:00'],
    ['on the day the clocks go back', '2026-10-25T02:30:00'],
    ['on the day after it', '2026-10-26T00:00:00'],
    // Those of New York, the second one on the first of a month, then those of Auckland.
    ['on the day they go forward in New York', '2026-03-08T03:30:00'],
    ['on the day they go back in New York', '2026-11-01T01:30:00'],
    ['on the day they go back in Auckland', '2026-04-05T02:30:00'],
    ['on the day they go forward in Auckland', '2026-09-27T03:30:00'],
  ])('%s, a date is in the period of its band and in no other', (_, date) => {
    const now = at(date);
    // Two years back, one ahead: every five hours, so that each hour of the day comes up.
    const steps = Array.from(
      { length: Math.ceil((3 * 366 * 24) / 5) },
      (_unused, n) => now + 366 * 24 * HOUR_MS - n * 5 * HOUR_MS,
    );
    const periods = new Map(steps.map((ms) => [periodAt(ms, now).key, periodAt(ms, now)]));
    // The first and the last instant of each, and those right outside.
    const edges = [...periods.values()].flatMap(({ from, before }) =>
      [from, before].flatMap((edge) => (edge === null ? [] : [edge - 1, edge])),
    );
    const heldBy = (ms: number) =>
      [...periods.values()]
        .filter(({ from, before }) => ms >= from && (before === null || ms < before))
        .map(({ key }) => key);
    const oldest = Math.min(...[...periods.values()].map(({ from }) => from));

    const wrong = [...steps, ...edges]
      .filter((ms) => ms >= oldest)
      .filter((ms) => JSON.stringify(heldBy(ms)) !== JSON.stringify([periodAt(ms, now).key]));

    expect(wrong.map((ms) => new Date(ms).toISOString())).toEqual([]);
    expect(periods.size).toBeGreaterThanOrEqual(25);
  });
});
