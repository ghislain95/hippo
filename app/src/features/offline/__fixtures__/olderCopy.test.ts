import { join } from 'node:path';

import { anItem, middlePage } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { setUp, syncLast, tearDown, tempFolder } from '@/features/offline/__fixtures__/harness';
import type { CacheExecutor } from '@/features/offline/db/CacheDb';
import { MIGRATIONS, schemaVersion } from '@/features/offline/schema';
import { openNodeCacheDb } from '@/features/offline/testing/nodeCacheDb';

import { asVersion1 } from './olderCopy';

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
