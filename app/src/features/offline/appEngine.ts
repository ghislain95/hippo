import { apiClient } from '@/api/client';
import { uploadImage } from '@/api/upload';
import { openOfflineCopy, openOfflineQueue } from '@/features/offline/db/expoCacheDb';
import { captureFiles } from '@/features/offline/queue/captureFiles';
import { createSyncEngine, type SyncEngine } from '@/features/offline/sync';

let shared: SyncEngine | null = null;

/**
 * The engine of the running app, created once: the screens and the background task of the morning
 * notification share it, so that the copy keeps one writer (morning-notification design D5).
 */
export function appEngine(): SyncEngine {
  shared ??= createAppEngine();
  return shared;
}

/**
 * The engine of the running app: expo-sqlite (the copy and its queue), expo-file-system (the images
 * of the captures) and the build's server. Alone in its module, so that a test of the routes
 * replaces it by an engine on node:sqlite (library design D12).
 */
export function createAppEngine(): SyncEngine {
  return createSyncEngine({
    openDb: openOfflineCopy,
    openQueue: openOfflineQueue,
    client: apiClient,
    writeClient: apiClient,
    captureFiles,
    uploadImage,
  });
}
