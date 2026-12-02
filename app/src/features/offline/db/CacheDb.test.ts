import { join } from 'node:path';

import { tearDown, tempFolder } from '@/features/offline/__fixtures__/harness';
import { openNodeCacheDb } from '@/features/offline/testing/nodeCacheDb';

afterEach(tearDown);

function openScratch() {
  return openNodeCacheDb(join(tempFolder(), 'scratch.db'));
}

describe('The node:sqlite adapter of CacheDb', () => {
  test('its SQLite has FTS5 with unicode61 remove_diacritics 2 and bm25', async () => {
    const db = openScratch();
    await db.write(async (tx) => {
      await tx.exec(
        "CREATE VIRTUAL TABLE f USING fts5(title, body, tokenize = 'unicode61 remove_diacritics 2')",
      );
      await tx.run('INSERT INTO f (rowid, title, body) VALUES (?, ?, ?)', [1, 'Crème brûlée', '']);
      await tx.run('INSERT INTO f (rowid, title, body) VALUES (?, ?, ?)', [2, 'Tarte', 'crème']);
    });

    const rows = await db.all<{ rowid: number; rank: number }>(
      'SELECT rowid, bm25(f, 10.0, 1.0) AS rank FROM f WHERE f MATCH ? ORDER BY rank',
      ['"CREME"*'],
    );

    expect(rows.map((row) => row.rowid)).toEqual([1, 2]);
    await db.close();
  });

  test('writes run one at a time, each in its own transaction', async () => {
    const db = openScratch();
    await db.write((tx) => tx.exec('CREATE TABLE t (n INTEGER NOT NULL) STRICT'));
    const order: string[] = [];

    const first = db.write(async (tx) => {
      order.push('first starts');
      await tx.run('INSERT INTO t (n) VALUES (1)');
      await new Promise((resolve) => setTimeout(resolve, 5));
      order.push('first ends');
    });
    const second = db.write(async (tx) => {
      order.push('second starts');
      await tx.run('INSERT INTO t (n) VALUES (2)');
    });
    await Promise.all([first, second]);

    expect(order).toEqual(['first starts', 'first ends', 'second starts']);
    expect(await db.all('SELECT n FROM t ORDER BY n')).toEqual([{ n: 1 }, { n: 2 }]);
    await db.close();
  });

  test('a failed write is rolled back and the next one runs', async () => {
    const db = openScratch();
    await db.write((tx) => tx.exec('CREATE TABLE t (n INTEGER NOT NULL) STRICT'));

    const failed = db.write(async (tx) => {
      await tx.run('INSERT INTO t (n) VALUES (1)');
      throw new Error('stop');
    });
    await expect(failed).rejects.toThrow('stop');
    await db.write((tx) => tx.run('INSERT INTO t (n) VALUES (2)'));

    expect(await db.all('SELECT n FROM t')).toEqual([{ n: 2 }]);
    await db.close();
  });

  test('a read during a write sees the last committed state', async () => {
    const db = openScratch();
    await db.write(async (tx) => {
      await tx.exec('CREATE TABLE t (n INTEGER NOT NULL) STRICT');
      await tx.run('INSERT INTO t (n) VALUES (1)');
    });
    let readMeanwhile: unknown[] = [];

    await db.write(async (tx) => {
      await tx.run('INSERT INTO t (n) VALUES (2)');
      readMeanwhile = await db.all('SELECT n FROM t');
    });

    expect(readMeanwhile).toEqual([{ n: 1 }]);
    expect(await db.all('SELECT n FROM t ORDER BY n')).toEqual([{ n: 1 }, { n: 2 }]);
    await db.close();
  });
});
