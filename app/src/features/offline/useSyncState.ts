import { createContext, useCallback, useContext, useSyncExternalStore } from 'react';

import type { CacheDb } from '@/features/offline/db/CacheDb';
import type { SyncEngine, SyncState } from '@/features/offline/sync';

/**
 * The TanStack Query keys of everything read from the copy start with this: the provider
 * invalidates them when the visible copy changed (library design D4).
 */
export const OFFLINE_QUERY_KEY = ['offline'] as const;

export const SyncContext = createContext<SyncEngine | null>(null);

function useSyncEngine(): SyncEngine {
  const engine = useContext(SyncContext);
  if (engine === null) {
    throw new Error('The offline copy is read inside SyncProvider only');
  }
  return engine;
}

/**
 * A part of the sync state, for the components that must not follow the rest (the rows received
 * change after each page): `select` answers a primitive.
 */
export function useSyncSelector<T extends string | number | boolean | null>(
  select: (state: SyncState) => T,
): T {
  const engine = useSyncEngine();
  return useSyncExternalStore(engine.subscribe, () => select(engine.getState()));
}

/**
 * Whether the server was out of reach at the last sync, read when it is called: for what is done once
 * its screen may be left.
 */
export function useIsOffline(): () => boolean {
  const engine = useSyncEngine();
  return useCallback(() => engine.getState().kind === 'offline', [engine]);
}

/** Whether a sync has started since the launch. */
export function useSyncStarted(): boolean {
  const engine = useSyncEngine();
  return useSyncExternalStore(engine.subscribe, engine.hasStarted);
}

/** The state of the sync, for the screens. */
export function useSyncState(): SyncState {
  const engine = useSyncEngine();
  return useSyncExternalStore(engine.subscribe, engine.getState);
}

/** Asks for a sync (pull to refresh); the promise resolves when it has ended. */
export function useRequestSync(): () => Promise<void> {
  return useSyncEngine().sync;
}

/** The copy, for the queries of the screens; null when it is unavailable. */
export function useOfflineDatabase(): () => Promise<CacheDb | null> {
  const engine = useSyncEngine();
  return useCallback(() => engine.database(), [engine]);
}
