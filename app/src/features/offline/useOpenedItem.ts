import { useContext, useState } from 'react';

import type { components } from '@/api/schema.gen';
import type { CategoryNode } from '@/features/offline/categoryTree';
import {
  getFicheEntry,
  listCategories,
  listContentTypes,
  type FicheEntry,
} from '@/features/offline/queries';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';
import { SyncContext } from '@/features/offline/useSyncState';

let instants = 0;

/** Orders the reads of an item and the writes made on it: later is greater. */
export function nextInstant(): number {
  instants += 1;
  return instants;
}

export type OpenedItem = {
  /** Null for an id the copy lacks. */
  entry: FicheEntry | null;
  tree: CategoryNode[];
  types: components['schemas']['ContentType'][];
  /** When this read began (`nextInstant`): it shows every write kept before. */
  readAt: number;
};

/**
 * An item for a sheet that changes it, with the categories and the types it can be given
 * (secondary-categories design D8). `useFicheEntry` may still answer, for a moment, the item as it
 * was before the last write: a sheet that started from it would send it back and lose that write.
 * So it is read anew at each opening, once every write asked before is in the queue, then followed.
 */
export function useOpenedItem(itemId: string): CopyQuery<OpenedItem> {
  const engine = useContext(SyncContext);
  const [opening] = useState(nextInstant);
  return useCopyQuery(['opened', itemId, opening], async (db) => {
    const readAt = nextInstant();
    const stores = await engine?.stores();
    // The queue first: a write that leaves it is in the copy already.
    const writes = stores ? await stores.queue.pendingAfterWrites(itemId) : [];
    return {
      entry: await getFicheEntry(db, writes, itemId),
      tree: await listCategories(db),
      types: await listContentTypes(db),
      readAt,
    };
  });
}
