// The other categories of the items in the copy (RG-50, secondary-categories design D6): on the real
// engine and node:sqlite, the items brought by fake pages of the sync.
import {
  aCategory,
  anItem,
  lastPage,
  middlePage,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import {
  closeApp,
  openTestCopy,
  setUp,
  syncLast,
  syncPages,
  tearDown,
  tempFolder,
} from '@/features/offline/__fixtures__/harness';
import { asVersion10 } from '@/features/offline/__fixtures__/olderCopy';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { getEntry, listCategories, listItems } from '@/features/offline/queries';
import { SCHEMA_VERSION, schemaVersion } from '@/features/offline/schema';
import { createItemWrites } from '@/features/offline/itemWrites';

afterEach(tearDown);

const IA = aCategory(2, 'IA');
const INFRA = aCategory(4, 'Infra');

/** `item` as a server older than the other categories answered it: without the member. */
function olderServer(item: Item): Item {
  const { secondary_category_ids: _, ...older } = item;
  return older as Item;
}

const listedIn = async (db: CacheDb, categoryId: number) =>
  (await listItems(db, { categoryId })).map(({ summary }) => summary.title);
const countsOf = async (db: CacheDb) =>
  Object.fromEntries((await listCategories(db)).map((c) => [c.name, c.item_count]));
const othersOf = async (db: CacheDb, id: string) =>
  (await getEntry(db, id))?.otherCategories.map(({ name }) => name);

describe('A copy made before the other categories gets them without a full sync', () => {
  test('A copy of version 10 is migrated with the other categories it received', async () => {
    const folder = tempFolder();
    const first = await setUp(folder);
    const both = anItem({ title: 'Deux', category_id: 2, secondary_category_ids: [4] });
    const older = olderServer(anItem({ title: 'Une', category_id: 2 }));
    await syncLast(first, { items: [both, older], categories: [IA, INFRA] }, 'T1');
    await asVersion10(first.db);
    expect(await schemaVersion(first.db)).toBe(10);
    await closeApp(first);

    const h = await setUp(folder);
    await syncLast(h, {}, 'T1');

    expect(await schemaVersion(h.db)).toBe(SCHEMA_VERSION);
    expect(h.server.requests.map(({ syncToken }) => syncToken)).toEqual(['T1']);
    expect(await listedIn(h.db, 4)).toEqual(['Deux']);
    expect(await countsOf(h.db)).toEqual({ IA: 2, Infra: 1 });
    expect(await othersOf(h.db, both.id)).toEqual(['Infra']);
    expect(await othersOf(h.db, older.id)).toEqual([]);
  });

  test('A full sync interrupted under version 10 keeps the other categories', async () => {
    const folder = tempFolder();
    const first = await setUp(folder);
    const both = anItem({ title: 'Deux', category_id: 2, secondary_category_ids: [4] });
    first.server.answer(answers.page(middlePage({ items: [both] }, 'P1')), answers.noAnswer());
    await first.engine.sync();
    await asVersion10(first.db);
    await closeApp(first);

    const h = await setUp(folder);
    await syncPages(h, lastPage({ categories: [IA, INFRA] }, 'T1'));

    expect(h.server.requests.map(({ cursor }) => cursor)).toEqual(['P1']);
    expect(await listedIn(h.db, 4)).toEqual(['Deux']);
    expect(await othersOf(h.db, both.id)).toEqual(['Infra']);
  });

  test('an item pending in À trier has none once migrated', async () => {
    const folder = tempFolder();
    const first = await setUp(folder);
    const item = anItem({ category_id: 2, secondary_category_ids: [4] });
    await syncLast(first, { items: [item], categories: [IA, INFRA] }, 'T1');
    first.writes.networkOff = true;
    await createItemWrites(first.engine).setFiling(item.id, { main: null, others: [] });
    await first.engine.idle();
    await asVersion10(first.db);
    await closeApp(first);

    const h = await setUp(folder);

    expect(await countsOf(h.db)).toEqual({ IA: 0, Infra: 0 });
    expect(await othersOf(h.db, item.id)).toEqual([]);
  });
});

test('a copy filled for another token keeps none of them', async () => {
  const folder = tempFolder();
  const first = await setUp(folder);
  const item = anItem({ category_id: 2, secondary_category_ids: [4] });
  await syncLast(first, { items: [item], categories: [IA, INFRA] }, 'T1');
  await closeApp(first);

  const other = await openTestCopy(folder, 'token-b-0123456789abcdef0123456789');

  expect(await other.all('SELECT * FROM item_categories')).toEqual([]);
});

test('the list of a category reads its items by index, also once a full sync replaced the copy', async () => {
  const h = await setUp();
  // The schema itself: a connection plans on the one it last read, and may answer the former.
  const indexes = () =>
    h.db.all(
      "SELECT name, tbl_name FROM sqlite_master WHERE type = 'index' AND name = 'item_categories_category'",
    );
  const index = { name: 'item_categories_category', tbl_name: 'item_categories' };
  expect(await indexes()).toEqual([index]);

  await syncLast(h, { items: [anItem()] }, 'T1');

  expect(await indexes()).toEqual([index]);
  const [plan] = await h.db.all<{ detail: string }>(
    'EXPLAIN QUERY PLAN SELECT item_id FROM item_categories WHERE category_id = 1',
  );
  expect(plan?.detail).toContain('item_categories_category');
});
