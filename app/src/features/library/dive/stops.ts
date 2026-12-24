import { bandsOf, periodOf, type Period } from '@/features/library/bands';
import { rankOn, type DatedItem } from '@/features/offline/queries';
import { monthsBefore } from '@/ui/dates';

/** What « Plonger » shows of a period (RG-152): its number of items, and three of them at most. */
export type DiveStop = {
  key: string;
  title: string;
  period: Period;
  /** Every item captured in the period, those without a fiche included. */
  count: number;
  /** 0 for the current month, and for the current week whatever month it started in. */
  monthsAgo: number;
  /** The ids of those drawn for the day, newest first. */
  shown: string[];
};

const MOST_SHOWN = 3;

/**
 * The stops of « Plonger », from the most recent to the oldest (dive design D1): the dated bands of a
 * list, the pin ignored, but those without any fiche. `items` are all those of the copy, newest first.
 */
export function stopsOf(items: readonly DatedItem[], now: number): DiveStop[] {
  const bands = bandsOf(
    items.map(({ createdMs }) => ({ createdMs, pinned: false })),
    now,
  );
  // In the order of the bands: each holds the items that follow those of the one before.
  let start = 0;
  return bands.flatMap(({ key, title, count }) => {
    const held = items.slice(start, start + count);
    start += count;
    const [first] = held;
    const shown = drawnFrom(held, now);
    if (first === undefined || shown.length === 0) {
      return [];
    }
    const period = periodOf(key, first.createdMs, now);
    const monthsAgo = period.before === null ? 0 : monthsBefore(period.from, now);
    return [{ key, title, period, count, monthsAgo, shown }];
  });
}

/** Whether a stop has « Tout voir »: it holds more items than it shows. */
export function holdsMore({ count, shown }: Pick<DiveStop, 'count' | 'shown'>): boolean {
  return count > shown.length;
}

/**
 * The lowest ranks of the day among the items that have a fiche, in the order of `items`. The reading
 * status is not looked at: an item opened keeps its place.
 */
function drawnFrom(items: readonly DatedItem[], now: number): string[] {
  const drawn = items
    .filter(({ hasFiche }) => hasFiche)
    .map(({ id }) => ({ id, rank: rankOn(now, id) }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, MOST_SHOWN)
    .map(({ id }) => id);
  return items.flatMap(({ id }) => (drawn.includes(id) ? id : []));
}
