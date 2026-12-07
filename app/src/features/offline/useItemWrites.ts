import { useContext, useMemo } from 'react';

import { createItemWrites, type ItemWrites } from '@/features/offline/itemWrites';
import { SyncContext } from '@/features/offline/useSyncState';

/** The item writes of RG-102, through the engine of `SyncProvider` (item-fiche design D7). */
export function useItemWrites(): ItemWrites {
  const engine = useContext(SyncContext);
  if (engine === null) {
    throw new Error('The item writes are made inside SyncProvider only');
  }
  return useMemo(() => createItemWrites(engine), [engine]);
}
