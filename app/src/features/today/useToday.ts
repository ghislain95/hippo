import {
  countItems,
  itemToResume,
  listItems,
  reviewCounts,
  type ItemFilters,
  type LibraryEntry,
  type ReviewCounts,
} from '@/features/offline/queries';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';

/** The most items « À lire » shows (RG-100). */
const READING_LIMIT = 5;

const TO_READ: ItemFilters = { readStatus: 'to_read' };

export type Today = {
  /**
   * What « Revue de la nuit » counts; null without an item analysed since the last review, or
   * while the copy does not know its date (review design D4, D5).
   */
  review: ReviewCounts | null;
  /** The item read last, if one is in progress (RG-101). */
  resume: LibraryEntry | null;
  /** The newest items to read that have a fiche. */
  reading: LibraryEntry[];
  /** The number of items to read of the library, pending ones included. */
  toRead: number;
};

/** The blocks of Aujourd'hui, read together. */
export function useToday(): CopyQuery<Today> {
  return useCopyQuery(['today'], async (db) => {
    const counts = await reviewCounts(db);
    return {
      // Proposals alone show no block (RG-73).
      review: counts !== null && counts.items > 0 ? counts : null,
      resume: await itemToResume(db),
      reading: await listItems(db, { ...TO_READ, hasFiche: true, limit: READING_LIMIT }),
      toRead: await countItems(db, TO_READ),
    };
  });
}
