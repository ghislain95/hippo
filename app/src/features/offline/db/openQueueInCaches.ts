import { cacheFolderFrom } from '@/features/offline/db/cacheFolder';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { openQueue } from '@/features/offline/queue/queueSchema';

/** The file of the queue of writes, beside the copy's (item-fiche design D2). */
export const QUEUE_FILE_NAME = 'hippo-writes.db';

/**
 * Opens the queue in the copy's caches folder (`Library/Caches/SQLite`, never backed up, RG-92):
 * null, without opening anything, for an unexpected default folder, and null when its schema
 * cannot be created, or migrated without losing what waits. Null makes the copy unavailable: the engine opens both or neither.
 */
export async function openQueueInCaches(
  defaultFolder: string | null | undefined,
  openAt: (folder: string) => Promise<CacheDb>,
  fingerprint: string,
): Promise<CacheDb | null> {
  const folder = cacheFolderFrom(defaultFolder);
  if (folder === null) {
    return null;
  }
  const db = await openAt(folder);
  try {
    await openQueue(db, fingerprint);
    return db;
  } catch {
    // Unavailable (null is answered); a failed close changes nothing the app sees.
    await db.close().catch(() => undefined);
    return null;
  }
}
