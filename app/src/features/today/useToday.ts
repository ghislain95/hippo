import {
  bottleItem,
  countItems,
  fichesToRead,
  forgottenItem,
  itemToResume,
  reviewCounts,
  type Bottle,
  type ItemFilters,
  type LibraryEntry,
  type ReviewCounts,
} from '@/features/offline/queries';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';
import { startOfDay } from '@/ui/dates';

/** The most items « À lire » shows (RG-100). */
const READING_LIMIT = 5;

const TO_READ: ItemFilters = { readStatus: 'to_read' };

export type Today = {
  /**
   * What « Revue de la nuit » counts; null without an item analysed since the last review, or
   * while the copy does not know its date (review design D4, D5).
   */
  review: ReviewCounts | null;
  /** The item read last among those whose place is kept, if there is any (RG-101). */
  resume: LibraryEntry | null;
  /** The newest items to read that have a fiche. */
  reading: LibraryEntry[];
  /** The number of items to read of the library, pending ones included. */
  toRead: number;
  /** The item to read captured long ago that comes back up on that day, if there is any (RG-151). */
  forgotten: LibraryEntry | null;
  /** What the bottle on the sea holds, on a Sunday that has one (RG-167). */
  bottle: Bottle | null;
};

/** The blocks of Aujourd'hui on the day of `now`, read together, and again when the day changes. */
export function useToday(now: number): CopyQuery<Today> {
  const day = startOfDay(now);
  return useCopyQuery(['today', day], async (db) => {
    const counts = await reviewCounts(db);
    const reading = await fichesToRead(db, READING_LIMIT);
    const resume = await itemToResume(db);
    return {
      // Proposals alone show no block (RG-73).
      review: counts !== null && counts.items > 0 ? counts : null,
      resume,
      reading,
      toRead: await countItems(db, TO_READ),
      forgotten: await forgottenItem(db, { now: day, shown: reading.map((e) => e.summary.id) }),
      bottle: await bottleItem(db, { now: day, shown: resume?.summary.id ?? null }),
    };
  });
}
