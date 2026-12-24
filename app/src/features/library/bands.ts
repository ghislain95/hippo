import type { ListDate } from '@/features/offline/queries';
import { formatMonth, startOfMonth, startOfWeek } from '@/ui/dates';

/** A part of a list, by date, with the number of items it holds in all (RG-131). */
export type Band = { key: string; title: string; count: number };

/** The capture dates of a dated band, in ms: `before` is left out, null when there is no end (RG-152). */
export type Period = { from: number; before: number | null };

export const PINNED_BAND = 'pinned';
const WEEK_BAND = 'week';

/** The local month of a date, « 2026-12 »: these keys sort as the months do. */
function monthKeyOf(ms: number): string {
  const date = new Date(ms);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * The band an item is in, by the phone's calendar: pinned; since Monday, a date in the future
 * included; else its month. The week wins over the month (library-shelves design D6).
 */
export function bandKeyOf(item: ListDate, now: number): string {
  if (item.pinned) {
    return PINNED_BAND;
  }
  return item.createdMs >= startOfWeek(now) ? WEEK_BAND : monthKeyOf(item.createdMs);
}

/**
 * The period of the dated band `key`, from the date `ms` of one of its items: exactly the dates
 * `bandKeyOf` puts in it (dive design D4). The week has no end, for a date in the future; a month ends
 * where the next one starts, or the week when it took its last days.
 */
export function periodOf(key: string, ms: number, now: number): Period {
  const week = startOfWeek(now);
  return key === WEEK_BAND
    ? { from: week, before: null }
    : { from: startOfMonth(ms), before: Math.min(startOfMonth(ms, 1), week) };
}

/** The bands of a list from the dates of all its items, in the order the list has them. */
export function bandsOf(dates: readonly ListDate[], now: number): Band[] {
  const found = new Map<string, { count: number; ms: number }>();
  for (const date of dates) {
    const key = bandKeyOf(date, now);
    found.set(key, { count: (found.get(key)?.count ?? 0) + 1, ms: date.createdMs });
  }
  const months = [...found.keys()]
    .filter((key) => key !== PINNED_BAND && key !== WEEK_BAND)
    .sort()
    .reverse();
  return [PINNED_BAND, WEEK_BAND, ...months].flatMap((key) => {
    const band = found.get(key);
    return band === undefined
      ? []
      : [{ key, title: titleOf(key, band.ms, now), count: band.count }];
  });
}

function titleOf(key: string, ms: number, now: number): string {
  if (key === PINNED_BAND) {
    return 'Épinglés';
  }
  if (key === WEEK_BAND) {
    return 'Cette semaine';
  }
  const month = formatMonth(ms, now);
  return key === monthKeyOf(now)
    ? `Plus tôt en ${month}`
    : month.charAt(0).toUpperCase() + month.slice(1);
}
