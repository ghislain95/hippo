import { useCallback, useEffect, useRef, useState } from 'react';

import { useRequestSync } from '@/features/offline/useSyncState';

/** How long the indicator stays at most: the sync line tells the rest (library design D6). */
export const PULL_RELEASE_MS = 1000;

/** Pulling the list requests a sync (ADR-0018) and lets the indicator go after a second at most. */
export function usePullToSync(): { refreshing: boolean; onRefresh: () => void } {
  const requestSync = useRequestSync();
  const [refreshing, setRefreshing] = useState(false);
  /** The timer of the pull under way, which is also what tells two pulls apart. */
  const pull = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onRefresh = useCallback(() => {
    if (pull.current !== null) {
      return;
    }
    // A sync that outlives its pull does not release the next one.
    const release = () => {
      if (pull.current === timer) {
        clearTimeout(timer);
        pull.current = null;
        setRefreshing(false);
      }
    };
    const timer = setTimeout(release, PULL_RELEASE_MS);
    pull.current = timer;
    setRefreshing(true);
    void requestSync().then(release);
  }, [requestSync]);

  useEffect(
    () => () => {
      if (pull.current !== null) {
        clearTimeout(pull.current);
        pull.current = null;
      }
    },
    [],
  );

  return { refreshing, onRefresh };
}
