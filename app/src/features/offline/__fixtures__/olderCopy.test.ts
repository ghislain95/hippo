import { join } from 'node:path';

import { anItem, middlePage } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { setUp, syncLast, tearDown, tempFolder } from '@/features/offline/__fixtures__/harness';
import type { CacheExecutor } from '@/features/offline/db/CacheDb';
import { MIGRATIONS, schemaVersion } from '@/features/offline/schema';
import { openNodeCacheDb } from '@/features/offline/testing/nodeCacheDb';

import {
  asVersion1,
  asVersion2,
  asVersion3,
  asVersion4,
  asVersion5,
  asVersion6,
  asVersion7,
  asVersion8,
  asVersion9,
  asVersion10,
  asVersion11,
  asVersion12,
  asVersion13,
  asVersion14,
} from './olderCopy';

afterEach(tearDown);

type Column = { name: string; type: string; notnull: number; dflt_value: unknown; pk: number };

async function columnsOf(db: CacheExecutor, table: string): Promise<Column[]> {
  const rows = await db.all<Column>(`PRAGMA table_info(${table})`);
  return rows.map(({ name, type, notnull, dflt_value, pk }) => ({
    name,
    type,
    notnull,
    dflt_value,
    pk,
  }));
}

describe('asVersion1', () => {
  test('leaves the shape entry 1 creates, the next copy of an interrupted full sync included', async () => {
    const h = await setUp();
    await syncLast(h, { items: [anItem()] }, 'T1');
    h.server.answer(
      answers.expired(),
      answers.page(middlePage({ items: [anItem()] }, 'C1')),
      answers.noAnswer(),
    );
    await h.engine.sync();

    await asVersion1(h.db);

    const first = openNodeCacheDb(join(tempFolder(), 'entry-1.db'));
    try {
      await first.write(async (tx) => MIGRATIONS[0]?.(tx));
      expect(await schemaVersion(h.db)).toBe(1);
      for (const table of ['items', 'sync_state']) {
        expect(await columnsOf(h.db, table)).toEqual(await columnsOf(first, table));
      }
      // The next copy of version 1 had the shape of the live one.
      expect(await columnsOf(h.db, 'next_items')).toEqual(await columnsOf(first, 'items'));
    } finally {
      await first.close();
    }
  });
});

describe.each([
  [2, asVersion2],
  [3, asVersion3],
  [4, asVersion4],
  [5, asVersion5],
  [6, asVersion6],
  [7, asVersion7],
  [8, asVersion8],
  [9, asVersion9],
  [10, asVersion10],
  [11, asVersion11],
  [12, asVersion12],
  [13, asVersion13],
  [14, asVersion14],
])('asVersion%d', (version, asVersion) => {
  test('leaves the tables and the columns the entries up to it create', async () => {
    const h = await setUp();
    await syncLast(h, { items: [anItem()] }, 'T1');

    await asVersion(h.db);

    const older = openNodeCacheDb(join(tempFolder(), 'older.db'));
    try {
      await older.write(async (tx) => {
        for (const migration of MIGRATIONS.slice(0, version)) {
          await migration(tx);
        }
      });
      const tables = (db: CacheExecutor) =>
        db.all("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");
      expect(await schemaVersion(h.db)).toBe(version);
      expect(await tables(h.db)).toEqual(await tables(older));
      for (const table of ['items', 'sync_state', ...(version >= 3 ? ['editions'] : [])]) {
        expect(await columnsOf(h.db, table)).toEqual(await columnsOf(older, table));
      }
    } finally {
      await older.close();
    }
  });
});
