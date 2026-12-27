// The mornings of a followed event on its thread of ink (news-screens design D1): how far the ink
// goes, and where its dots are. Pure: the day is given.
import type { ShownFollow } from '@/features/offline/follows';
import { parisTime } from '@/ui/dates';

import { QUIET_MORNINGS } from './view';

/** The steps of a thread, a day each, from one morning to the next: as long as a quiet one lives. */
export const STEPS = QUIET_MORNINGS;

export type Mornings = {
  /** How many steps the ink goes, from 0 to `STEPS`. */
  tip: number;
  /** The mornings that brought something, from the first, each at its step of the thread. */
  dots: number[];
  /** The last one is of `today`: it stands out. */
  isToday: boolean;
};

const DAY_MS = 24 * 60 * 60 * 1000;
/** The days from a date to another, « 2026-12-17 », whatever the length of each. */
const daysFrom = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY_MS;

/**
 * The thread starts on the first morning and grows by a step a day, up to `today` or to the day it was
 * stopped; past `STEPS`, its first mornings leave it. The last one that brought something always shows.
 */
export function morningsOf(
  {
    thread,
    startedOn,
    lastStepOn,
    stoppedAt,
  }: Pick<ShownFollow, 'thread' | 'startedOn' | 'lastStepOn' | 'stoppedAt'>,
  today: string,
): Mornings {
  // Not read yet, its head still tells the first and the last.
  const known = thread.length > 0 ? thread.map(({ date }) => date) : [startedOn, lastStepOn];
  const dates = [...new Set(known)].sort();
  const [first = today, last = first] = [dates[0], dates.at(-1)];
  const until = stoppedAt === null ? today : parisTime(Date.parse(stoppedAt)).date;
  const end = until < last ? last : until;
  const age = daysFrom(first, end);
  const gone = Math.max(0, age - STEPS);
  const places = dates.map((date) => daysFrom(first, date) - gone);
  return {
    tip: Math.min(age, STEPS),
    dots: places.flatMap((at, index) => (at >= 0 ? [at] : index === places.length - 1 ? [0] : [])),
    isToday: dates.at(-1) === today,
  };
}
