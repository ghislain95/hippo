import { ExtensionStorage } from '@bacons/apple-targets';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { appEngine } from '@/features/offline/appEngine';
import type { SyncEngine } from '@/features/offline/sync';
import { OFFLINE_QUERY_KEY, SyncContext } from '@/features/offline/useSyncState';

type Props = {
  children: ReactNode;
  /** The engine to use; the app's own (expo-sqlite, the build's server, `appEngine`) when absent. */
  engine?: SyncEngine;
};

/** Changes of the copy closer than this are read once (library design D4). */
export const INVALIDATION_GROUP_MS = 300;

/**
 * Holds the offline copy and its sync for the whole app (design D15): syncs once mounted and
 * each time the app comes back from the background, cancels the running sync when it goes to
 * the background, and invalidates the `['offline', …]` queries when the visible copy changed: at
 * once, then the changes of the next 300 ms together. Never syncs on a timer (ADR-0018).
 *
 * Going to the background also asks iOS to redraw the widget of the edition (RG-136, ios-widget
 * design D8), which then reads the server itself: what was read here shows on the home screen once
 * sent. The only thing the app ever tells the widget (ADR-0049): never `ExtensionStorage.set`/`get`.
 */
export function SyncProvider({ children, engine: given }: Props) {
  const queryClient = useQueryClient();
  const [engine] = useState(() => given ?? appEngine());

  useEffect(() => {
    let grouping: ReturnType<typeof setTimeout> | null = null;
    let changed = false;
    const invalidate = () => {
      void queryClient.invalidateQueries({ queryKey: OFFLINE_QUERY_KEY });
      grouping = setTimeout(() => {
        grouping = null;
        if (changed) {
          changed = false;
          invalidate();
        }
      }, INVALIDATION_GROUP_MS);
    };
    const unsubscribe = engine.onApplied(() => {
      if (grouping === null) {
        invalidate();
      } else {
        changed = true;
      }
    });
    return () => {
      unsubscribe();
      if (grouping !== null) {
        clearTimeout(grouping);
      }
    };
  }, [engine, queryClient]);

  useEffect(() => {
    void engine.sync();
    // Started by iOS for the background task, the app is already there: its first opening syncs.
    let inBackground = AppState.currentState === 'background';
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background') {
        inBackground = true;
        engine.cancel();
        ExtensionStorage.reloadWidget();
      } else if (next === 'active' && inBackground) {
        inBackground = false;
        void engine.sync();
      }
    });
    return () => subscription.remove();
  }, [engine]);

  return <SyncContext.Provider value={engine}>{children}</SyncContext.Provider>;
}
