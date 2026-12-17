import { DatabaseSync } from 'node:sqlite';

import {
  createWriteChain,
  type CacheDb,
  type CacheExecutor,
  type SqlParams,
} from '@/features/offline/db/CacheDb';

/**
 * The offline copy's database on Node's built-in SQLite, for jest only (design D1, D7): a real
 * SQLite on a file, never a mock. Writes go through one connection, chained and each in one
 * transaction, as `expoCacheDb` does; reads go through a second connection on the same file, so
 * that a test can read between two pages of a sync.
 */
export function openNodeCacheDb(file: string): CacheDb {
  const writer = new DatabaseSync(file);
  writer.exec('PRAGMA journal_mode = WAL');
  const reader = new DatabaseSync(file);
  const chain = createWriteChain();
  const read = executorOf(reader);
  const tx = executorOf(writer);

  return {
    ...read,
    write: <T>(task: (executor: CacheExecutor) => Promise<T>) =>
      chain(async () => {
        // Each write of `expo-sqlite` has its own connection, without the settings of the one before.
        writer.exec('PRAGMA secure_delete = OFF');
        writer.exec('BEGIN');
        try {
          const result = await task(tx);
          writer.exec('COMMIT');
          return result;
        } catch (error) {
          writer.exec('ROLLBACK');
          throw error;
        }
      }),
    close: async () => {
      reader.close();
      writer.close();
    },
  };
}

function executorOf(db: DatabaseSync): CacheExecutor {
  return {
    exec: async (sql) => {
      db.exec(sql);
    },
    run: async (sql, params = []) => {
      db.prepare(sql).run(...values(params));
    },
    all: async <T>(sql: string, params: SqlParams = []) =>
      db
        .prepare(sql)
        .all(...values(params))
        .map((row) => ({ ...row }) as T),
    first: async <T>(sql: string, params: SqlParams = []) => {
      const row = db.prepare(sql).get(...values(params));
      return row === undefined ? null : ({ ...row } as T);
    },
  };
}

function values(params: SqlParams) {
  return [...params];
}
