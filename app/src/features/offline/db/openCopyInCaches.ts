import { cacheFolderFrom } from '@/features/offline/db/cacheFolder';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { openCopy } from '@/features/offline/schema';

/** The file of the copy, in its folder. */
export const COPY_FILE_NAME = 'hippo-cache.db';

/**
 * Opens the copy in the caches folder derived from the default database folder (design D2,
 * D4): null, without opening anything, for an unexpected default folder, and null when its
 * schema cannot be created (an SQLite without FTS5). Null is the state « copy unavailable ».
 */
export async function openCopyInCaches(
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
    await openCopy(db, fingerprint);
    return db;
  } catch {
    // The copy is already unavailable (null is answered); a failed close changes nothing the
    // app sees, and the next opening starts from the file again.
    await db.close().catch(() => undefined);
    return null;
  }
}
