import {
  countItems,
  itemToResume,
  listItems,
  type ItemFilters,
  type LibraryEntry,
} from '@/features/offline/queries';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';

/** The most items « À lire » shows (RG-100). */
const READING_LIMIT = 5;

const TO_READ: ItemFilters = { readStatus: 'to_read' };

export type Today = {
  /** The item read last, if one is in progress (RG-101). */
  resume: LibraryEntry | null;
  /** The newest items to read that have a fiche. */
  reading: LibraryEntry[];
  /** The number of items to read of the library, pending ones included. */
  toRead: number;
};

/** The blocks of Aujourd'hui, read together. */
export function useToday(): CopyQuery<Today> {
  return useCopyQuery(['today'], async (db) => ({
    resume: await itemToResume(db),
    reading: await listItems(db, { ...TO_READ, hasFiche: true, limit: READING_LIMIT }),
    toRead: await countItems(db, TO_READ),
  }));
}
