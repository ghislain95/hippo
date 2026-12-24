// What « Plonger » reads in the copy (dive design D1): every item by its date, then a few by id.
import {
  aCategory,
  anItem,
  aTag,
  lastPage,
  middlePage,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import {
  setUp,
  syncLast,
  syncPages,
  tearDown,
  type Harness,
} from '@/features/offline/__fixtures__/harness';
import { datedItems, entriesById, holdsFiche, listItems, rankOn } from '@/features/offline/queries';
import { hashOf } from '@/ui/hashOf';

afterEach(tearDown);

async function copyWith(content: Parameters<typeof lastPage>[0]): Promise<Harness> {
  const h = await setUp();
  await syncLast(h, content, 'T1');
  return h;
}

/** 1 200 items, one an hour, newest first: more than one read by ids can hold. */
async function largeCopy(): Promise<{ h: Harness; items: Item[] }> {
  const items = Array.from({ length: 1_200 }, (_, n) =>
    anItem({
      created_at: new Date(Date.parse('2026-12-01T09:00:00Z') - n * 3_600_000).toISOString(),
    }),
  );
  const h = await setUp();
  await syncPages(
    h,
    ...Array.from({ length: 6 }, (_, p) => {
      const page = { items: items.slice(p * 200, (p + 1) * 200) };
      return p === 5 ? lastPage(page, 'T1') : middlePage(page, `C${p + 1}`);
    }),
  );
  return { h, items };
}

describe('Every item of the copy comes with its date', () => {
  test('newest first, with whether it has a fiche', async () => {
    const same = '2026-11-02T10:00:00.250Z';
    const queued = anItem({
      created_at: '2026-11-05T10:00:00Z',
      status: 'queued',
      content_ok: null,
    });
    const failed = anItem({
      created_at: '2026-11-04T10:00:00Z',
      status: 'failed',
      content_ok: null,
    });
    // A fiche is kept while a new analysis waits, and one the AI was not sure of is one.
    const again = anItem({
      created_at: '2026-11-03T10:00:00Z',
      status: 'queued',
      content_ok: false,
    });
    const [older, newer] = [anItem({ created_at: same }), anItem({ created_at: same })];
    const pinned = anItem({
      created_at: '2026-10-01T10:00:00Z',
      is_pinned: true,
      is_private: true,
    });
    const h = await copyWith({ items: [pinned, older, again, failed, newer, queued] });

    expect(await datedItems(h.db)).toEqual(
      [queued, failed, again, newer, older, pinned].map((item) => ({
        id: item.id,
        createdMs: Date.parse(item.created_at),
        hasFiche: item.content_ok !== null,
      })),
    );
  });

  test('in one read, by the index of the dates, without a sort', async () => {
    const { h, items } = await largeCopy();
    const asked: string[] = [];

    const dated = await datedItems({
      ...h.db,
      all: (sql, params) => {
        asked.push(sql);
        return h.db.all(sql, params);
      },
    });

    expect(dated.map(({ id }) => id)).toEqual(items.map(({ id }) => id));
    expect(asked).toHaveLength(1);
    const plan = await h.db.all<{ detail: string }>(`EXPLAIN QUERY PLAN ${asked[0]}`);
    expect(plan.map(({ detail }) => detail)).toEqual(['SCAN items USING INDEX items_created']);
  }, 60_000);
});

describe('The copy says whether « Plonger » has something to show', () => {
  test.each([
    ['nothing', [], false],
    ['items that wait, or that failed', ['queued', 'failed'], false],
    ['one with a fiche among them', ['queued', 'analyzed'], true],
  ] as const)('%s', async (_what, statuses, holds) => {
    const h = await copyWith({
      items: statuses.map((status) =>
        // A fiche that the AI was not sure of is one.
        anItem({ status, content_ok: status === 'analyzed' ? false : null }),
      ),
    });

    expect(await holdsFiche(h.db)).toBe(holds);
  });
});

describe('A few items are read by their ids', () => {
  test('as a list gives them, in the order asked for, without those the copy lacks', async () => {
    const h = await copyWith({
      categories: [aCategory(3, 'Cuisine')],
      tags: [aTag(8, 'dessert')],
      items: [
        anItem({ title: 'Tarte', category_id: 3, tag_ids: [8] }),
        anItem({ title: 'Soupe', category_id: 3 }),
        anItem({ title: 'Go' }),
      ],
    });
    const listed = await listItems(h.db);
    const byTitle = (title: string) => listed.find(({ summary }) => summary.title === title)!;
    const wanted = [byTitle('Go'), byTitle('Tarte')];

    const [go, tarte] = wanted.map(({ summary }) => summary.id) as [string, string];
    expect(await entriesById(h.db, [go, anItem().id, tarte])).toEqual(wanted);
    expect(await entriesById(h.db, [])).toEqual([]);
  });

  test('however many they are', async () => {
    const { h, items } = await largeCopy();
    const ids = items.map(({ id }) => id).toReversed();

    const entries = await entriesById(h.db, ids);

    expect(entries.map(({ summary }) => summary.id)).toEqual(ids);
  }, 60_000);
});

test('the rank of an item is that of its day, the one that brings an item back up', () => {
  // Without an offset, in the time of the phone: it holds in any zone (JEST_TZ, testing.md).
  const id = '01JB8Z6Q4M1X2Y3Z4A0000001K';
  const wednesday = hashOf(`Wed Dec 16 2026 ${id}`);

  for (const hour of ['00:00:00', '08:00:00', '23:59:59']) {
    expect(rankOn(Date.parse(`2026-12-16T${hour}`), id)).toBe(wednesday);
  }
  expect(rankOn(Date.parse('2026-12-17T00:00:00'), id)).toBe(hashOf(`Thu Dec 17 2026 ${id}`));
});
