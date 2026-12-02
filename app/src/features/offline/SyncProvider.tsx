import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { apiClient } from '@/api/client';
import { openOfflineCopy } from '@/features/offline/db/expoCacheDb';
import { createSyncEngine, type SyncEngine } from '@/features/offline/sync';
import { OFFLINE_QUERY_KEY, SyncContext } from '@/features/offline/useSyncState';

type Props = {
  children: ReactNode;
  /** The engine to use; the app's own (expo-sqlite, the build's server) when absent. */
  engine?: SyncEngine;
};

/**
 * Holds the offline copy and its sync for the whole app (design D15): syncs once mounted and
 * each time the app comes back from the background, cancels the running sync when it goes to
 * the background, and invalidates the `['offline', …]` queries after each applied page. Never
 * on a timer (ADR-0018).
 */
export function SyncProvider({ children, engine: given }: Props) {
  const queryClient = useQueryClient();
  const [engine] = useState(
    () => given ?? createSyncEngine({ openDb: openOfflineCopy, client: apiClient }),
  );

  useEffect(
    () =>
      engine.onApplied(() => {
        void queryClient.invalidateQueries({ queryKey: OFFLINE_QUERY_KEY });
      }),
    [engine, queryClient],
  );

  useEffect(() => {
    void engine.sync();
    let inBackground = false;
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background') {
        inBackground = true;
        engine.cancel();
      } else if (next === 'active' && inBackground) {
        inBackground = false;
        void engine.sync();
      }
    });
    return () => subscription.remove();
  }, [engine]);

  return <SyncContext.Provider value={engine}>{children}</SyncContext.Provider>;
}
