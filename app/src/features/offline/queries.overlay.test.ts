// The copy with the pending writes of the queue (offline-cache, item-fiche design D5): the state
// is set by fake sync pages and by the app's own write methods, never by SQL; without network,
// every write request fails before reaching the server.
import {
  aCategory,
  aContentType,
  anItem,
  aTag,
  genericFiche,
  lastPage,
  type PageContent,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import {
  closeApp,
  setUp,
  syncLast,
  tearDown,
  writtenByAnOlderApp,
  type Harness,
} from '@/features/offline/__fixtures__/harness';
import { asVersion10 } from '@/features/offline/__fixtures__/olderCopy';
import { createItemWrites, type ItemWrites } from '@/features/offline/itemWrites';
import {
  countItems,
  getFicheEntry,
  getItem,
  itemToResume,
  listCategories,
  listItems,
  listTags,
  reviewCounts,
  type ItemFilters,
} from '@/features/offline/queries';

type Offline = Harness & { itemWrites: ItemWrites };

afterEach(async () => {
  await tearDown();
});

const DEV = aCategory(1, 'Dev');
const CUISINE = aCategory(5, 'Cuisine');
const IA = aCategory(2, 'IA');
const INFRA = aCategory(4, 'Infra');

/** A copy synced once with `content`, token T1, its writes without network. */
async function offlineCopyWith(content: PageContent): Promise<Offline> {
  const h = await setUp();
  await syncLast(h, content, 'T1');
  h.writes.networkOff = true;
  return { ...h, itemWrites: createItemWrites(h.engine) };
}

/** Lets the replays the writes asked end before the test reads or closes the files. */
async function rest(h: Harness): Promise<void> {
  await h.engine.idle();
}

async function ids(h: Harness, filters: ItemFilters = {}): Promise<string[]> {
  return (await listItems(h.db, filters)).map((entry) => entry.summary.id);
}

/** The number of items of each root, by name. */
async function countsOf(h: Harness): Promise<Record<string, number>> {
  return Object.fromEntries((await listCategories(h.db)).map((c) => [c.name, c.item_count]));
}

async function ficheOf(h: Harness, id: string) {
  return getFicheEntry(h.db, await h.queue.pendingFor(id), id);
}

describe('An item is read complete from the copy', () => {
  test('A pending write leaves the item as the server answered it', async () => {
    const item = anItem({ category_id: 1, fiche: genericFiche('Résumé.') });
    const h = await offlineCopyWith({ items: [item], categories: [DEV, CUISINE] });

    await h.itemWrites.setPinned(item.id, true);
    await h.itemWrites.setAnnotations(item.id, 'À relire.');
    await h.itemWrites.setFiling(item.id, { main: 5, others: [] });
    await rest(h);

    expect(await getItem(h.db, item.id)).toEqual(item);
  });
});

describe('The copy lists, filters, counts and searches an item with its pending writes', () => {
  test('A pending write is listed, filtered, counted and searched', async () => {
    const item = anItem({ category_id: 1 });
    const h = await offlineCopyWith({ items: [item], categories: [DEV, CUISINE] });

    await h.itemWrites.setPinned(item.id, true);
    await h.itemWrites.setAnnotations(item.id, 'zanzibar');
    await h.itemWrites.setFiling(item.id, { main: 5, others: [] });
    await rest(h);

    expect(await ids(h, { pinned: true })).toEqual([item.id]);
    expect(await ids(h, { categoryId: 5 })).toEqual([item.id]);
    expect(await ids(h, { categoryId: 1 })).toEqual([]);
    expect(await countItems(h.db, { categoryId: 5 })).toBe(1);
    const tree = await listCategories(h.db);
    expect(tree.find((category) => category.id === 5)?.item_count).toBe(1);
    expect(tree.find((category) => category.id === 1)?.item_count).toBe(0);
    expect(await ids(h, { q: 'zanzibar' })).toEqual([item.id]);
  });

  test('A pending note is searched, and the note it replaces is not', async () => {
    const item = anItem({ user_note: 'tombouctou' });
    const h = await offlineCopyWith({ items: [item] });

    await h.itemWrites.setUserNote(item.id, { text: 'zanzibar', from: 'tombouctou' });
    await rest(h);

    expect(await ids(h, { q: 'zanzibar' })).toEqual([item.id]);
    expect(await ids(h, { q: 'tombouctou' })).toEqual([]);
    expect(await getItem(h.db, item.id)).toEqual(item);
  });

  test('A pending item with its names is read as it will be', async () => {
    const item = anItem({ content_type: 'tech_article', tag_ids: [2] });
    const h = await offlineCopyWith({
      items: [item],
      contentTypes: [
        aContentType('tech_article', 'Article technique'),
        aContentType('tutorial', 'Tuto'),
      ],
      tags: [aTag(1, 'go'), aTag(2, 'java')],
    });

    await h.itemWrites.setContentType(item.id, 'tutorial');
    await h.itemWrites.setTags(item.id, ['java', 'go']);
    await rest(h);

    const entry = await ficheOf(h, item.id);
    expect(entry?.contentTypeName).toBe('Tuto');
    expect(entry?.tags.map((tag) => tag.name)).toEqual(['go', 'java']);
    expect(entry?.item).toMatchObject({ content_type: 'tutorial', tag_ids: [2, 1] });
    expect(await ids(h, { type: 'tutorial' })).toEqual([item.id]);
    expect(await ids(h, { tagIds: [1] })).toEqual([item.id]);
  });

  test('the names of an item are those of its writes before the copy shows them', async () => {
    const item = anItem({
      content_type: 'tech_article',
      category_id: 1,
      secondary_category_ids: [2],
      tag_ids: [2],
    });
    const h = await offlineCopyWith({
      items: [item],
      categories: [DEV, IA, INFRA],
      contentTypes: [
        aContentType('tech_article', 'Article technique'),
        aContentType('tutorial', 'Tuto'),
      ],
      tags: [aTag(1, 'go'), aTag(2, 'java')],
    });

    // The queue alone: the copy waits for its turn to be written.
    await h.queue.setFiling(item.id, { main: 4, others: [1] }, h.clock.ms);
    await h.queue.setContentType(item.id, 'tutorial', h.clock.ms);
    await h.queue.setTags(item.id, ['nouveau', 'go'], h.clock.ms);

    const entry = await ficheOf(h, item.id);
    expect(entry?.category?.name).toBe('Infra');
    expect(entry?.otherCategories.map(({ name }) => name)).toEqual(['Dev']);
    expect(entry?.contentTypeName).toBe('Tuto');
    expect(entry?.tags).toEqual([
      { id: 1, name: 'go' },
      { id: null, name: 'nouveau' },
    ]);
  });

  test('Pending categories are filtered and counted', async () => {
    const item = anItem({ category_id: 2, secondary_category_ids: [4] });
    const h = await offlineCopyWith({ items: [item], categories: [DEV, IA, INFRA] });

    await h.itemWrites.setFiling(item.id, { main: 1, others: [2] });
    await rest(h);

    const held = await Promise.all([1, 2, 4].map((categoryId) => ids(h, { categoryId })));
    expect(held).toEqual([[item.id], [item.id], []]);
    expect(await countsOf(h)).toEqual({ Dev: 1, IA: 1, Infra: 0 });
  });

  test('A pending write of an older app changes the main category only', async () => {
    const item = anItem({ category_id: 2, secondary_category_ids: [4, 1] });
    const h = await offlineCopyWith({ items: [item], categories: [DEV, IA, INFRA] });
    await writtenByAnOlderApp(h, item.id, { category_id: 4 });
    // As that app left the copy, its write shown in it.
    await syncLast(h, { items: [item] }, 'T2');
    await asVersion10(h.db);
    await closeApp(h);

    const opened = await setUp(h.folder);

    const entry = await ficheOf(opened, item.id);
    expect(entry?.category?.name).toBe('Infra');
    expect(entry?.otherCategories).toEqual([{ id: 1, name: 'Dev' }]);
    expect(entry?.item).toMatchObject({ category_id: 4, secondary_category_ids: [1] });
    expect(await countsOf(opened)).toEqual({ Dev: 1, IA: 0, Infra: 1 });
  });
});

describe('A sync keeps the pending writes shown', () => {
  test('An incremental page keeps a pending write shown', async () => {
    const item = anItem({ title: 'Ancien titre' });
    const h = await offlineCopyWith({ items: [item] });
    await h.itemWrites.setPinned(item.id, true);
    await rest(h);

    await syncLast(h, { items: [{ ...item, title: 'Nouveau titre' }] }, 'T2');
    await rest(h);

    expect(h.server.requests.at(-1)?.syncToken).toBe('T1');
    const pinned = await listItems(h.db, { pinned: true });
    expect(pinned.map((entry) => [entry.summary.id, entry.summary.title])).toEqual([
      [item.id, 'Nouveau titre'],
    ]);
  });

  test('A full sync keeps the pending writes and the analysis dates', async () => {
    const item = anItem({ category_id: 1, analyzed_at: '2026-12-07T03:00:00Z' });
    const h = await offlineCopyWith({
      items: [item],
      categories: [DEV, CUISINE],
      lastReviewAt: '2026-12-07T02:00:00Z',
    });
    await h.itemWrites.setFiling(item.id, { main: 5, others: [] });
    await rest(h);

    h.server.answer(
      answers.expired(),
      answers.page(
        lastPage(
          { items: [item], categories: [DEV, CUISINE], lastReviewAt: '2026-12-07T02:00:00Z' },
          'T2',
        ),
      ),
    );
    await h.engine.sync();
    await rest(h);

    expect(h.server.requests.at(-1)?.syncToken).toBeNull();
    expect(await ids(h, { categoryId: 5 })).toEqual([item.id]);
    expect(await ids(h, { categoryId: 1 })).toEqual([]);
    expect((await reviewCounts(h.db))?.items).toBe(1);
  });
});

describe('A new tag of a pending write is searched before it is in the copy', () => {
  test('A new tag is searched but not filtered before the sync', async () => {
    const item = anItem({ tag_ids: [2] });
    const h = await offlineCopyWith({ items: [item], tags: [aTag(2, 'java')] });

    await h.itemWrites.setTags(item.id, ['java', 'zanzibar']);
    await rest(h);

    expect(await ids(h, { q: 'zanzibar' })).toEqual([item.id]);
    expect((await ficheOf(h, item.id))?.tags.map((tag) => tag.name)).toEqual(['java', 'zanzibar']);
    expect((await listTags(h.db)).map((tag) => tag.name)).toEqual(['java']);
    expect(await ids(h, { q: 'java' })).toEqual([item.id]);
  });
});

describe('The item to resume follows the pending reading writes', () => {
  test('A fiche opened without network becomes the item to resume', async () => {
    const inProgress = anItem({
      read_status: 'in_progress',
      read_progress: 0.4,
      read_progress_at: '2026-12-01T20:00:00Z',
      fiche: genericFiche('Lu hier.'),
      analyzed_at: '2026-11-20T03:00:00Z',
    });
    const toRead = anItem({ fiche: genericFiche('À lire.'), analyzed_at: '2026-11-21T03:00:00Z' });
    const h = await offlineCopyWith({ items: [inProgress, toRead] });
    expect((await itemToResume(h.db))?.summary.id).toBe(inProgress.id);

    await h.itemWrites.recordPosition(toRead.id, 0, '2026-11-21T03:00:00Z', { notify: true });
    await rest(h);
    expect((await itemToResume(h.db))?.summary.id).toBe(inProgress.id);

    await h.itemWrites.recordPosition(toRead.id, 0.2, '2026-11-21T03:00:00Z', { notify: true });
    await rest(h);
    expect((await itemToResume(h.db))?.summary.id).toBe(toRead.id);
  });
});
