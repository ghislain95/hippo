import {
  aCategory,
  aContentType,
  anItem,
  aTag,
  genericFiche,
  lastPage,
  middlePage,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import {
  setUp,
  syncLast,
  syncPages,
  tearDown,
  type Harness,
} from '@/features/offline/__fixtures__/harness';
import {
  countItems,
  getEntry,
  itemToResume,
  listCategories,
  listDates,
  fichesToRead,
  listItems,
  nextFiche,
  type ItemFilters,
} from '@/features/offline/queries';

afterEach(tearDown);

type Content = Parameters<typeof lastPage>[0];

/** A copy filled by a full sync answering `content`. */
async function copyWith(content: Content): Promise<Harness> {
  const h = await setUp();
  await syncLast(h, content, 'T1');
  return h;
}

async function ids(h: Harness, filters: ItemFilters = {}): Promise<string[]> {
  return (await listItems(h.db, filters)).map((entry) => entry.summary.id);
}

const DEV = aCategory(1, 'Dev');
const JAVA = aCategory(2, 'Java & Spring', { parent_id: 1 });
const CUISINE = aCategory(3, 'Cuisine');

describe("The library list reads the user's live items, newest first", () => {
  test('Items captured in the same second keep their order', async () => {
    // The later item gets the smaller id: the order comes from the date, not the id.
    const later = anItem({ created_at: '2026-11-01T10:00:05.5Z' });
    const earlier = anItem({ created_at: '2026-11-01T10:00:05Z' });
    const h = await copyWith({ items: [earlier, later] });

    expect(await ids(h)).toEqual([later.id, earlier.id]);
  });

  test('Items are listed newest first without the network', async () => {
    const first = anItem({ created_at: '2026-11-01T09:00:00Z' });
    const third = anItem({ created_at: '2026-11-03T09:00:00Z' });
    const second = anItem({ created_at: '2026-11-02T09:00:00Z' });
    const h = await copyWith({ items: [first, third, second] });
    h.server.fallback = answers.never;
    const sent = h.server.requests.length;

    expect(await ids(h)).toEqual([third.id, second.id, first.id]);
    expect(h.server.requests).toHaveLength(sent);
  });
});

describe('Filters select items and combine', () => {
  test('A category filter includes its subcategories', async () => {
    const inDev = anItem({ category_id: 1 });
    const inJava = anItem({ category_id: 2 });
    const inCuisine = anItem({ category_id: 3 });
    const h = await copyWith({
      items: [inDev, inJava, inCuisine],
      categories: [DEV, JAVA, CUISINE],
    });

    expect((await ids(h, { categoryId: 1 })).sort()).toEqual([inDev.id, inJava.id].sort());
  });

  test('A category filter includes every level below', async () => {
    const tech = aCategory(9, 'Tech');
    const dev = aCategory(1, 'Dev', { parent_id: 9 });
    const inTech = anItem({ category_id: 9 });
    const inDev = anItem({ category_id: 1 });
    const inJava = anItem({ category_id: 2 });
    const inCuisine = anItem({ category_id: 3 });
    const h = await copyWith({
      items: [inTech, inDev, inJava, inCuisine],
      categories: [JAVA, dev, tech, CUISINE],
    });

    expect((await ids(h, { categoryId: 1 })).sort()).toEqual([inDev.id, inJava.id].sort());
    expect((await ids(h, { categoryId: 9 })).sort()).toEqual(
      [inTech.id, inDev.id, inJava.id].sort(),
    );
  });

  test('a category filter ends on two categories under each other', async () => {
    const inTech = anItem({ category_id: 9 });
    const inDev = anItem({ category_id: 1 });
    const h = await copyWith({
      items: [inTech, inDev, anItem({ category_id: 3 })],
      categories: [
        aCategory(9, 'Tech', { parent_id: 1 }),
        aCategory(1, 'Dev', { parent_id: 9 }),
        CUISINE,
      ],
    });

    expect((await ids(h, { categoryId: 9 })).sort()).toEqual([inTech.id, inDev.id].sort());
    expect(await countItems(h.db, { categoryId: 1 })).toBe(2);
  });

  test('A category filter finds the items it is another category of', async () => {
    const both = anItem({ category_id: 2, secondary_category_ids: [4] });
    const alone = anItem({ category_id: 2 });
    const h = await copyWith({
      items: [both, alone],
      categories: [
        aCategory(9, 'Tech'),
        aCategory(4, 'Infra', { parent_id: 9 }),
        aCategory(2, 'IA'),
      ],
    });
    const listed = async (categoryId: number) =>
      (await listItems(h.db, { categoryId })).map((entry) => [
        entry.summary.id,
        entry.category?.name,
      ]);

    expect(await listed(4)).toEqual([[both.id, 'IA']]);
    expect(await listed(9)).toEqual([[both.id, 'IA']]);
    expect((await listed(2)).sort()).toEqual(
      [
        [both.id, 'IA'],
        [alone.id, 'IA'],
      ].sort(),
    );
    expect(await countItems(h.db, { categoryId: 9 })).toBe(1);
    expect(await listDates(h.db, { categoryId: 9 })).toHaveLength(1);
  });

  test('an item in a category and in one under it is listed once', async () => {
    const item = anItem({ category_id: 1, secondary_category_ids: [2] });
    const h = await copyWith({ items: [item], categories: [DEV, JAVA] });

    expect(await ids(h, { categoryId: 1 })).toEqual([item.id]);
    expect(await countItems(h.db, { categoryId: 1 })).toBe(1);
  });

  test('Every tag filtered is required', async () => {
    const both = anItem({ tag_ids: [1, 2] });
    const one = anItem({ tag_ids: [1] });
    const h = await copyWith({
      items: [both, one],
      tags: [aTag(1, 'kubernetes'), aTag(2, 'helm')],
    });

    expect(await ids(h, { tagIds: [1, 2] })).toEqual([both.id]);
  });

  test('Filters combine with each other', async () => {
    const recipeToRead = anItem({ content_type: 'recipe', read_status: 'to_read' });
    const recipeRead = anItem({ content_type: 'recipe', read_status: 'read' });
    const tipToRead = anItem({ content_type: 'tip', read_status: 'to_read' });
    const h = await copyWith({
      items: [recipeToRead, recipeRead, tipToRead],
      contentTypes: [aContentType('recipe', 'Recette'), aContentType('tip', 'Astuce')],
    });

    expect(await ids(h, { type: 'recipe', readStatus: 'to_read' })).toEqual([recipeToRead.id]);
  });

  test('À trier lists the items without a category', async () => {
    const unsorted = anItem({ category_id: null });
    const inCuisine = anItem({ category_id: 3 });
    const h = await copyWith({ items: [unsorted, inCuisine], categories: [CUISINE] });

    expect(await ids(h, { unsorted: true })).toEqual([unsorted.id]);
  });

  test('Pinned lists the pinned items', async () => {
    const pinned = anItem({ is_pinned: true });
    const notPinned = anItem({ is_pinned: false });
    const h = await copyWith({ items: [pinned, notPinned] });

    expect(await ids(h, { pinned: true })).toEqual([pinned.id]);
  });

  test('A filter on an unknown category answers an empty list', async () => {
    const h = await copyWith({ items: [anItem({ category_id: 3 })], categories: [CUISINE] });

    expect(await ids(h, { categoryId: 42 })).toEqual([]);
  });

  test('The fiche filter keeps the items that have a fiche', async () => {
    const never = anItem({ status: 'queued', content_ok: null });
    const analysed = anItem({ status: 'analyzed', content_ok: true });
    const poor = anItem({ status: 'analyzed', content_ok: false });
    const queuedAgain = anItem({
      status: 'queued',
      content_ok: true,
      fiche: genericFiche('Une fiche gardée.'),
    });
    const h = await copyWith({ items: [never, analysed, poor, queuedAgain] });

    expect((await ids(h, { hasFiche: true })).sort()).toEqual(
      [analysed.id, poor.id, queuedAgain.id].sort(),
    );
  });

  test('À trier with a category is empty', async () => {
    const unsorted = anItem({ category_id: null });
    const inCuisine = anItem({ category_id: 3 });
    const h = await copyWith({ items: [unsorted, inCuisine], categories: [CUISINE] });

    expect(await ids(h, { unsorted: true, categoryId: 3 })).toEqual([]);
  });

  test('What is in progress is read too', async () => {
    const toRead = anItem({ read_status: 'to_read' });
    const [middle, first, under, top] = [0.45, 0.005, 0.004, 0].map((read_progress) =>
      anItem({ read_status: 'in_progress', read_progress }),
    );
    const read = anItem({ read_status: 'read', read_progress: 0.3 });
    const h = await copyWith({ items: [toRead, middle!, first!, under!, top!, read] });

    for (const [readStatus, held] of [
      ['to_read', [toRead]],
      ['in_progress', [middle!, first!]],
      ['read', [middle!, first!, under!, top!, read]],
    ] as const) {
      expect([readStatus, (await ids(h, { readStatus })).sort()]).toEqual([
        readStatus,
        held.map(({ id }) => id).sort(),
      ]);
      expect(await countItems(h.db, { readStatus })).toBe(held.length);
    }
  });

  test('a filter on a type or a tag absent from the copy answers an empty list', async () => {
    const h = await copyWith({ items: [anItem({ content_type: 'wine', tag_ids: [9] })] });

    expect(await ids(h, { type: 'wine' })).toEqual([]);
    expect(await ids(h, { tagIds: [9] })).toEqual([]);
  });
});

describe('A blank query is no search', () => {
  test('A blank query lists every item', async () => {
    const older = anItem({ title: 'Tarte', created_at: '2026-11-01T09:00:00Z' });
    const newer = anItem({ title: 'Kubernetes', created_at: '2026-11-02T09:00:00Z' });
    const h = await copyWith({ items: [older, newer] });

    expect(await ids(h, { q: '  ' })).toEqual([newer.id, older.id]);
    expect(await ids(h, { q: '' })).toEqual([newer.id, older.id]);
  });
});

describe('The copy counts the items of a list', () => {
  test('The count equals the list for every filter', async () => {
    const items = [
      anItem({ title: 'Tarte tatin', content_type: 'recipe', category_id: 3, tag_ids: [1, 2] }),
      anItem({ title: 'Tarte au citron', content_type: 'recipe', category_id: 3, tag_ids: [1] }),
      anItem({
        title: 'Tarte aux poires',
        is_pinned: true,
        read_status: 'in_progress',
        read_progress: 0.4,
      }),
      anItem({ title: 'Spring Boot', category_id: 2, read_status: 'read', is_pinned: true }),
      anItem({ title: 'Go', category_id: 1, status: 'queued', content_ok: null }),
    ];
    const h = await copyWith({
      items,
      categories: [DEV, JAVA, CUISINE],
      contentTypes: [aContentType('recipe', 'Recette')],
      tags: [aTag(1, 'dessert'), aTag(2, 'pommes')],
    });
    const cases: [ItemFilters, number][] = [
      [{}, 5],
      [{ q: 'tarte' }, 3],
      [{ q: '  ' }, 5],
      [{ q: '***' }, 0],
      [{ type: 'recipe' }, 2],
      [{ type: 'wine' }, 0],
      [{ categoryId: 1 }, 2],
      [{ categoryId: 42 }, 0],
      [{ tagIds: [1] }, 2],
      [{ tagIds: [1, 2] }, 1],
      [{ readStatus: 'to_read' }, 3],
      [{ readStatus: 'in_progress' }, 1],
      [{ readStatus: 'read' }, 2],
      [{ pinned: true }, 2],
      [{ unsorted: true }, 1],
      [{ unsorted: true, categoryId: 3 }, 0],
      [{ hasFiche: true }, 4],
      [{ hasFiche: true, readStatus: 'to_read' }, 2],
      [{ q: 'tarte', pinned: true }, 1],
      [{ q: 'tarte', type: 'recipe', tagIds: [2] }, 1],
    ];

    for (const [filters, expected] of cases) {
      expect(await ids(h, filters)).toHaveLength(expected);
      expect([filters, await countItems(h.db, filters)]).toEqual([filters, expected]);
    }
    // Without any limit: the list is cut, its count is not.
    expect(await ids(h, { limit: 2 })).toHaveLength(2);
    expect(await countItems(h.db, { limit: 2 })).toBe(5);
  });
});

describe('The item to resume is the one read last', () => {
  test('The item read last is the one to resume', async () => {
    const later = anItem({
      read_status: 'in_progress',
      read_progress: 0.4,
      read_progress_at: '2026-12-03T10:00:05.5Z',
      created_at: '2026-11-01T09:00:00Z',
    });
    // As text, « 05Z » comes after « 05.5Z ».
    const earlier = anItem({
      read_status: 'in_progress',
      read_progress: 0.4,
      read_progress_at: '2026-12-03T10:00:05Z',
      created_at: '2026-11-05T09:00:00Z',
    });
    const read = anItem({ read_status: 'read', read_progress_at: '2026-12-03T11:00:00Z' });
    const h = await copyWith({ items: [earlier, read, later] });

    expect((await itemToResume(h.db))?.summary.id).toBe(later.id);
  });

  test('An item in progress without a date comes last', async () => {
    const dated = anItem({
      read_status: 'in_progress',
      read_progress: 0.4,
      read_progress_at: '2026-11-10T10:00:00Z',
      created_at: '2026-11-03T09:00:00Z',
    });
    // A row answered before the contract had the date: the member is absent, not null.
    const { read_progress_at: _, ...undated } = anItem({
      read_status: 'in_progress',
      read_progress: 0.4,
      created_at: '2026-12-03T09:00:00Z',
    });
    const unreadable = anItem({
      read_status: 'in_progress',
      read_progress: 0.4,
      read_progress_at: 'hier',
    });
    const h = await copyWith({ items: [undated as Item, unreadable, dated] });

    expect((await itemToResume(h.db))?.summary.id).toBe(dated.id);
  });

  test('without any date, the newest capture is the one to resume', async () => {
    const started = { read_status: 'in_progress', read_progress: 0.4 } as const;
    const older = anItem({ ...started, created_at: '2026-11-01T09:00:00Z' });
    const newer = anItem({ ...started, created_at: '2026-11-02T09:00:00Z' });
    const h = await copyWith({ items: [newer, older] });

    expect((await itemToResume(h.db))?.summary.id).toBe(newer.id);
  });

  test('No item in progress gives none to resume', async () => {
    const h = await copyWith({
      items: [
        anItem({ read_status: 'to_read' }),
        anItem({ read_status: 'read', read_progress_at: '2026-12-03T11:00:00Z' }),
      ],
    });

    expect(await itemToResume(h.db)).toBeNull();
  });

  test('An item opened without being scrolled is not the one to resume', async () => {
    const opened = anItem({
      read_status: 'in_progress',
      read_progress: 0,
      read_progress_at: '2026-12-03T10:00:00Z',
    });
    const left = anItem({
      read_status: 'in_progress',
      read_progress: 0.2,
      read_progress_at: '2026-12-02T10:00:00Z',
    });
    const h = await copyWith({ items: [opened, left] });

    expect((await itemToResume(h.db))?.summary.id).toBe(left.id);
  });
});

describe('An item is read with the names the copy holds', () => {
  test('An item is read with its category and type names', async () => {
    const recipe = anItem({ title: 'Tarte', content_type: 'recipe', category_id: 3, tag_ids: [1] });
    const h = await copyWith({
      items: [recipe],
      categories: [
        { ...CUISINE, display_color: '#C2571A', icon: 'cutlery', display_icon: 'cutlery' },
      ],
      contentTypes: [aContentType('recipe', 'Recette')],
      tags: [aTag(1, 'dessert')],
    });

    expect(await getEntry(h.db, recipe.id)).toEqual({
      item: recipe,
      category: { id: 3, name: 'Cuisine', color: '#C2571A', icon: 'cutlery', parents: [] },
      otherCategories: [],
      contentTypeName: 'Recette',
      tags: [{ id: 1, name: 'dessert' }],
    });
  });

  test('An item is read with its other categories', async () => {
    const item = anItem({ category_id: 2, secondary_category_ids: [1, 4, 40] });
    const h = await copyWith({
      items: [item],
      categories: [
        aCategory(2, 'IA'),
        aCategory(1, 'Dev', { position: 2 }),
        aCategory(4, 'Infra', { position: 1 }),
      ],
    });

    const entry = await getEntry(h.db, item.id);

    expect(entry?.category?.name).toBe('IA');
    expect(entry?.otherCategories).toEqual([
      { id: 4, name: 'Infra' },
      { id: 1, name: 'Dev' },
    ]);
  });

  test('An unknown id has no names', async () => {
    const h = await copyWith({ items: [anItem()] });

    expect(await getEntry(h.db, '01JB8Z6Q4M1X2Y3Z4A99999999')).toBeNull();
  });
});

describe('Pinned items come first in the lists that ask for them', () => {
  test('Pinned items come first in a category', async () => {
    const olderPinned = anItem({
      category_id: 3,
      is_pinned: true,
      created_at: '2026-11-01T09:00:00Z',
    });
    const newer = anItem({ category_id: 3, created_at: '2026-11-05T09:00:00Z' });
    const h = await copyWith({ items: [olderPinned, newer], categories: [CUISINE] });

    expect(await ids(h, { categoryId: 3, pinnedFirst: true })).toEqual([olderPinned.id, newer.id]);
  });

  test('Pinned items come first without any filter and with any other', async () => {
    const recipe = { content_type: 'recipe', read_status: 'to_read' } as const;
    const olderPinned = anItem({
      ...recipe,
      is_pinned: true,
      created_at: '2026-11-01T09:00:00Z',
    });
    const newer = anItem({ ...recipe, created_at: '2026-11-05T09:00:00Z' });
    const h = await copyWith({
      items: [newer, olderPinned],
      contentTypes: [aContentType('recipe', 'Recette')],
    });

    for (const filters of [{}, { readStatus: 'to_read' }, { type: 'recipe' }] as const) {
      expect([filters, await ids(h, { ...filters, pinnedFirst: true })]).toEqual([
        filters,
        [olderPinned.id, newer.id],
      ]);
    }
  });

  test('Pinned items keep their place in À trier and during a search', async () => {
    const olderPinned = anItem({
      title: 'Levain',
      is_pinned: true,
      created_at: '2026-11-01T09:00:00Z',
    });
    const newer = anItem({ title: 'Levain', created_at: '2026-11-05T09:00:00Z' });
    const h = await copyWith({ items: [olderPinned, newer] });

    for (const filters of [{ unsorted: true }, { q: 'levain' }]) {
      expect(await ids(h, { ...filters, pinnedFirst: true })).toEqual([newer.id, olderPinned.id]);
    }
  });

  test('A list that does not ask for the pinned items first is newest first', async () => {
    const olderPinned = anItem({
      category_id: 3,
      is_pinned: true,
      created_at: '2026-11-01T09:00:00Z',
    });
    const newer = anItem({ category_id: 3, created_at: '2026-11-05T09:00:00Z' });
    const h = await copyWith({ items: [olderPinned, newer], categories: [CUISINE] });

    // As « À lire » of Aujourd'hui reads it (RG-100); a category alone does not ask for it either.
    expect(await ids(h, { readStatus: 'to_read', hasFiche: true, limit: 5 })).toEqual([
      newer.id,
      olderPinned.id,
    ]);
    expect(await ids(h, { categoryId: 3 })).toEqual([newer.id, olderPinned.id]);
  });

  test('The next fiche is the first of À lire', async () => {
    const aDay = (day: number, overrides: Partial<Item> = {}) =>
      anItem({ created_at: `2026-11-0${day}T09:00:00Z`, ...overrides });
    const [oldest, middle, newest] = [aDay(1, { is_pinned: true }), aDay(3), aDay(6)];
    const waiting = aDay(5, {
      fiche: undefined,
      status: 'extracted',
      analyzed_at: null,
      content_ok: null,
    });
    const alreadyRead = aDay(4, { read_status: 'read' });
    const h = await copyWith({ items: [oldest, middle, newest, waiting, alreadyRead] });
    const nextAfter = async (id: string) => (await nextFiche(h.db, id))?.summary.id ?? null;

    expect((await fichesToRead(h.db, 5)).map(({ summary }) => summary.id)).toEqual([
      newest.id,
      middle.id,
      oldest.id,
    ]);
    expect(await nextAfter(newest.id)).toBe(middle.id);
    expect(await nextAfter(middle.id)).toBe(newest.id);
    // One that is not to read any more, or not yet, has the first of all after it.
    expect(await nextAfter(alreadyRead.id)).toBe(newest.id);
    const alone = await copyWith({ items: [middle, waiting] });
    expect(await nextFiche(alone.db, middle.id)).toBeNull();
  });

  test('pinned items keep their place during a search in a category', async () => {
    const olderPinned = anItem({
      title: 'Tarte au citron',
      category_id: 3,
      is_pinned: true,
      created_at: '2026-11-01T09:00:00Z',
    });
    const newer = anItem({
      title: 'Tarte aux poires',
      category_id: 3,
      created_at: '2026-11-05T09:00:00Z',
    });
    const h = await copyWith({ items: [olderPinned, newer], categories: [CUISINE] });

    expect(await ids(h, { q: 'tarte', categoryId: 3, pinnedFirst: true })).toEqual([
      newer.id,
      olderPinned.id,
    ]);
  });
});

describe('The copy gives the dates of a whole list', () => {
  test('The dates cover the items not read yet', async () => {
    const cuisine = Array.from({ length: 120 }, (_, i) =>
      anItem({
        category_id: 3,
        is_pinned: i % 50 === 0,
        created_at: new Date(Date.parse('2026-11-01T09:00:00Z') + i * 60_000).toISOString(),
      }),
    );
    const h = await copyWith({
      items: [anItem({ category_id: 1, is_pinned: true }), ...cuisine],
      categories: [DEV, CUISINE],
    });
    const filters = { categoryId: 3, pinnedFirst: true };

    expect(await ids(h, { ...filters, limit: 50 })).toHaveLength(50);
    const dates = await listDates(h.db, filters);

    expect(dates).toHaveLength(120);
    expect(dates.filter((date) => date.pinned)).toHaveLength(3);
    expect(await countItems(h.db, filters)).toBe(120);
    expect(dates.map((date) => date.createdMs).sort((a, b) => a - b)).toEqual(
      cuisine.map((item) => Date.parse(item.created_at)),
    );
  });

  test('filters that can match nothing give no date', async () => {
    const h = await copyWith({ items: [anItem()], categories: [CUISINE] });

    expect(await listDates(h.db, { unsorted: true, categoryId: 3 })).toEqual([]);
  });
});

describe('A list may be that of a period', () => {
  const at = (date: string) => Date.parse(date);
  const FROM = '2025-10-01T00:00:00+02:00';
  const BEFORE = '2025-11-01T00:00:00+01:00';
  const october = { capturedFrom: at(FROM), capturedBefore: at(BEFORE) };

  test('the list, its count and its dates are between the two dates, the last one left out', async () => {
    const last = anItem({ created_at: '2025-10-31T23:59:59.999+01:00' });
    const pinned = anItem({ created_at: '2025-10-12T10:00:00+02:00', is_pinned: true });
    const pending = anItem({
      created_at: '2025-10-05T10:00:00+02:00',
      status: 'queued',
      content_ok: null,
      is_private: true,
    });
    const first = anItem({ created_at: FROM });
    const before = anItem({ created_at: '2025-09-30T23:59:59.999+02:00', is_pinned: true });
    const after = anItem({ created_at: BEFORE });
    const h = await copyWith({ items: [before, first, after, pinned, last, pending] });

    expect(await ids(h, october)).toEqual([last.id, pinned.id, pending.id, first.id]);
    expect(await countItems(h.db, october)).toBe(4);
    const dates = (await listDates(h.db, october)).map(({ createdMs }) => createdMs);
    expect(dates.sort((a, b) => a - b)).toEqual(
      [first, pending, pinned, last].map((item) => at(item.created_at)),
    );
    // Each end alone.
    expect(await ids(h, { capturedFrom: at(BEFORE) })).toEqual([after.id]);
    expect(await ids(h, { capturedBefore: at(FROM) })).toEqual([before.id]);
  });

  test('a period combines with the other filters and with the search', async () => {
    const tarte = anItem({
      title: 'Tarte tatin',
      category_id: 3,
      is_pinned: true,
      created_at: '2025-10-12T10:00:00+02:00',
    });
    const h = await copyWith({
      items: [
        tarte,
        anItem({ title: 'Tarte', created_at: '2025-10-13T10:00:00+02:00' }),
        anItem({ title: 'Tarte', category_id: 3, is_pinned: true, created_at: BEFORE }),
      ],
      categories: [CUISINE],
    });

    for (const filters of [{ pinned: true }, { categoryId: 3 }, { q: 'tarte', pinned: true }]) {
      expect(await ids(h, { ...october, ...filters })).toEqual([tarte.id]);
      expect(await countItems(h.db, { ...october, ...filters })).toBe(1);
    }
    expect(await countItems(h.db, { ...october, q: 'tarte' })).toBe(2);
  });
});

describe('The search matches every word from its start, ignoring case and accents', () => {
  test('Every word must match', async () => {
    const probes = anItem({ title: 'Kubernetes probes' });
    const helm = anItem({ title: 'Kubernetes helm' });
    const h = await copyWith({ items: [probes, helm] });

    expect(await ids(h, { q: 'kubernetes probes' })).toEqual([probes.id]);
  });

  test('The start of a word matches', async () => {
    const item = anItem({ title: 'Kubernetes en production' });
    const h = await copyWith({ items: [item] });

    expect(await ids(h, { q: 'kube' })).toEqual([item.id]);
  });

  test('Case and accents are ignored', async () => {
    const item = anItem({ title: 'Crème brûlée' });
    const h = await copyWith({ items: [item] });

    expect(await ids(h, { q: 'CREME brulee' })).toEqual([item.id]);
  });

  test('The fiche, the capture note, the annotations and the tags are searched', async () => {
    const inFiche = anItem({ fiche: genericFiche('Un voyage à Zanzibar.') });
    const inNote = anItem({ user_note: 'Penser à Zanzibar' });
    const inAnnotations = anItem({ annotations: 'Vu à zanzibar' });
    const inTag = anItem({ tag_ids: [4] });
    const h = await copyWith({
      items: [inFiche, inNote, inAnnotations, inTag, anItem({ title: 'Autre chose' })],
      tags: [aTag(4, 'zanzibar')],
    });

    expect((await ids(h, { q: 'zanzibar' })).sort()).toEqual(
      [inFiche.id, inNote.id, inAnnotations.id, inTag.id].sort(),
    );
  });

  test('A word inside another word does not match', async () => {
    const h = await copyWith({ items: [anItem({ title: 'Microservices' })] });

    expect(await ids(h, { q: 'service' })).toEqual([]);
  });

  test('private items are found', async () => {
    const item = anItem({ title: 'Tarte tatin', is_private: true });
    const h = await copyWith({ items: [item] });

    expect(await ids(h, { q: 'tatin' })).toEqual([item.id]);
  });
});

describe('The query is never read as search syntax', () => {
  test('Search operators are plain words', async () => {
    const withOr = anItem({ title: 'Spring OR Quarkus' });
    const boot = anItem({ title: 'Spring Boot' });
    const h = await copyWith({ items: [withOr, boot] });

    expect(await ids(h, { q: 'spring OR' })).toEqual([withOr.id]);
  });

  test('Quotes and parentheses cause no error', async () => {
    const h = await copyWith({ items: [anItem({ title: 'Tarte tatin au citron' })] });

    await expect(ids(h, { q: '"tarte (tatin' })).resolves.toEqual(expect.any(Array));
    await expect(ids(h, { q: 'title:citron*' })).resolves.toEqual(expect.any(Array));
    await expect(ids(h, { q: 'citron NOT tatin NEAR(x) AND -tarte +y' })).resolves.toEqual(
      expect.any(Array),
    );
  });

  test('A query without letter or digit finds nothing', async () => {
    const h = await copyWith({ items: [anItem({ title: 'Tarte' })] });

    expect(await ids(h, { q: '*** --' })).toEqual([]);
  });

  test('a letter the tokenizer drops is ignored beside other words, alone it finds nothing', async () => {
    const item = anItem({ title: 'Citron' });
    const h = await copyWith({ items: [item] });

    expect(await ids(h, { q: 'ᦰ citron' })).toEqual([item.id]);
    expect(await ids(h, { q: 'ᦰ' })).toEqual([]);
  });
});

describe('Search results come by relevance, the title first', () => {
  test('A title match ranks first', async () => {
    const olderInTitle = anItem({ title: 'Tarte tatin', created_at: '2026-11-01T09:00:00Z' });
    const newerInFiche = anItem({
      title: 'Desserts',
      fiche: genericFiche('Une tatin aux pommes.'),
      created_at: '2026-11-05T09:00:00Z',
    });
    const h = await copyWith({ items: [olderInTitle, newerInFiche] });

    expect(await ids(h, { q: 'tatin' })).toEqual([olderInTitle.id, newerInFiche.id]);
  });

  test('A search combines with filters', async () => {
    const recipe = anItem({ title: 'Tarte tatin', content_type: 'recipe' });
    const tip = anItem({ title: 'Tatin sans moule', content_type: 'tip' });
    const h = await copyWith({
      items: [recipe, tip],
      contentTypes: [aContentType('recipe', 'Recette'), aContentType('tip', 'Astuce')],
    });

    expect(await ids(h, { q: 'tatin', type: 'recipe' })).toEqual([recipe.id]);
  });
});

describe('The search follows every change the sync brings', () => {
  test('An analysed item is found by its new title', async () => {
    const item = anItem({ title: 'https://example.com/x', status: 'queued' });
    const h = await copyWith({ items: [item] });

    await syncLast(h, { items: [{ ...item, title: 'Tarte tatin', status: 'analyzed' }] }, 'T2');

    expect(await ids(h, { q: 'tatin' })).toEqual([item.id]);
  });

  test('A renamed tag is searched under its new name', async () => {
    const item = anItem({ tag_ids: [5] });
    const h = await copyWith({ items: [item], tags: [aTag(5, 'k8s')] });

    await syncLast(h, { tags: [aTag(5, 'kubernetes')] }, 'T2');

    expect(await ids(h, { q: 'kubernetes' })).toEqual([item.id]);
    expect(await ids(h, { q: 'k8s' })).toEqual([]);
  });

  test('A deleted item is not found', async () => {
    const item = anItem({ title: 'Tarte tatin' });
    const h = await copyWith({ items: [item] });

    await syncLast(h, { deletedItems: [item.id] }, 'T2');

    expect(await ids(h, { q: 'tatin' })).toEqual([]);
  });
});

describe('Only rows still in the copy name, filter and index an item', () => {
  test('A removed tag no longer finds nor filters its items', async () => {
    const item = anItem({ tag_ids: [1, 2] });
    const h = await copyWith({ items: [item], tags: [aTag(1, 'helm'), aTag(2, 'kubernetes')] });

    await syncLast(h, { deletedTags: [1] }, 'T2');

    expect(await ids(h, { q: 'helm' })).toEqual([]);
    expect(await ids(h, { tagIds: [1] })).toEqual([]);
    const entries = await listItems(h.db, { tagIds: [2] });
    expect(entries.map((entry) => entry.summary.id)).toEqual([item.id]);
    expect(entries[0]?.tags).toEqual([{ id: 2, name: 'kubernetes' }]);
  });

  test('An item received before its renamed tag is searched under the new name', async () => {
    const item = anItem({ tag_ids: [5] });
    const h = await setUp();

    await syncPages(
      h,
      middlePage({ items: [item] }, 'C1'),
      lastPage({ tags: [aTag(5, 'kubernetes')] }, 'T1'),
    );

    expect(await ids(h, { q: 'kubernetes' })).toEqual([item.id]);
  });

  test('An item whose category was removed is neither in À trier nor in a category', async () => {
    const item = anItem({ category_id: 3 });
    const h = await copyWith({ items: [item], categories: [CUISINE] });

    await syncLast(h, { deletedCategories: [3] }, 'T2');

    expect(await ids(h, { unsorted: true })).toEqual([]);
    expect(await ids(h, { categoryId: 3 })).toEqual([]);
    expect(await ids(h)).toEqual([item.id]);
  });

  test('An item whose main category was removed stays in the others', async () => {
    const item = anItem({ category_id: 3, secondary_category_ids: [6] });
    const h = await copyWith({ items: [item], categories: [CUISINE, aCategory(6, 'Maison')] });

    await syncLast(h, { deletedCategories: [3] }, 'T2');

    expect(await ids(h, { categoryId: 6 })).toEqual([item.id]);
    expect(await listCategories(h.db)).toEqual([
      expect.objectContaining({ name: 'Maison', item_count: 1 }),
    ]);
    expect(await ids(h, { unsorted: true })).toEqual([]);
  });

  test('a subcategory whose root was removed is not under the root filter', async () => {
    const inJava = anItem({ category_id: 2 });
    const h = await copyWith({ items: [inJava], categories: [DEV, JAVA] });

    await syncLast(h, { deletedCategories: [1] }, 'T2');

    expect(await ids(h, { categoryId: 1 })).toEqual([]);
    expect(await ids(h, { categoryId: 2 })).toEqual([inJava.id]);
  });
});

describe('A card carries the names the copy holds', () => {
  test('its tags come by name in French order, accents included', async () => {
    const item = anItem({ tag_ids: [1, 2, 3] });
    const h = await copyWith({
      items: [item],
      tags: [aTag(1, 'zèbre'), aTag(2, 'école'), aTag(3, 'abricot')],
    });

    const [entry] = await listItems(h.db);

    expect(entry?.tags.map((tag) => tag.name)).toEqual(['abricot', 'école', 'zèbre']);
  });

  test('its category with those above it and its colour, its type name and its tags', async () => {
    const item: Item = anItem({ category_id: 2, content_type: 'recipe', tag_ids: [2, 1] });
    const h = await copyWith({
      items: [item],
      categories: [{ ...DEV, color: '#3A7D44', display_color: '#3A7D44' }, JAVA],
      contentTypes: [aContentType('recipe', 'Recette')],
      tags: [aTag(1, 'tarte'), aTag(2, 'pommes')],
    });

    const [entry] = await listItems(h.db);

    expect(entry).toEqual({
      summary: expect.objectContaining({ id: item.id, title: item.title }),
      category: {
        id: 2,
        name: 'Java & Spring',
        color: '#3A7D44',
        icon: 'folder',
        parents: [{ id: 1, name: 'Dev' }],
      },
      otherCategories: [],
      contentTypeName: 'Recette',
      tags: [
        { id: 2, name: 'pommes' },
        { id: 1, name: 'tarte' },
      ],
    });
    expect(entry?.summary).not.toHaveProperty('fiche');
  });
});
