import { useContext } from 'react';

import type { ShownShoppingList, SyncEngine } from '@/features/offline/sync';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';
import { SyncContext } from '@/features/offline/useSyncState';

function useEngine(): SyncEngine {
  const engine = useContext(SyncContext);
  if (engine === null) {
    throw new Error('The shopping list is read inside SyncProvider only');
  }
  return engine;
}

/** The shopping list with its pending changes (RG-109), read again at each change of it. */
export function useShoppingList(): CopyQuery<ShownShoppingList> {
  return useCopyQuery(['shopping'], useEngine().shoppingList);
}

/**
 * Changes the list, with or without network (RG-102). Rejects when the change cannot be kept. The
 * same function at each render.
 */
export function useChangeShoppingList(): SyncEngine['changeShoppingList'] {
  return useEngine().changeShoppingList;
}
