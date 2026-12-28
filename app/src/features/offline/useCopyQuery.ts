import { keepPreviousData, replaceEqualDeep, useQuery } from '@tanstack/react-query';
import { useContext } from 'react';

import type { CacheDb } from '@/features/offline/db/CacheDb';
import { TabFocusContext } from '@/features/offline/tabFocus';
import { OFFLINE_QUERY_KEY, useOfflineDatabase } from '@/features/offline/useSyncState';

type Answer<T> = { available: true; value: T } | { available: false };

export type CopyQuery<T> = {
  /** What the copy answered; undefined until then. While another key is read, the answer before. */
  value: T | undefined;
  /** The copy cannot be opened, or the read failed. */
  unavailable: boolean;
  /** `value` is the answer to this key on the copy as it is: nothing is being read. */
  settled: boolean;
  /** `value` is the answer to this key, even while it is being read again. */
  answered: boolean;
};

/**
 * Reads the copy for a screen (library design D4): never the network, no retry, the previous
 * answer kept while another is read, read again when the visible copy changed (the provider
 * invalidates the keys) and only while the screen's tab is shown; not at all with `enabled` false.
 * `kept`: the last answer stays however long nothing shows it, for one that is not read again.
 * `share`: gives a new answer the objects of the one before that it holds unchanged; by default those
 * at the same place.
 */
export function useCopyQuery<T>(
  key: readonly unknown[],
  read: (db: CacheDb) => Promise<T>,
  {
    enabled = true,
    kept = false,
    share = replaceEqualDeep,
  }: { enabled?: boolean; kept?: boolean; share?: (before: T, now: T) => T } = {},
): CopyQuery<T> {
  const database = useOfflineDatabase();
  const query = useQuery({
    queryKey: [...OFFLINE_QUERY_KEY, ...key],
    queryFn: async (): Promise<Answer<T>> => {
      const db = await database();
      return db === null ? { available: false } : { available: true, value: await read(db) };
    },
    enabled,
    retry: false,
    networkMode: 'always',
    // The copy only changes with a notification of the engine.
    staleTime: Infinity,
    structuralSharing: (before, now) => shared(before, now as Answer<T>, share),
    ...(kept ? { gcTime: Infinity } : {}),
    placeholderData: keepPreviousData,
    subscribed: useContext(TabFocusContext),
  });
  return {
    value: query.data?.available ? query.data.value : undefined,
    unavailable: query.isError || query.data?.available === false,
    // Stale: the copy changed while the tab was not shown, its answer is read once it is.
    settled: query.isSuccess && !query.isFetching && !query.isPlaceholderData && !query.isStale,
    answered: query.data !== undefined && !query.isPlaceholderData,
  };
}

function shared<T>(before: unknown, now: Answer<T>, share: (before: T, now: T) => T): Answer<T> {
  const was = before as Answer<T> | undefined;
  if (!was?.available || !now.available) {
    return now;
  }
  const value = share(was.value, now.value);
  return value === was.value ? was : { available: true, value };
}
