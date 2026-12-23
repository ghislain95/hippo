import type { components } from '@/api/schema.gen';
import { anItem, type Item } from '@/features/offline/__fixtures__/builders';
import type { QueuedWrite } from '@/features/offline/queue/WriteQueue';

import { overlayItem } from './overlay';

type ItemPatch = components['schemas']['ItemPatch'];

const FICHE_AT = '2026-11-20T03:00:00Z';
const OTHER_FICHE_AT = '2026-12-01T03:00:00Z';
const WRITTEN = Date.parse('2026-12-02T09:00:00Z');
const writtenAt = new Date(WRITTEN).toISOString();

let seq = 0;
function write(item: Item, partial: Partial<QueuedWrite> & Pick<QueuedWrite, 'kind' | 'body'>) {
  seq += 1;
  return {
    seq,
    itemId: item.id,
    analyzedAt: null,
    writtenMs: WRITTEN,
    acceptedMs: null,
    ...partial,
  } as QueuedWrite;
}

const TAGS = new Map([
  ['go', 1],
  ['java', 2],
]);

describe('overlayItem, the item as the copy shows it (design D5)', () => {
  const item = anItem({
    category_id: 1,
    content_type: 'tech_article',
    tag_ids: [2],
    analyzed_at: FICHE_AT,
  });

  test('without writes the item is shown as the server answered it', () => {
    expect(overlayItem(item, [], TAGS)).toEqual({ shown: item, extraTagNames: [] });
  });

  test('each kind of field write is applied', () => {
    const { shown } = overlayItem(
      item,
      [
        write(item, { kind: 'pin', body: { is_pinned: true } }),
        write(item, { kind: 'annotations', body: { annotations: 'À relire.' } }),
        write(item, { kind: 'category', body: { category_id: null } }),
        write(item, { kind: 'content_type', body: { content_type: 'tutorial' } }),
        write(item, { kind: 'tags', body: { tags: ['java', 'go'] } }),
      ],
      TAGS,
    );

    expect(shown).toEqual({
      ...item,
      is_pinned: true,
      annotations: 'À relire.',
      category_id: null,
      content_type: 'tutorial',
      tag_ids: [2, 1],
    });
  });

  test.each<[string, Partial<Item>, ItemPatch, [number | null, number[]]]>([
    ['the main one and the others', {}, { category_id: 4, secondary_category_ids: [3] }, [4, [3]]],
    [
      'another main one, without any other',
      {},
      { category_id: 9, secondary_category_ids: [] },
      [9, []],
    ],
    [
      'À trier takes it out of all of them',
      {},
      { category_id: null, secondary_category_ids: [] },
      [null, []],
    ],
    // Written by an app older than the other categories.
    ['the main one alone keeps the others', {}, { category_id: 9 }, [9, [2, 3]]],
    ['the main one alone, that was another one', {}, { category_id: 2 }, [2, [3]]],
    ['À trier alone', {}, { category_id: null }, [null, []]],
    [
      'an item an older server answered, without the member',
      { secondary_category_ids: undefined },
      { category_id: 9 },
      [9, []],
    ],
  ])('a write of the categories: %s', (_name, overrides, body, [main, others]) => {
    const filed = anItem({ category_id: 1, secondary_category_ids: [2, 3], ...overrides });

    const { shown } = overlayItem(filed, [write(filed, { kind: 'category', body })], TAGS);

    expect([shown.category_id, shown.secondary_category_ids]).toEqual([main, others]);
  });

  test('a forced Non lu resets the reading', () => {
    const read = anItem({
      read_status: 'read',
      read_progress: 1,
      read_at: '2026-11-01T09:00:00Z',
      read_progress_at: '2026-11-01T09:00:00Z',
    });
    const { shown } = overlayItem(
      read,
      [write(read, { kind: 'unread', body: { read_status: 'to_read' } })],
      TAGS,
    );

    expect(shown).toMatchObject({
      read_status: 'to_read',
      read_progress: 0,
      read_at: null,
      read_progress_at: null,
    });
  });

  test('a position of the fiche shown is applied as RG-75 says, dated when written', () => {
    const { shown } = overlayItem(
      item,
      [write(item, { kind: 'reading', body: { read_progress: 0.4 }, analyzedAt: FICHE_AT })],
      TAGS,
    );

    expect(shown).toMatchObject({
      read_status: 'in_progress',
      read_progress: 0.4,
      read_at: null,
      read_progress_at: writtenAt,
    });
  });

  test('a forced Lu with a position is read at that position', () => {
    const { shown } = overlayItem(
      item,
      [
        write(item, {
          kind: 'reading',
          body: { read_status: 'read', read_progress: 0.3 },
          analyzedAt: FICHE_AT,
        }),
      ],
      TAGS,
    );

    expect(shown).toMatchObject({ read_status: 'read', read_progress: 0.3, read_at: writtenAt });
  });

  test('a position of another analysis date is ignored, a forced Lu with it is not', () => {
    const position = overlayItem(
      item,
      [write(item, { kind: 'reading', body: { read_progress: 0.6 }, analyzedAt: OTHER_FICHE_AT })],
      TAGS,
    ).shown;
    const forced = overlayItem(
      item,
      [
        write(item, {
          kind: 'reading',
          body: { read_status: 'read', read_progress: 0.6 },
          analyzedAt: OTHER_FICHE_AT,
        }),
      ],
      TAGS,
    ).shown;

    expect(position).toEqual(item);
    expect(forced).toMatchObject({ read_status: 'read', read_progress: 0 });
  });

  test('the writes are applied in seq order, whatever the order given', () => {
    const first = write(item, { kind: 'unread', body: { read_status: 'to_read' } });
    const second = write(item, {
      kind: 'reading',
      body: { read_progress: 0.5 },
      analyzedAt: FICHE_AT,
    });
    const read = { ...item, read_status: 'read' as const, read_progress: 1 };

    const { shown } = overlayItem(read, [second, first], TAGS);

    expect(shown).toMatchObject({ read_status: 'in_progress', read_progress: 0.5 });
  });

  test('a tag name without tag in the copy is kept apart', () => {
    const { shown, extraTagNames } = overlayItem(
      item,
      [write(item, { kind: 'tags', body: { tags: ['java', 'zanzibar'] } })],
      TAGS,
    );

    expect(shown.tag_ids).toEqual([2]);
    expect(extraTagNames).toEqual(['zanzibar']);
  });

  test('an accepted write is applied as a pending one', () => {
    const { shown } = overlayItem(
      item,
      [write(item, { kind: 'pin', body: { is_pinned: true }, acceptedMs: WRITTEN + 1 })],
      TAGS,
    );

    expect(shown.is_pinned).toBe(true);
  });

  test("another item's writes are ignored", () => {
    const other = anItem();
    const { shown } = overlayItem(
      item,
      [write(other, { kind: 'pin', body: { is_pinned: true } })],
      TAGS,
    );

    expect(shown).toEqual(item);
  });
});
