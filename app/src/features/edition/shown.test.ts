import { pastMornings, shownDay } from '@/features/offline/editions';
import { firstEditionDay } from '@/ui/dates';

import { blockState } from './shown';

const at = (time: string) => Date.parse(`2026-12-${time}:00+01:00`);
const morning = (date: string, events = 3) => ({ date: `2026-12-${date}`, events });

/** What the copy answers on `today` (Paris), holding the mornings of `days`. */
const copy = (today: string, days: string[], checked: string | null = null) => {
  const mornings = days.map((date) => morning(date));
  return {
    day: shownDay(`2026-12-${today}`, mornings),
    mornings,
    checkedMs: checked === null ? null : at(checked),
  };
};

describe("Which edition Aujourd'hui shows (edition-redesign design D7)", () => {
  test.each([
    ['the one of the day, whatever the hour', '17T00:10', copy('17', ['17', '16']), false],
    ['the one of yesterday from midnight', '17T00:10', copy('17', ['16']), true],
    [
      'the one of yesterday until the one of the day is there',
      '17T11:00',
      copy('17', ['16']),
      true,
    ],
  ])('%s', (_case, now, held, past) => {
    expect(blockState(at(now), held)).toMatchObject({ kind: 'edition', past });
  });

  test.each([
    ['before 5:00, nothing', '16T04:59', copy('16', ['15']), null],
    ['from 5:00, it is awaited', '16T05:00', copy('16', ['15']), 'awaited'],
    ['until 6:15', '16T06:14', copy('16', ['15']), 'awaited'],
    ['from 6:15, it is late', '16T06:15', copy('16', ['15']), 'late'],
    ['checked before noon', '16T15:00', copy('16', ['15'], '16T11:59'), 'late'],
    ['checked at noon, there is none', '16T15:00', copy('16', ['15'], '16T12:00'), 'none'],
    ['checked yesterday after noon', '16T15:00', copy('16', ['15'], '15T18:00'), 'late'],
    ['checked yesterday, at 5:30', '16T05:30', copy('16', ['15'], '15T18:00'), 'awaited'],
  ])('above the edition of yesterday, %s', (_case, now, held, awaited) => {
    expect(blockState(at(now), held)).toMatchObject({ kind: 'edition', past: true, awaited });
  });

  test('the edition of the day has nothing above it', () => {
    expect(blockState(at('16T15:00'), copy('16', ['16']))).toMatchObject({ awaited: null });
  });

  test.each([
    ['at 5:00', '16T05:00', 'awaited'],
    ['at 15:00', '16T15:00', 'late'],
    // At most until the end of the day: after midnight the edition of two days ago is gone, and
    // nothing is said of the one of the day before 05:00.
    ['just after midnight, nothing', '17T00:01', null],
    ['at 04:59, nothing', '16T04:59', null],
  ])('without yesterday, what is known is alone, %s', (_case, now, why) => {
    const today = now.slice(0, 2);
    expect(blockState(at(now), copy(today, ['14']))).toEqual({
      kind: 'missing',
      why,
      others: true,
    });
  });

  test('without any morning of the seven days, nothing', () => {
    expect(blockState(at('16T15:00'), copy('16', [], '16T14:00'))).toEqual({ kind: 'nothing' });
    expect(blockState(at('16T15:00'), copy('16', ['09'], '16T14:00'))).toEqual({
      kind: 'nothing',
    });
  });
});

describe('The previous mornings', () => {
  test('are those of the seven days but the one shown', () => {
    expect(
      pastMornings(copy('16', ['16', '15', '10', '09']), firstEditionDay(at('16T07:00'))).map(
        dateOf,
      ),
    ).toEqual(['2026-12-15', '2026-12-10']);
  });

  test('leave out the edition of yesterday while it is shown', () => {
    expect(
      pastMornings(copy('16', ['15', '14']), firstEditionDay(at('16T07:00'))).map(dateOf),
    ).toEqual(['2026-12-14']);
  });
});

const dateOf = ({ date }: { date: string }) => date;
