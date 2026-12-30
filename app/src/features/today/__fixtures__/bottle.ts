// An item whose bottle comes on a Sunday that is known, for the tests of the screen. Imported by tests
// only; every title is fictitious.
import { anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { bottleSunday } from '@/features/offline/queries';

/** An item read to its end long ago, the last time on 14 March 2026. */
export const readLongAgo = (overrides: Partial<Item> = {}): Item => {
  const date = overrides.read_progress_at ?? '2026-03-14T19:30:00Z';
  return anItem({
    title: 'Le vocabulaire des nuages',
    created_at: '2025-11-02T09:00:00Z',
    analyzed_at: '2025-11-03T03:00:00Z',
    read_status: 'read',
    read_progress: 1,
    read_at: date,
    read_progress_at: date,
    ...overrides,
  });
};

/** `time` on the only Sunday of this item, as `now` of `renderApp`; or on a day after it. */
export function onItsSunday(item: Item, time = '09:00', daysAfter = 0): string {
  const sunday = new Date(bottleSunday(item.id, Date.parse(item.read_progress_at!)));
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(
    sunday.getFullYear(),
    sunday.getMonth(),
    sunday.getDate() + daysAfter,
    hours,
    minutes,
  ).toISOString();
}

/** One more item, read the same day as this one, whose bottle comes on the same Sunday. */
export function anotherOf(item: Item, overrides: Partial<Item> = {}): Item {
  for (;;) {
    const other = readLongAgo({ read_progress_at: item.read_progress_at, ...overrides });
    if (onItsSunday(other) === onItsSunday(item)) {
      return other;
    }
  }
}
