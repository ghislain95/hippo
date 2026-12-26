import { join } from 'node:path';

import { TEST_SERVER_URL, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import { QUEUE_FILE, tearDown, tempFolder } from '@/features/offline/__fixtures__/harness';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { copyFingerprint } from '@/features/offline/schema';
import { openNodeCacheDb } from '@/features/offline/testing/nodeCacheDb';

import { openQueue } from './queueSchema';
import { WriteQueue, type QueuedWrite } from './WriteQueue';

afterEach(tearDown);

const A = '01JB8Z6Q4M1X2Y3Z4A0000000A';
const B = '01JB8Z6Q4M1X2Y3Z4A0000000B';
const FICHE_AT = '2026-11-20T03:00:00Z';

const closing: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const close of closing.splice(0)) {
    await close();
  }
});

async function newQueue(): Promise<WriteQueue> {
  const db = openNodeCacheDb(join(tempFolder(), QUEUE_FILE));
  closing.push(() => db.close());
  await openQueue(db, copyFingerprint(TEST_SERVER_URL, TEST_TOKEN));
  return new WriteQueue(db);
}

/** The rows as the replay reads them: kind, body, in `seq` order. */
async function rows(queue: WriteQueue, itemId?: string) {
  const writes: QueuedWrite[] =
    itemId === undefined ? await queue.pending() : await queue.pendingFor(itemId);
  return writes.map((write) => [write.itemId === A ? 'A' : 'B', write.kind, write.body]);
}

describe('WriteQueue, the queuing rules (design D3)', () => {
  test('each gesture of a field writes one row with its body', async () => {
    const queue = await newQueue();
    await queue.setPinned(A, true, 1);
    await queue.setAnnotations(A, 'À relire.', 2);
    await queue.setFiling(A, { main: 3, others: [] }, 3);
    await queue.setContentType(A, 'tutorial', 4);
    await queue.setTags(A, ['go', 'java'], 5);

    expect(await rows(queue)).toEqual([
      ['A', 'pin', { is_pinned: true }],
      ['A', 'annotations', { annotations: 'À relire.' }],
      ['A', 'category', { category_id: 3, secondary_category_ids: [] }],
      ['A', 'content_type', { content_type: 'tutorial' }],
      ['A', 'tags', { tags: ['go', 'java'] }],
    ]);
    const [pin] = await queue.pending();
    expect(pin).toMatchObject({ itemId: A, writtenMs: 1, acceptedMs: null, analyzedAt: null });
  });

  test('a replacement moves the row to the end, with its new value', async () => {
    const queue = await newQueue();
    await queue.setFiling(A, { main: 3, others: [] }, 1);
    await queue.setPinned(A, true, 2);
    await queue.setFiling(A, { main: 5, others: [] }, 3);

    expect(await rows(queue)).toEqual([
      ['A', 'pin', { is_pinned: true }],
      ['A', 'category', { category_id: 5, secondary_category_ids: [] }],
    ]);
    const writes = await queue.pending();
    expect(writes[1]?.seq).toBeGreaterThan(writes[0]?.seq ?? Infinity);
    expect(writes[1]?.writtenMs).toBe(3);
  });

  test('À trier is the category null', async () => {
    const queue = await newQueue();
    await queue.setFiling(A, { main: null, others: [] }, 1);

    expect(await rows(queue)).toEqual([
      ['A', 'category', { category_id: null, secondary_category_ids: [] }],
    ]);
  });

  test('the other categories go with the main one, in their order', async () => {
    const queue = await newQueue();
    await queue.setFiling(A, { main: 3, others: [8, 5] }, 1);

    expect(await rows(queue)).toEqual([
      ['A', 'category', { category_id: 3, secondary_category_ids: [8, 5] }],
    ]);
  });

  test('Lu then a position are merged into one reading row', async () => {
    const queue = await newQueue();
    await queue.forceReadStatus(A, 'read', 1);
    await queue.recordPosition(A, 0.3, FICHE_AT, 2);

    expect(await rows(queue)).toEqual([
      ['A', 'reading', { read_status: 'read', read_progress: 0.3 }],
    ]);
    expect((await queue.pending())[0]).toMatchObject({ analyzedAt: FICHE_AT, writtenMs: 2 });
  });

  test('a position replaces the position before it', async () => {
    const queue = await newQueue();
    await queue.recordPosition(A, 0.2, FICHE_AT, 1);
    await queue.recordPosition(A, 0.6, FICHE_AT, 2);

    expect(await rows(queue)).toEqual([['A', 'reading', { read_progress: 0.6 }]]);
  });

  test('Non lu deletes the reading and unread rows before it', async () => {
    const queue = await newQueue();
    await queue.recordPosition(A, 0.6, FICHE_AT, 1);
    await queue.forceReadStatus(A, 'read', 2);
    await queue.forceReadStatus(A, 'to_read', 3);

    expect(await rows(queue)).toEqual([['A', 'unread', { read_status: 'to_read' }]]);
  });

  test('a position after Non lu is a second row', async () => {
    const queue = await newQueue();
    await queue.forceReadStatus(A, 'to_read', 1);
    await queue.recordPosition(A, 0, FICHE_AT, 2);

    expect(await rows(queue)).toEqual([
      ['A', 'unread', { read_status: 'to_read' }],
      ['A', 'reading', { read_progress: 0 }],
    ]);
  });

  test.each([
    ['taken out', 'read'],
    ['marked as unread', 'to_read'],
  ] as const)('a place given back replaces every reading row: %s', async (_, status) => {
    const queue = await newQueue();
    await queue.recordPosition(A, 0.45, FICHE_AT, 1);
    await queue.setPinned(A, true, 2);
    await queue.recordPosition(B, 0.2, FICHE_AT, 3);
    await queue.forceReadStatus(A, status, 4);

    await queue.restorePlace(A, { progress: 0.45, analyzedAt: FICHE_AT }, 5);

    expect(await rows(queue)).toEqual([
      ['A', 'pin', { is_pinned: true }],
      ['B', 'reading', { read_progress: 0.2 }],
      ['A', 'unread', { read_status: 'to_read' }],
      ['A', 'reading', { read_progress: 0.45 }],
    ]);
    expect((await queue.pendingFor(A)).slice(1)).toMatchObject([
      { analyzedAt: null, writtenMs: 5, acceptedMs: null },
      { analyzedAt: FICHE_AT, writtenMs: 5, acceptedMs: null },
    ]);
  });

  test('a place is given back in one transaction, or not at all', async () => {
    const inner = openNodeCacheDb(join(tempFolder(), QUEUE_FILE));
    closing.push(() => inner.close());
    await openQueue(inner, copyFingerprint(TEST_SERVER_URL, TEST_TOKEN));
    await new WriteQueue(inner).forceReadStatus(A, 'read', 1);
    // The phone has no room left for the second row.
    let inserts = 0;
    const full: CacheDb = {
      ...inner,
      write: (task) =>
        inner.write((tx) =>
          task({
            ...tx,
            run: async (sql, params) => {
              if (sql.startsWith('INSERT') && ++inserts === 2) {
                throw new Error('Injected failure');
              }
              await tx.run(sql, params);
            },
          }),
        ),
    };
    const queue = new WriteQueue(full);

    await expect(
      queue.restorePlace(A, { progress: 0.45, analyzedAt: FICHE_AT }, 2),
    ).rejects.toThrow('Injected failure');

    expect(await rows(queue)).toEqual([['A', 'reading', { read_status: 'read' }]]);
  });

  test('a fiche opened to read starts at 0', async () => {
    const queue = await newQueue();
    await queue.startReading(A, FICHE_AT, 1);
    await queue.forceReadStatus(B, 'to_read', 2);
    await queue.startReading(B, FICHE_AT, 3);

    expect(await rows(queue)).toEqual([
      ['A', 'reading', { read_progress: 0 }],
      ['B', 'unread', { read_status: 'to_read' }],
      ['B', 'reading', { read_progress: 0 }],
    ]);
  });

  test('A fiche opened again does not take back what the queue says of its reading', async () => {
    const queue = await newQueue();
    await queue.recordPosition(A, 0.6, FICHE_AT, 1);
    await queue.forceReadStatus(B, 'read', 2);

    await queue.startReading(A, FICHE_AT, 3);
    await queue.startReading(B, FICHE_AT, 4);

    expect(await rows(queue)).toEqual([
      ['A', 'reading', { read_progress: 0.6 }],
      ['B', 'reading', { read_status: 'read' }],
    ]);
  });

  test('A position on a fiche replaced since does not count for the new one', async () => {
    const queue = await newQueue();
    await queue.recordPosition(A, 0.6, '2026-11-01T03:00:00Z', 1);

    await queue.startReading(A, FICHE_AT, 2);

    expect(await rows(queue)).toEqual([['A', 'reading', { read_progress: 0 }]]);
    expect((await queue.pending())[0]).toMatchObject({ analyzedAt: FICHE_AT });
  });

  test('dropPositions keeps a forced Lu and deletes a position alone', async () => {
    const queue = await newQueue();
    await queue.forceReadStatus(A, 'read', 1);
    await queue.recordPosition(A, 0.3, FICHE_AT, 2);
    await queue.recordPosition(B, 0.4, FICHE_AT, 3);
    await queue.setPinned(B, true, 4);

    await queue.dropPositions(A);
    await queue.dropPositions(B);

    expect(await rows(queue)).toEqual([
      ['A', 'reading', { read_status: 'read' }],
      ['B', 'pin', { is_pinned: true }],
    ]);
    expect((await queue.pendingFor(A))[0]?.analyzedAt).toBeNull();
  });

  test('accept marks a row accepted, still in the queue but no longer pending', async () => {
    const queue = await newQueue();
    await queue.setPinned(A, true, 1);
    await queue.setAnnotations(A, 'Note.', 2);
    const [pin] = await queue.pending();

    await queue.accept(pin?.seq ?? -1, 10);

    expect((await queue.pending()).map((write) => [write.kind, write.acceptedMs])).toEqual([
      ['pin', 10],
      ['annotations', null],
    ]);
    expect(await queue.pendingCount(A)).toBe(1);
  });

  test('a new change of an accepted row makes it pending again', async () => {
    const queue = await newQueue();
    await queue.forceReadStatus(A, 'read', 1);
    const [read] = await queue.pending();
    await queue.accept(read?.seq ?? -1, 5);

    await queue.recordPosition(A, 0.5, FICHE_AT, 6);

    expect(await queue.pending()).toEqual([
      expect.objectContaining({
        kind: 'reading',
        body: { read_status: 'read', read_progress: 0.5 },
        acceptedMs: null,
      }),
    ]);
  });

  test('dropAccepted removes the rows accepted before a date and answers their items', async () => {
    const queue = await newQueue();
    await queue.setPinned(A, true, 1);
    await queue.setPinned(B, true, 2);
    await queue.setAnnotations(B, 'Note.', 3);
    const [pinA, pinB] = await queue.pending();
    await queue.accept(pinA?.seq ?? -1, 10);
    await queue.accept(pinB?.seq ?? -1, 20);

    expect(await queue.dropAccepted(20)).toEqual([A]);
    expect(await rows(queue)).toEqual([
      ['B', 'pin', { is_pinned: true }],
      ['B', 'annotations', { annotations: 'Note.' }],
    ]);
    expect(await queue.dropAccepted(21)).toEqual([B]);
    expect(await rows(queue)).toEqual([['B', 'annotations', { annotations: 'Note.' }]]);
  });

  test('annotations are trimmed at their edges, a blank text clears them', async () => {
    const queue = await newQueue();
    await queue.setAnnotations(A, '\n  À relire avant la migration. \n', 1);
    await queue.setAnnotations(B, ' \n\t ', 2);

    expect(await rows(queue)).toEqual([
      ['A', 'annotations', { annotations: 'À relire avant la migration.' }],
      ['B', 'annotations', { annotations: null }],
    ]);
  });

  test('drop, dropItem and the queued items', async () => {
    const queue = await newQueue();
    await queue.setPinned(A, true, 1);
    await queue.setAnnotations(A, 'Note.', 2);
    await queue.setPinned(B, false, 3);
    expect(await queue.queuedItemIds()).toEqual([A, B]);

    const [pinA] = await queue.pending();
    await queue.drop(pinA?.seq ?? -1);
    await queue.dropItem(B);

    expect(await rows(queue)).toEqual([['A', 'annotations', { annotations: 'Note.' }]]);
    expect(await queue.queuedItemIds()).toEqual([A]);
  });
});
