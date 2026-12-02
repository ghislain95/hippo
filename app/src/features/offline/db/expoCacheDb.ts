import { defaultDatabaseDirectory, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import { readConfig } from '@/config';
import {
  createWriteChain,
  type CacheDb,
  type CacheExecutor,
  type SqlParams,
} from '@/features/offline/db/CacheDb';
import { COPY_FILE_NAME, openCopyInCaches } from '@/features/offline/db/openCopyInCaches';
import { copyFingerprint } from '@/features/offline/schema';

// The only module that imports expo-sqlite (design D1). It holds no logic: it is checked on the
// simulator (task 8), the logic above it on node:sqlite in jest. Never the synchronous API.

/**
 * Opens the copy's file in `folder` (created if missing): reads on the shared connection, every
 * write chained on `withExclusiveTransactionAsync`, its own connection, in WAL mode (D7).
 */
export async function openExpoCacheDb(folder: string): Promise<CacheDb> {
  const db = await openDatabaseAsync(COPY_FILE_NAME, undefined, folder);
  await db.execAsync('PRAGMA journal_mode = WAL');
  const chain = createWriteChain();

  return {
    ...executorOf(db),
    write: <T>(task: (tx: CacheExecutor) => Promise<T>) =>
      chain(async () => {
        const outcome: { done: boolean; value?: T } = { done: false };
        await db.withExclusiveTransactionAsync(async (txn) => {
          outcome.value = await task(executorOf(txn));
          outcome.done = true;
        });
        if (!outcome.done) {
          throw new Error('The write of the offline copy did not run');
        }
        // Set by the task above, which resolved: the value is a T.
        return outcome.value as T;
      }),
    close: () => db.closeAsync(),
  };
}

/** Opens the app's copy, bound to the build's server and token; null when unavailable. */
export function openOfflineCopy(): Promise<CacheDb | null> {
  const config = readConfig();
  return openCopyInCaches(
    defaultDatabaseDirectory,
    openExpoCacheDb,
    copyFingerprint(config.apiUrl, config.apiToken),
  );
}

function executorOf(db: SQLiteDatabase): CacheExecutor {
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params: SqlParams = []) => {
      await db.runAsync(sql, [...params]);
    },
    all: <T>(sql: string, params: SqlParams = []) => db.getAllAsync<T>(sql, [...params]),
    first: <T>(sql: string, params: SqlParams = []) => db.getFirstAsync<T>(sql, [...params]),
  };
}
