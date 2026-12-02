// A real copy (node:sqlite) with faults injected at the CacheDb seam: never a mock of SQLite,
// only a way to make a statement or a write fail as a full disk or an SQLite without FTS5
// would.
import type { CacheDb, CacheExecutor } from '@/features/offline/db/CacheDb';

export type Faults = {
  /** A statement run through `exec` for which this answers true rejects. */
  failExec?: (sql: string) => boolean;
  /** Called at the start of each write; a throw rejects that write. */
  beforeWrite?: () => void;
  /** Whether `close` was called. */
  closed: boolean;
};

export function faultyDb(inner: CacheDb): { db: CacheDb; faults: Faults } {
  const faults: Faults = { closed: false };
  const wrap = (executor: CacheExecutor): CacheExecutor => ({
    exec: async (sql) => {
      if (faults.failExec?.(sql)) {
        throw new Error('Injected failure');
      }
      await executor.exec(sql);
    },
    run: (sql, params) => executor.run(sql, params),
    all: (sql, params) => executor.all(sql, params),
    first: (sql, params) => executor.first(sql, params),
  });
  const db: CacheDb = {
    ...wrap(inner),
    write: async (task) => {
      faults.beforeWrite?.();
      return inner.write((tx) => task(wrap(tx)));
    },
    close: async () => {
      faults.closed = true;
      await inner.close();
    },
  };
  return { db, faults };
}
