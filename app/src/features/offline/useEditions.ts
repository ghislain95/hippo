import { useContext } from 'react';

import {
  editionOf,
  heldMornings,
  type HeldMornings,
  type StoredEdition,
} from '@/features/offline/editions';
import type { SyncEngine } from '@/features/offline/sync';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';
import { SyncContext } from '@/features/offline/useSyncState';

/** The mornings of the copy for an edition day, and the edition of that day, read together. */
export function useEditionOfDay(
  day: string,
): CopyQuery<HeldMornings & { edition: StoredEdition | null }> {
  return useCopyQuery(['editions', day], async (db) => ({
    ...(await heldMornings(db, day)),
    edition: await editionOf(db, day),
  }));
}

/** The mornings of the copy alone. */
export function useMornings(day: string): CopyQuery<HeldMornings> {
  return useCopyQuery(['mornings', day], (db) => heldMornings(db, day));
}

/** An edition of the copy; null when it does not hold it. */
export function useEdition(date: string): CopyQuery<StoredEdition | null> {
  return useCopyQuery(['edition', date], (db) => editionOf(db, date));
}

/**
 * « J'ai terminé » (RG-123), through the queue of `SyncProvider`'s engine, with or without network.
 * Rejects when it cannot be kept. The same function at each render.
 */
export function useFinishEdition(): SyncEngine['finishEdition'] {
  const engine = useContext(SyncContext);
  if (engine === null) {
    throw new Error('An edition is finished inside SyncProvider only');
  }
  return engine.finishEdition;
}
