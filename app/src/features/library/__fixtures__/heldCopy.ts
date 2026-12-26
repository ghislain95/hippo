import type { CacheDb } from '@/features/offline/db/CacheDb';

/**
 * A real copy whose reads of rows can be held until they are released, and which keeps the SQL of
 * every read, to see what a screen shows and asks meanwhile. `first`: the reads of one row are held
 * too, such as that of an edition. Imported by tests only.
 */
export function heldCopy({ first = false }: { first?: boolean } = {}) {
  let held: Promise<void> | null = null;
  let release = () => {};
  const reads: string[] = [];
  return {
    /** The statements read since the last `forget`. */
    reads: () => [...reads],
    forget: () => {
      reads.length = 0;
    },
    openDb: async (db: CacheDb): Promise<CacheDb> => ({
      ...db,
      all: async <T>(sql: string, params?: Parameters<CacheDb['all']>[1]) => {
        reads.push(sql);
        await held;
        return db.all<T>(sql, params);
      },
      first: async <T>(sql: string, params?: Parameters<CacheDb['first']>[1]) => {
        reads.push(sql);
        await (first ? held : null);
        return db.first<T>(sql, params);
      },
    }),
    hold: () => {
      held = new Promise((resolve) => {
        release = resolve;
      });
    },
    release: () => {
      held = null;
      release();
    },
  };
}
