import { apiClient } from '@/api/client';
import { openOfflineCopy, openOfflineQueue } from '@/features/offline/db/expoCacheDb';
import { createSyncEngine, type SyncEngine } from '@/features/offline/sync';

/**
 * The engine of the running app: expo-sqlite (the copy and its queue) and the build's server. Alone in its module, so that
 * a test of the routes replaces it by an engine on node:sqlite (library design D12).
 */
export function createAppEngine(): SyncEngine {
  return createSyncEngine({
    openDb: openOfflineCopy,
    openQueue: openOfflineQueue,
    client: apiClient,
    writeClient: apiClient,
  });
}
