/** A value bound to a statement of the offline copy. Booleans are written as 0 or 1. */
export type SqlValue = string | number | null;

export type SqlParams = readonly SqlValue[];

/** The statements the offline copy runs, inside or outside a write (design D1). */
export interface CacheExecutor {
  /** Runs one or more statements without parameters (DDL, PRAGMA). */
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlParams): Promise<void>;
  all<T>(sql: string, params?: SqlParams): Promise<T[]>;
  first<T>(sql: string, params?: SqlParams): Promise<T | null>;
}

/**
 * The database of the offline copy. Reads run on the shared connection and see the last
 * committed state; every write goes through `write`, which runs its task as the only writer, in
 * one transaction, committed when the task resolves and rolled back when it rejects (design D7).
 */
export interface CacheDb extends CacheExecutor {
  write<T>(task: (tx: CacheExecutor) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/**
 * Chains tasks on one promise, so that two writes never overlap: a task starts when the one
 * before it has settled, whatever its outcome. Shared by both adapters (design D7).
 */
export function createWriteChain(): <T>(task: () => Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(task: () => Promise<T>): Promise<T> => {
    const result = tail.then(task, task);
    tail = result.catch(() => undefined);
    return result;
  };
}
