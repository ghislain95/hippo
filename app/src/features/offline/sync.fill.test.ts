import {
  aCategory,
  aContentType,
  anItem,
  aTag,
  lastPage,
  middlePage,
  startingCategories,
  startingContentTypes,
} from '@/features/offline/__fixtures__/builders';
import { answers, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import {
  setUp,
  storedToken,
  syncLast,
  tearDown,
  type Harness,
} from '@/features/offline/__fixtures__/harness';
import type { CacheExecutor } from '@/features/offline/db/CacheDb';
import {
  getItem,
  listCategories,
  listContentTypes,
  listItems,
  listTags,
} from '@/features/offline/queries';
import { readSyncState } from '@/features/offline/sync';

afterEach(tearDown);

async function itemIds(db: CacheExecutor): Promise<string[]> {
  return (await listItems(db, { limit: 1000 })).map((entry) => entry.summary.id).sort();
}

async function categoryCount(db: CacheExecutor): Promise<number> {
  const tree = await listCategories(db);
  return tree.reduce((sum, root) => sum + 1 + root.subcategories.length, 0);
}

/** Replaces the copy's token by a 410 then runs a full sync answering `pages`. */
function expireThenAnswer(h: Harness, ...pages: Parameters<typeof answers.page>[0][]) {
  h.server.answer(answers.expired(), ...pages.map(answers.page));
}

describe('A first sync fills the copy and keeps the token of its last page', () => {
  test('A first sync follows every page and keeps the last token', async () => {
    const h = await setUp();
    const [first, second] = [anItem(), anItem()];
    h.server.answer(
      answers.page(middlePage({ categories: startingCategories() }, 'C1')),
      answers.page(middlePage({ contentTypes: startingContentTypes(), items: [first] }, 'C2')),
      answers.page(lastPage({ items: [second], tags: [aTag(1, 'kubernetes')] }, 'T3')),
    );

    await h.engine.sync();

    expect(h.server.requests.map((r) => [r.syncToken, r.cursor, r.limit])).toEqual([
      [null, null, '100'],
      [null, 'C1', '100'],
      [null, 'C2', '100'],
    ]);
    for (const request of h.server.requests) {
      expect(request.authorization).toBe(`Bearer ${TEST_TOKEN}`);
    }
    expect(await itemIds(h.db)).toEqual([first.id, second.id].sort());
    expect(await categoryCount(h.db)).toBe(24);
    expect(await listContentTypes(h.db)).toHaveLength(7);
    expect((await listTags(h.db)).map((tag) => tag.name)).toEqual(['kubernetes']);
    expect(await storedToken(h.db)).toBe('T3');
  });

  test('A private item is kept in the copy', async () => {
    const h = await setUp();
    const item = anItem({ is_private: true, user_note: 'Note de capture fictive' });

    await syncLast(h, { items: [item] }, 'T1');

    const stored = await getItem(h.db, item.id);
    expect(stored?.is_private).toBe(true);
    expect(stored?.user_note).toBe('Note de capture fictive');
    expect((await listItems(h.db)).map((entry) => entry.summary.is_private)).toEqual([true]);
  });
});

describe('A full sync replaces the copy only at its last page', () => {
  test('A full sync drops the rows it does not answer', async () => {
    const h = await setUp();
    const [a, b, c] = [anItem(), anItem(), anItem()];
    await syncLast(h, { items: [a, b] }, 'T1');

    expireThenAnswer(h, lastPage({ items: [a, c] }, 'T2'));
    await h.engine.sync();

    expect(h.server.requests.at(-1)?.syncToken).toBeNull();
    expect(await itemIds(h.db)).toEqual([a.id, c.id].sort());
  });

  test('A full sync cut between two pages keeps the current copy', async () => {
    const h = await setUp();
    const [a, c] = [anItem(), anItem()];
    await syncLast(h, { items: [a] }, 'T1');
    h.server.answer(
      answers.expired(),
      answers.page(middlePage({ items: [c] }, 'C1')),
      answers.noAnswer(),
    );

    await h.engine.sync();

    expect(h.server.requests.slice(1).map((r) => [r.syncToken, r.cursor])).toEqual([
      ['T1', null],
      [null, null],
      [null, 'C1'],
    ]);
    expect(await itemIds(h.db)).toEqual([a.id]);
    expect(await storedToken(h.db)).toBeNull();
  });

  test('The copy stays readable during a full sync', async () => {
    const h = await setUp();
    const [a, c, d] = [anItem(), anItem(), anItem()];
    await syncLast(h, { items: [a] }, 'T1');
    const held = h.server.hold();
    h.server.answer(answers.expired(), answers.page(middlePage({ items: [c] }, 'C1')), held.answer);

    const running = h.engine.sync();
    await h.server.receivedRequests(4);

    expect(await itemIds(h.db)).toEqual([a.id]);
    held.release(answers.page(lastPage({ items: [d] }, 'T2')));
    await running;
    expect(await itemIds(h.db)).toEqual([c.id, d.id].sort());
  });
  test('a full sync page that cannot be written drops the next copy and keeps the current one', async () => {
    const h = await setUp();
    const [a, c] = [anItem(), anItem()];
    await syncLast(h, { items: [a] }, 'T1');
    const unwritable = anItem({ created_at: 'not a date' });
    h.server.answer(
      answers.expired(),
      answers.page(middlePage({ items: [c] }, 'C1')),
      answers.page(lastPage({ items: [unwritable] }, 'T2')),
    );

    await h.engine.sync();

    expect(h.engine.getState().kind).toBe('failed');
    expect(await itemIds(h.db)).toEqual([a.id]);
    expect((await readSyncState(h.db)).nextCursor).toBeNull();
    const next = await h.db.all("SELECT name FROM sqlite_master WHERE name LIKE 'next_%'");
    expect(next).toEqual([]);
  });
});

describe('An incremental sync applies changed rows and tombstones', () => {
  test('Changed and new rows are applied', async () => {
    const h = await setUp();
    const a = anItem({ title: 'Tarte' });
    const b = anItem();
    await syncLast(h, { items: [a] }, 'T1');

    await syncLast(h, { items: [{ ...a, title: 'Tarte tatin' }, b] }, 'T2');

    expect(h.server.requests[1]?.syncToken).toBe('T1');
    expect((await getItem(h.db, a.id))?.title).toBe('Tarte tatin');
    expect(await itemIds(h.db)).toEqual([a.id, b.id].sort());
  });

  test('Tombstones remove their rows', async () => {
    const h = await setUp();
    const item = anItem({ content_type: 'wine', category_id: 7, tag_ids: [3] });
    await syncLast(
      h,
      {
        items: [item],
        categories: [aCategory(7, 'Cave')],
        tags: [aTag(3, 'bordeaux')],
        contentTypes: [aContentType('wine', 'Vin')],
      },
      'T1',
    );

    await syncLast(
      h,
      {
        deletedItems: [item.id],
        deletedCategories: [7],
        deletedTags: [3],
        deletedContentTypes: ['wine'],
      },
      'T2',
    );

    expect(await itemIds(h.db)).toEqual([]);
    expect(await listCategories(h.db)).toEqual([]);
    expect(await listTags(h.db)).toEqual([]);
    expect(await listContentTypes(h.db)).toEqual([]);
  });

  test('A tombstone of an unknown row changes nothing', async () => {
    const h = await setUp();
    const a = anItem();
    await syncLast(h, { items: [a] }, 'T1');

    await syncLast(h, { deletedItems: [anItem().id] }, 'T2');

    expect(h.engine.getState().kind).toBe('upToDate');
    expect(await itemIds(h.db)).toEqual([a.id]);
  });

  test('An incremental sync cut between two pages keeps the old token', async () => {
    const h = await setUp();
    const [b, c] = [anItem(), anItem()];
    await syncLast(h, {}, 'T1');
    h.server.answer(answers.page(middlePage({ items: [b] }, 'C1')), answers.noAnswer());
    await h.engine.sync();

    await syncLast(h, { items: [b, c] }, 'T2');

    expect(h.server.requests.at(-1)?.syncToken).toBe('T1');
    expect(h.server.requests.at(-1)?.cursor).toBeNull();
    const ids = (await listItems(h.db)).map((entry) => entry.summary.id);
    expect(ids.sort()).toEqual([b.id, c.id].sort());
    expect(await storedToken(h.db)).toBe('T2');
  });

  test('Nothing changed keeps the copy and stores the new token', async () => {
    const h = await setUp();
    const a = anItem();
    await syncLast(h, { items: [a], tags: [aTag(1, 'helm')] }, 'T1');
    const before = await listItems(h.db);

    await syncLast(h, {}, 'T2');

    expect(await listItems(h.db)).toEqual(before);
    expect(await listTags(h.db)).toEqual([{ id: 1, name: 'helm', item_count: 0 }]);
    expect(await storedToken(h.db)).toBe('T2');
  });
});

describe('A row that references a row not received yet is tolerated', () => {
  test('An item in a category not received yet is listed', async () => {
    const h = await setUp();
    const item = anItem({ category_id: 99 });

    await syncLast(h, { items: [item], categories: [aCategory(1, 'Dev')] }, 'T1');

    expect(h.engine.getState().kind).toBe('upToDate');
    const [entry] = await listItems(h.db);
    expect(entry?.summary.id).toBe(item.id);
    expect(entry?.category).toBeNull();
  });
});

describe('A full sync cut before its end resumes where it stopped', () => {
  test('An interrupted full sync continues from its last page', async () => {
    const h = await setUp();
    const [a, b] = [anItem(), anItem()];
    h.server.answer(answers.page(middlePage({ items: [a] }, 'C1')), answers.noAnswer());
    await h.engine.sync();

    await syncLast(h, { items: [b] }, 'T1');

    expect(h.server.requests[2]).toMatchObject({ cursor: 'C1', syncToken: null });
    expect(await itemIds(h.db)).toEqual([a.id, b.id].sort());
  });

  test('A refused resume cursor starts the full sync over', async () => {
    const h = await setUp();
    const [a, b] = [anItem(), anItem()];
    h.server.answer(answers.page(middlePage({ items: [a] }, 'C1')), answers.noAnswer());
    await h.engine.sync();

    h.server.answer(answers.expired(), answers.page(lastPage({ items: [b] }, 'T1')));
    await h.engine.sync();

    expect(h.server.requests[2]).toMatchObject({ cursor: 'C1', syncToken: null });
    expect(h.server.requests[3]).toMatchObject({ cursor: null, syncToken: null });
    expect(await itemIds(h.db)).toEqual([b.id]);
  });

  test('a resume cursor the server cannot read also starts the full sync over', async () => {
    const h = await setUp();
    const [a, b] = [anItem(), anItem()];
    h.server.answer(answers.page(middlePage({ items: [a] }, 'C1')), answers.noAnswer());
    await h.engine.sync();

    h.server.answer(answers.status(400), answers.page(lastPage({ items: [b] }, 'T1')));
    await h.engine.sync();

    expect(h.server.requests[2]).toMatchObject({ cursor: 'C1', syncToken: null });
    expect(h.server.requests[3]).toMatchObject({ cursor: null, syncToken: null });
    expect(await itemIds(h.db)).toEqual([b.id]);
    expect(h.engine.getState().kind).toBe('upToDate');
  });
});
