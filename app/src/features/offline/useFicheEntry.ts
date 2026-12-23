import { useContext } from 'react';

import { getFicheEntry, type FicheEntry } from '@/features/offline/queries';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';
import { SyncContext, useSyncSelector } from '@/features/offline/useSyncState';

export type FicheQuery = CopyQuery<FicheEntry | null> & {
  /** The sync state is « offline »: the network actions wait, the pending writes are counted. */
  offline: boolean;
};

/**
 * An item as the fiche shows it (item-fiche design D8): the copy's item with its writes of the
 * queue, pending and accepted, its names and its count of pending writes; null for an id the copy
 * lacks. A sheet that changes the item reads it with `useOpenedItem`.
 */
export function useFicheEntry(itemId: string): FicheQuery {
  const engine = useContext(SyncContext);
  const entry = useCopyQuery(['fiche', itemId], async (db) => {
    const stores = await engine?.stores();
    const writes = stores ? await stores.queue.pendingFor(itemId) : [];
    return getFicheEntry(db, writes, itemId);
  });
  const offline = useSyncSelector((state) => state.kind === 'offline');
  return { ...entry, offline };
}
