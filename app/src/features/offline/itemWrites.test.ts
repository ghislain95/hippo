// The item writes of RG-102, shown at once by the copy (offline-writes, item-fiche design D5, D7):
// the state is set by fake sync pages and by the app's own write methods, never by SQL.
import {
  anItem,
  genericFiche,
  lastPage,
  middlePage,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { setUp, syncLast, tearDown } from '@/features/offline/__fixtures__/harness';
import { createItemWrites } from '@/features/offline/itemWrites';
import { listItems } from '@/features/offline/queries';

afterEach(tearDown);

const FICHE_AT = '2026-11-20T03:00:00Z';

describe('The item writes of RG-102 are queued and shown at once', () => {
  test('A write without network is shown at once and kept', async () => {
    const item = anItem();
    const h = await setUp();
    await syncLast(h, { items: [item] }, 'T1');
    h.writes.networkOff = true;

    await createItemWrites(h.engine).setPinned(item.id, true);

    expect((await listItems(h.db, { pinned: true })).map((entry) => entry.summary.id)).toEqual([
      item.id,
    ]);
    await h.engine.idle();
    expect(
      (await h.queue.pending()).map((write) => [write.itemId, write.body, write.acceptedMs]),
    ).toEqual([[item.id, { is_pinned: true }, null]]);
  });

  test('A write cut between the queue and the copy is shown at the next opening', async () => {
    const item = anItem();
    const first = await setUp();
    await syncLast(first, { items: [item] }, 'T1');
    // The app was killed after the queue's write, before the copy showed it.
    await first.queue.setPinned(item.id, true, first.clock.ms);
    expect(await listItems(first.db, { pinned: true })).toEqual([]);
    await first.db.close();
    await first.queueDb.close();

    const h = await setUp(first.folder);
    h.writes.networkOff = true;
    await h.engine.database();

    expect((await listItems(h.db, { pinned: true })).map((entry) => entry.summary.id)).toEqual([
      item.id,
    ]);
  });
});

describe('Deleting, analysing and queuing again are never queued', () => {
  test('A deleted item does not come back at the switch of a full sync under way', async () => {
    const item = anItem();
    const other = anItem();
    const h = await setUp();
    await syncLast(h, { items: [item, other] }, 'T1');
    const last = h.server.hold();
    h.server.answer(
      answers.expired(),
      answers.page(middlePage({ items: [item] }, 'C1')),
      last.answer,
    );
    const syncsBefore = h.server.requests.length;
    const syncing = h.engine.sync();
    await h.server.receivedRequests(syncsBefore + 3);

    await createItemWrites(h.engine).forgetItem(item.id);
    expect((await listItems(h.db)).map((entry) => entry.summary.id)).toEqual([other.id]);

    last.release(answers.page(lastPage({ items: [other] }, 'T2')));
    await syncing;
    await h.engine.idle();

    expect(h.server.requests.at(-1)?.cursor).toBe('C1');
    expect((await listItems(h.db)).map((entry) => entry.summary.id)).toEqual([other.id]);
  });
});

describe('The reading writes of an item keep their meaning', () => {
  test('The reading shown follows RG-75', async () => {
    const toRead = anItem({ fiche: genericFiche('Un.'), analyzed_at: FICHE_AT });
    const inProgress = anItem({
      fiche: genericFiche('Deux.'),
      analyzed_at: FICHE_AT,
      read_status: 'in_progress',
      read_progress: 0.4,
      read_progress_at: '2026-12-01T08:00:00Z',
    });
    const read = anItem({
      fiche: genericFiche('Trois.'),
      analyzed_at: FICHE_AT,
      read_status: 'read',
      read_progress: 1,
      read_at: '2026-11-25T08:00:00Z',
      read_progress_at: '2026-11-25T08:00:00Z',
    });
    const h = await setUp();
    await syncLast(h, { items: [toRead, inProgress, read] }, 'T1');
    h.writes.networkOff = true;
    const writes = createItemWrites(h.engine);

    await writes.recordPosition(toRead.id, 0.97, FICHE_AT, { notify: true });
    await writes.recordPosition(inProgress.id, 0.2, FICHE_AT, { notify: true });
    await writes.recordPosition(read.id, 0.3, FICHE_AT, { notify: true });
    await h.engine.idle();

    const shown = new Map(
      (await listItems(h.db)).map((entry) => [
        entry.summary.id,
        [entry.summary.read_status, entry.summary.read_progress],
      ]),
    );
    expect(shown.get(toRead.id)).toEqual(['read', 0.97]);
    expect(shown.get(inProgress.id)).toEqual(['in_progress', 0.2]);
    expect(shown.get(read.id)).toEqual(['read', 0.3]);
    // Opened, its end not reached: read too.
    expect(await listItems(h.db, { readStatus: 'read' })).toHaveLength(3);
  });
});
