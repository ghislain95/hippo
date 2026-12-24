import { datedItems, entriesById, type LibraryEntry } from '@/features/offline/queries';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';
import { startOfDay } from '@/ui/dates';

import { stopsOf, type DiveStop } from './stops';

/** A stop, and the items it shows. */
export type ShownStop = { stop: DiveStop; entries: LibraryEntry[] };

export type Stops = {
  stops: ShownStop[];
  /** When the oldest item was captured, with or without a fiche; null without any item. */
  oldestMs: number | null;
};

/** All that « Plonger » shows, read whole (dive design D1): the list never waits for the copy. */
export function useStops(now: number): CopyQuery<Stops> {
  const day = startOfDay(now);
  return useCopyQuery(['dive', day], async (db) => {
    const items = await datedItems(db);
    const stops = stopsOf(items, day);
    const entries = await entriesById(
      db,
      stops.flatMap(({ shown }) => shown),
    );
    const byId = new Map(entries.map((entry) => [entry.summary.id, entry]));
    return {
      stops: stops.map((stop) => ({
        stop,
        entries: stop.shown.flatMap((id) => byId.get(id) ?? []),
      })),
      oldestMs: items.at(-1)?.createdMs ?? null,
    };
  });
}
