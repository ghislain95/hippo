import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { anItem, lastPage, middlePage } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import {
  openTestCopy,
  setUp,
  syncLast,
  syncPages,
  tearDown,
  tempFolder,
} from '@/features/offline/__fixtures__/harness';
import { asVersion1 } from '@/features/offline/__fixtures__/olderCopy';
import { storedReviewDate } from '@/features/offline/apply';
import { getItem, listCategories, listItems, reviewCounts } from '@/features/offline/queries';
import { MIGRATIONS, SCHEMA_VERSION, schemaVersion } from '@/features/offline/schema';
import { readSyncState } from '@/features/offline/sync';

afterEach(tearDown);

async function itemIds(db: Parameters<typeof listItems>[0]) {
  return (await listItems(db)).map((entry) => entry.summary.id);
}

async function tablesOf(db: Parameters<typeof listItems>[0]) {
  const rows = await db.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
  );
  return rows.map((row) => row.name);
}

describe("The copy's schema is versioned and never blocks the app", () => {
  test('A new copy is created at the current version', async () => {
    const db = await openTestCopy(tempFolder());

    // One entry a version: its number is written in schema.ts only.
    expect(SCHEMA_VERSION).toBe(MIGRATIONS.length);
    expect(await schemaVersion(db)).toBe(SCHEMA_VERSION);
    // 2 is INCREMENTAL: a replaced copy frees its space (D3).
    expect(await db.first('PRAGMA auto_vacuum')).toEqual({ auto_vacuum: 2 });
    expect(await listItems(db)).toEqual([]);
    expect(await listCategories(db)).toEqual([]);
    expect(await readSyncState(db)).toEqual({
      syncToken: null,
      nextCursor: null,
      lastSuccessMs: null,
    });
    expect(await storedReviewDate(db)).toEqual({ known: false });
  });

  test('A copy of an unknown version is dropped and refilled', async () => {
    const folder = tempFolder();
    const first = await setUp(folder);
    const itemA = anItem({ title: 'Élément A' });
    await syncLast(first, { items: [itemA] }, 'T1');
    // A later build of the app wrote this copy.
    await first.db.write((tx) => tx.exec(`PRAGMA user_version = ${SCHEMA_VERSION + 1}`));
    await first.db.close();

    const h = await setUp(folder);
    const itemB = anItem({ title: 'Élément B' });
    await syncLast(h, { items: [itemB] }, 'T2');

    expect(h.server.requests).toHaveLength(1);
    expect(h.server.requests[0]?.syncToken).toBeNull();
    expect(await itemIds(h.db)).toEqual([itemB.id]);
    expect(await schemaVersion(h.db)).toBe(SCHEMA_VERSION);
  });

  test('the next copy left by a killed app without a cursor is dropped at opening', async () => {
    const folder = tempFolder();
    const first = await setUp(folder);
    first.server.answer(answers.page(middlePage({ items: [anItem()] }, 'C1')), answers.noAnswer());
    await first.engine.sync();
    expect(await tablesOf(first.db)).toContain('next_items');
    // The app was killed in a state that left the next copy without its cursor.
    await first.db.write((tx) => tx.run('UPDATE sync_state SET next_cursor = NULL'));
    await first.db.close();

    const db = await openTestCopy(folder);

    expect((await tablesOf(db)).filter((name) => name.startsWith('next_'))).toEqual([]);
  });

  test('a full sync interrupted, then the copy closed and reopened, resumes at its cursor', async () => {
    const folder = tempFolder();
    const first = await setUp(folder);
    const itemA = anItem({ created_at: '2026-11-01T10:00:00Z' });
    const itemB = anItem({ created_at: '2026-11-02T10:00:00Z' });
    first.server.answer(answers.page(middlePage({ items: [itemA] }, 'C1')), answers.noAnswer());
    await first.engine.sync();
    await first.db.close();

    const h = await setUp(folder);
    await syncPages(h, lastPage({ items: [itemB] }, 'T1'));

    expect(h.server.requests[0]).toMatchObject({ cursor: 'C1', syncToken: null });
    expect(await itemIds(h.db)).toEqual([itemB.id, itemA.id]);
    expect((await readSyncState(h.db)).syncToken).toBe('T1');
  });
});

describe('A copy of version 1 is migrated', () => {
  const at = (time: string) => `2026-12-07T${time}:00Z`;

  test('A copy of version 1 is migrated without a full sync', async () => {
    const folder = tempFolder();
    const first = await setUp(folder);
    await syncLast(
      first,
      { items: [anItem({ analyzed_at: at('02:00') }), anItem({ analyzed_at: null })] },
      'T1',
    );
    await asVersion1(first.db);
    await first.db.close();

    const h = await setUp(folder);
    await syncPages(h, lastPage({ lastReviewAt: at('01:00') }, 'T2'));

    expect(await schemaVersion(h.db)).toBe(SCHEMA_VERSION);
    expect(h.server.requests[0]?.syncToken).toBe('T1');
    expect(await reviewCounts(h.db)).toEqual({ items: 1, categories: 0, types: 0 });
  });

  test('A migrated copy does not know its review date before its next sync', async () => {
    const folder = tempFolder();
    const first = await setUp(folder);
    await syncLast(first, { items: [anItem({ analyzed_at: at('02:00') })] }, 'T1');
    await asVersion1(first.db);
    await first.db.close();

    const db = await openTestCopy(folder);

    expect(await reviewCounts(db)).toBeNull();
  });

  test('a copy whose migration fails is recreated empty and refilled by a full sync', async () => {
    const folder = tempFolder();
    const first = await setUp(folder);
    const itemA = anItem({ analyzed_at: at('02:00') });
    await syncLast(first, { items: [itemA] }, 'T1');
    // A version 1 copy that already has the column entry 2 adds: its ADD COLUMN fails.
    await first.db.write((tx) => tx.exec('PRAGMA user_version = 1'));
    await first.db.close();

    const h = await setUp(folder);
    expect(await schemaVersion(h.db)).toBe(SCHEMA_VERSION);
    expect(await itemIds(h.db)).toEqual([]);
    const itemB = anItem();
    await syncPages(h, lastPage({ items: [itemB] }, 'T2'));

    expect(h.server.requests[0]).toMatchObject({ syncToken: null, cursor: null });
    expect(await itemIds(h.db)).toEqual([itemB.id]);
  });

  test('A full sync interrupted under version 1 resumes after the migration', async () => {
    const folder = tempFolder();
    const first = await setUp(folder);
    const itemA = anItem();
    const itemB = anItem({ analyzed_at: at('02:00') });
    const itemC = anItem();
    await syncLast(first, { items: [itemA] }, 'T1');
    first.server.answer(
      answers.expired(),
      answers.page(middlePage({ items: [itemB] }, 'C1')),
      answers.noAnswer(),
    );
    await first.engine.sync();
    await asVersion1(first.db);
    await first.db.close();

    const h = await setUp(folder);
    await syncPages(h, lastPage({ items: [itemC], lastReviewAt: at('01:00') }, 'T2'));

    expect(h.server.requests[0]).toMatchObject({ cursor: 'C1', syncToken: null });
    expect((await itemIds(h.db)).sort()).toEqual([itemB.id, itemC.id].sort());
    expect(await reviewCounts(h.db)).toEqual({ items: 1, categories: 0, types: 0 });
  });
});

describe('The copy is bound to its server and token', () => {
  test('A copy filled for another token is emptied', async () => {
    const folder = tempFolder();
    const tokenA = 'token-a-0123456789abcdef0123456789';
    const tokenB = 'token-b-0123456789abcdef0123456789';
    const withA = await setUp(folder, tokenA);
    const itemA = anItem();
    await syncLast(withA, { items: [itemA] }, 'T1');
    expect(await itemIds(withA.db)).toEqual([itemA.id]);
    await withA.db.close();

    const h = await setUp(folder, tokenB);
    const itemB = anItem();
    await syncLast(h, { items: [itemB] }, 'T2');

    expect(h.server.requests[0]?.syncToken).toBeNull();
    expect(h.server.requests[0]?.cursor).toBeNull();
    expect(await itemIds(h.db)).toEqual([itemB.id]);
    expect(await getItem(h.db, itemA.id)).toBeNull();
    const encode = (text: string) => new TextEncoder().encode(text);
    for (const file of readdirSync(folder)) {
      const bytes = readFileSync(join(folder, file));
      for (const marker of [tokenA, tokenB]) {
        expect(indexOf(bytes, encode(marker))).toBe(-1);
      }
    }
  });

  test('A copy filled for another token forgets its review date', async () => {
    const folder = tempFolder();
    const tokenA = 'token-a-0123456789abcdef0123456789';
    const tokenB = 'token-b-0123456789abcdef0123456789';
    const withA = await setUp(folder, tokenA);
    await syncPages(withA, lastPage({ lastReviewAt: '2026-12-07T02:00:00Z' }, 'T1'));
    expect(await storedReviewDate(withA.db)).toEqual({
      known: true,
      ms: Date.parse('2026-12-07T02:00:00Z'),
    });
    await withA.db.close();

    const db = await openTestCopy(folder, tokenB);

    expect(await storedReviewDate(db)).toEqual({ known: false });
  });
});

function indexOf(haystack: Uint8Array, needle: Uint8Array): number {
  outer: for (let i = 0; i + needle.length <= haystack.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) {
        continue outer;
      }
    }
    return i;
  }
  return -1;
}
