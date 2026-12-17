import { pastMornings, shownEdition } from './shown';

const at = (time: string) => Date.parse(`2026-12-${time}:00+01:00`);
const morning = (date: string, events = 3) => ({ date: `2026-12-${date}`, events });

/** What the copy answers for the edition day `day`, holding the mornings of `days`. */
const copy = (day: string, days: string[], checked: string | null = null) => ({
  day: `2026-12-${day}`,
  mornings: days.map((date) => morning(date)),
  checkedMs: checked === null ? null : at(checked),
});

describe("Which edition Aujourd'hui shows (news-today design D7)", () => {
  test.each([
    ['before 5:00, the one of the day before', '17T00:10', copy('16', ['16']), true, false],
    ['from 5:00 on, the one of the day', '16T07:00', copy('16', ['16', '15']), false, true],
  ])('%s', (_case, now, held, past, others) => {
    expect(shownEdition(at(now), held)).toEqual({ kind: 'edition', past, others });
  });

  test.each([
    ['before 5:00', '17T04:59', copy('16', ['15']), 'awaited'],
    ['from 5:00', '16T05:00', copy('16', ['15']), 'awaited'],
    ['until 6:15', '16T06:14', copy('16', ['15']), 'awaited'],
    ['from 6:15', '16T06:15', copy('16', ['15']), 'late'],
    ['checked before noon', '16T15:00', copy('16', ['15'], '16T11:59'), 'late'],
    ['checked at noon', '16T15:00', copy('16', ['15'], '16T12:00'), 'none'],
    ['checked yesterday after noon', '16T15:00', copy('16', ['15'], '15T18:00'), 'late'],
    // Before 6:15 a check of the day before says nothing of the edition to come.
    ['checked yesterday, at 5:30', '16T05:30', copy('16', ['15'], '15T18:00'), 'awaited'],
  ])('without it, %s', (_case, now, held, why) => {
    expect(shownEdition(at(now), held)).toEqual({ kind: 'missing', why, others: true });
  });

  test('without any morning of the seven days, nothing', () => {
    expect(shownEdition(at('16T15:00'), copy('16', [], '16T14:00'))).toEqual({ kind: 'nothing' });
    expect(shownEdition(at('16T15:00'), copy('16', ['09'], '16T14:00'))).toEqual({
      kind: 'nothing',
    });
  });
});

test('the previous mornings are those of the seven days but the one shown', () => {
  const held = copy('16', ['16', '15', '10', '09']);

  expect(pastMornings(at('16T07:00'), held).map(({ date }) => date)).toEqual([
    '2026-12-15',
    '2026-12-10',
  ]);
});
