// Where the mornings of a followed event are on its thread (follow-screens, news-screens design D1).
import { aFollowStep } from '@/features/offline/__fixtures__/builders';
import type { ShownFollow } from '@/features/offline/follows';

import { morningsOf, STEPS } from './mornings';

const story = (dates: string[], more: Partial<ShownFollow> = {}) => ({
  thread: [...dates].reverse().map((date) => aFollowStep(date)),
  startedOn: dates[0]!,
  lastStepOn: dates.at(-1)!,
  stoppedAt: null,
  ...more,
});

describe('Each story shows its mornings on a thread of ink', () => {
  test('the thread grows by a step a day, with a dot on each morning that moved', () => {
    const dates = ['2026-12-12', '2026-12-13', '2026-12-16', '2026-12-17'];
    expect(morningsOf(story(dates), '2026-12-17')).toMatchObject({ tip: 5, dots: [0, 1, 4, 5] });
    expect(morningsOf(story(dates), '2026-12-19')).toMatchObject({ tip: 7, dots: [0, 1, 4, 5] });
  });

  test('a story of this morning is one dot, without ink', () => {
    expect(morningsOf(story(['2026-12-17']), '2026-12-17')).toMatchObject({ tip: 0, dots: [0] });
  });

  test('past fourteen days, the first mornings leave it', () => {
    const dates = ['2026-12-01', '2026-12-03', '2026-12-04', '2026-12-17'];
    expect(morningsOf(story(dates), '2026-12-15')).toMatchObject({ tip: STEPS, dots: [0, 1, 14] });
    expect(morningsOf(story(dates), '2026-12-17')).toMatchObject({ tip: STEPS, dots: [0, 1, 14] });
    expect(morningsOf(story(dates), '2026-12-18')).toMatchObject({ tip: STEPS, dots: [0, 13] });
  });

  test('the last morning that moved stays at its left end, however quiet it has been', () => {
    expect(morningsOf(story(['2026-12-01', '2026-12-14']), '2026-12-31')).toMatchObject({
      tip: STEPS,
      dots: [0],
    });
  });

  test('a stopped story ends on the day it stopped, in Paris', () => {
    const stopped = story(['2026-12-01', '2026-12-03'], { stoppedAt: '2026-12-05T23:30:00Z' });
    expect(morningsOf(stopped, '2026-12-17')).toMatchObject({ tip: 5, dots: [0, 2] });
  });

  test('the last morning stands out when it is this one, whatever was done since', () => {
    const marked = (follow: ReturnType<typeof story>, today: string) =>
      morningsOf(follow, today).isToday;
    expect(marked(story(['2026-12-17']), '2026-12-17')).toBe(true);
    expect(marked(story(['2026-12-16', '2026-12-17']), '2026-12-17')).toBe(true);
    const stopped = { stoppedAt: '2026-12-17T09:00:00Z' };
    expect(marked(story(['2026-12-17'], stopped), '2026-12-17')).toBe(true);
    expect(marked(story(['2026-12-17']), '2026-12-18')).toBe(false);
  });

  test('a day is a step whatever its length, over the change of hour and of year', () => {
    expect(morningsOf(story(['2026-10-24', '2026-10-26']), '2026-10-27').dots).toEqual([0, 2]);
    expect(morningsOf(story(['2026-12-30', '2027-01-02']), '2027-01-02')).toMatchObject({
      tip: 3,
      dots: [0, 3],
    });
  });

  test('steps not read yet: the first and the last mornings, which the head tells', () => {
    const unread = story(['2026-12-12', '2026-12-16'], { thread: [] });
    expect(morningsOf(unread, '2026-12-17')).toMatchObject({ tip: 5, dots: [0, 4] });
  });
});
