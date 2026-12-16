import { bandKeyOf, bandsOf } from './bands';

const at = (date: string) => Date.parse(date);
const dated = (date: string, pinned = false) => ({ createdMs: at(date), pinned });

/** The titles and the numbers of the bands, in order. */
const shown = (now: string, dates: ReturnType<typeof dated>[]) =>
  bandsOf(dates, at(now)).map((band) => [band.title, band.count]);

describe('A list is cut in bands by the local calendar day', () => {
  const WEDNESDAY = '2026-12-16T10:00:00+01:00';

  test('pinned first, then the week, the month, and month by month', () => {
    // Out of order: the bands come from the dates, not from the order they are given in.
    expect(
      shown(WEDNESDAY, [
        dated('2025-12-24T10:00:00+01:00'),
        dated('2026-11-30T10:00:00+01:00'),
        dated('2026-12-13T23:59:00+01:00'),
        dated('2026-10-02T10:00:00+02:00', true),
        dated('2026-12-14T00:00:00+01:00'),
        dated('2026-11-02T10:00:00+01:00'),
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
    const monday = dated('2026-12-14T00:00:00+01:00');
    const before = dated('2026-12-13T23:59:59+01:00');

    for (const now of ['2026-12-14T00:00:00+01:00', '2026-12-20T23:59:59+01:00']) {
      expect(shown(now, [before, monday])).toEqual([
        ['Cette semaine', 1],
        ['Plus tôt en décembre', 1],
      ]);
    }
    expect(shown('2026-12-21T00:00:00+01:00', [before, monday])).toEqual([
      ['Plus tôt en décembre', 2],
    ]);
  });

  test('a week over two months takes the days of the one before', () => {
    expect(
      shown('2026-12-03T10:00:00+01:00', [
        dated('2026-12-02T10:00:00+01:00'),
        dated('2026-11-30T10:00:00+01:00'),
        dated('2026-11-29T10:00:00+01:00'),
      ]),
    ).toEqual([
      ['Cette semaine', 2],
      ['Novembre', 1],
    ]);
  });

  test('on 1 January, the week is over two years and December has its year', () => {
    expect(
      shown('2027-01-01T00:00:00+01:00', [
        dated('2027-01-01T00:00:00+01:00'),
        dated('2026-12-28T00:00:00+01:00'),
        dated('2026-12-27T23:59:00+01:00'),
        dated('2025-12-31T10:00:00+01:00'),
      ]),
    ).toEqual([
      ['Cette semaine', 2],
      ['Décembre 2026', 1],
      ['Décembre 2025', 1],
    ]);
  });

  test('both clock changes keep the days in their week', () => {
    expect(
      shown('2026-10-25T23:30:00+01:00', [
        dated('2026-10-19T00:00:00+02:00'),
        dated('2026-10-18T23:59:00+02:00'),
      ]),
    ).toEqual([
      ['Cette semaine', 1],
      ['Plus tôt en octobre', 1],
    ]);
    expect(
      shown('2026-03-29T23:30:00+02:00', [
        dated('2026-03-23T00:00:00+01:00'),
        dated('2026-03-22T23:59:00+01:00'),
      ]),
    ).toEqual([
      ['Cette semaine', 1],
      ['Plus tôt en mars', 1],
    ]);
  });

  test('a date in the future is in the week', () => {
    expect(shown(WEDNESDAY, [dated('2027-02-01T10:00:00+01:00')])).toEqual([['Cette semaine', 1]]);
  });

  test('a band without item is absent, and no item gives no band', () => {
    expect(shown(WEDNESDAY, [dated('2026-10-02T10:00:00+02:00')])).toEqual([['Octobre', 1]]);
    expect(bandsOf([], at(WEDNESDAY))).toEqual([]);
  });

  test('an item is in the band its key names', () => {
    const items = [
      dated('2026-12-15T10:00:00+01:00', true),
      dated('2026-12-15T10:00:00+01:00'),
      dated('2026-12-01T10:00:00+01:00'),
      dated('2025-12-01T10:00:00+01:00'),
    ];
    const keys = items.map((item) => bandKeyOf(item, at(WEDNESDAY)));

    expect(bandsOf(items, at(WEDNESDAY)).map((band) => band.key)).toEqual(keys);
    expect(new Set(keys).size).toBe(4);
  });
});
