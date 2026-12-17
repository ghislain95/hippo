import type { CacheDb } from '@/features/offline/db/CacheDb';
import type { ShoppingChange } from '@/features/offline/shopping';

export type QueuedChange = { seq: number; change: ShoppingChange };

/**
 * The changes of the shopping list the server has not applied yet (shopping-list design D3): a table
 * of the queue's file, one row a change, in the order they were made.
 */
export class ShoppingQueue {
  private readonly db: CacheDb;

  constructor(db: CacheDb) {
    this.db = db;
  }

  /** Keeps the changes of one gesture, all or none. */
  add(changes: readonly ShoppingChange[], writtenMs: number): Promise<void> {
    return this.db.write(async (tx) => {
      for (const change of changes) {
        await tx.run('INSERT INTO shopping_changes (id, body, written_ms) VALUES (?, ?, ?)', [
          change.id,
          JSON.stringify(change),
          writtenMs,
        ]);
      }
    });
  }

  async pending(): Promise<QueuedChange[]> {
    const rows = await this.db.all<{ seq: number; body: string }>(
      'SELECT seq, body FROM shopping_changes ORDER BY seq',
    );
    return rows.map(({ seq, body }) => ({ seq, change: JSON.parse(body) as ShoppingChange }));
  }

  drop(changes: readonly QueuedChange[]): Promise<void> {
    return this.db.write((tx) =>
      tx.run('DELETE FROM shopping_changes WHERE seq IN (SELECT value FROM json_each(?))', [
        JSON.stringify(changes.map(({ seq }) => seq)),
      ]),
    );
  }
}
