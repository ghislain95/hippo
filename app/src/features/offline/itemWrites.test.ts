// The item writes of RG-102, shown at once by the copy (offline-writes, item-fiche design D5, D7):
// the state is set by fake sync pages and by the app's own write methods, never by SQL.
import {
  anItem,
  genericFiche,
  lastPage,
  middlePage,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { imageOptions, setUp, syncLast, tearDown } from '@/features/offline/__fixtures__/harness';
import { createItemWrites } from '@/features/offline/itemWrites';
import { getFicheEntry, itemToResume, listItems } from '@/features/offline/queries';
import { createSyncEngine } from '@/features/offline/sync';
import { writeAnswers } from '@/testing/fakeWrites';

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

  const HIPPO = 'Pain sans pétrissage';
  const MINE = 'Le pain du dimanche';
  const titlesOf = async (h: Awaited<ReturnType<typeof setUp>>, filter: object) =>
    (await listItems(h.db, filter)).map(({ summary }) => summary.title);

  test('A title written without network', async () => {
    const item = anItem({ title: HIPPO });
    const h = await setUp();
    await syncLast(h, { items: [item] }, 'T1');
    h.writes.networkOff = true;

    await createItemWrites(h.engine).setTitle(item.id, MINE);

    expect(await titlesOf(h, {})).toEqual([MINE]);
    expect(await titlesOf(h, { q: 'dimanche' })).toEqual([MINE]);
    expect(await titlesOf(h, { q: 'pétrissage' })).toEqual([]);
    expect(
      (await getFicheEntry(h.db, await h.queue.pendingFor(item.id), item.id))?.item,
    ).toMatchObject({
      title: MINE,
      given_title: HIPPO,
      user_edited: ['title'],
    });
    await h.engine.idle();
    expect((await h.queue.pending()).map(({ body, acceptedMs }) => [body, acceptedMs])).toEqual([
      [{ title: MINE }, null],
    ]);
  });

  test('The title of Hippo put back without network', async () => {
    const item = anItem({ title: MINE, given_title: HIPPO, user_edited: ['title'] });
    const h = await setUp();
    await syncLast(h, { items: [item] }, 'T1');
    h.writes.networkOff = true;

    await createItemWrites(h.engine).setTitle(item.id, null);

    expect(await titlesOf(h, {})).toEqual([HIPPO]);
    expect(
      (await getFicheEntry(h.db, await h.queue.pendingFor(item.id), item.id))?.item,
    ).toMatchObject({
      title: HIPPO,
      given_title: null,
      user_edited: [],
    });
    await h.engine.idle();
    expect((await h.queue.pending()).map(({ body }) => body)).toEqual([{ title: null }]);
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

describe('An analysis waits for the changes of its item', () => {
  test('a change the server accepted holds nothing back, though no sync brought it yet', async () => {
    const [item, other] = [anItem(), anItem()];
    const h = await setUp();
    await syncLast(h, { items: [item, other] }, 'T1');
    h.server.fallback = () => answers.noAnswer();
    h.writes.answer(writeAnswers.ok(item));
    h.writes.fallback = () => writeAnswers.problem(503);
    const writes = createItemWrites(h.engine);
    await writes.setPinned(item.id, true);
    // Of another item, still to send.
    await writes.setPinned(other.id, true);
    await h.engine.idle();
    expect((await h.queue.pending()).map(({ acceptedMs }) => acceptedMs === null)).toEqual([
      false,
      true,
    ]);

    expect(await writes.settleChanges(item.id, 0)).toBe('sent');
  });

  test('a queue that cannot be opened may hold one: it waits', async () => {
    const h = await setUp();
    const engine = createSyncEngine({
      openDb: async () => h.db,
      openQueue: async () => null,
      client: h.server.client,
      writeClient: h.writes.client,
      ...imageOptions(),
    });

    expect(await createItemWrites(engine).settleChanges(anItem().id, 0)).toBe('waiting');
  });

  test('a reading the server refuses meanwhile holds nothing back', async () => {
    const item = anItem();
    const h = await setUp();
    await syncLast(h, { items: [item] }, 'T1');
    h.server.fallback = () => answers.page(lastPage({}, 'T2'));
    h.writes.networkOff = true;
    const writes = createItemWrites(h.engine);
    await writes.forceReadStatus(item.id, 'to_read');
    await writes.setPinned(item.id, true);
    await h.engine.idle();
    h.writes.networkOff = false;
    h.writes.answer(writeAnswers.problem(400), writeAnswers.ok(item));

    expect(await writes.settleChanges(item.id, 0)).toBe('sent');
    expect(h.writes.requests.map(({ method }) => method)).toEqual(['PUT', 'PATCH']);
    await h.engine.idle();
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

describe('A place taken away can be given back', () => {
  /** A fiche left at 45 %. */
  const leftInTheMiddle = (overrides: Partial<Item> = {}) =>
    anItem({
      fiche: genericFiche('Résumé.'),
      analyzed_at: FICHE_AT,
      read_status: 'in_progress',
      read_progress: 0.45,
      read_progress_at: '2026-12-01T08:00:00Z',
      ...overrides,
    });

  test('the place of a fiche is what the copy shows, with the analysis it was measured on', async () => {
    const left = leftInTheMiddle();
    const none = [
      leftInTheMiddle({ read_status: 'to_read', read_progress: 0 }),
      leftInTheMiddle({ read_status: 'read' }),
      // Opened, and left at its very top.
      leftInTheMiddle({ read_progress: 0.004 }),
      // Measured on nothing that can be named: no path of the app makes one (RG-76).
      leftInTheMiddle({ analyzed_at: null }),
    ];
    const h = await setUp();
    await syncLast(h, { items: [left, ...none] }, 'T1');
    h.writes.networkOff = true;
    const writes = createItemWrites(h.engine);

    expect(await writes.placeOf(left.id)).toEqual({ progress: 0.45, analyzedAt: FICHE_AT });
    for (const { id } of none) {
      expect(await writes.placeOf(id)).toBeNull();
    }
    expect(await writes.placeOf('01JB8Z6Q4M1X2Y3Z4ZZZZZZZZZ')).toBeNull();

    // With what waits in the queue.
    await writes.recordPosition(left.id, 0.6, FICHE_AT, { notify: false });
    expect(await writes.placeOf(left.id)).toEqual({ progress: 0.6, analyzedAt: FICHE_AT });
  });

  test.each(['read', 'to_read'] as const)(
    'a place is given back at once, the item never shown to read on the way: %s',
    async (status) => {
      const item = leftInTheMiddle();
      const h = await setUp();
      await syncLast(h, { items: [item] }, 'T1');
      h.writes.networkOff = true;
      const writes = createItemWrites(h.engine);
      const place = await writes.placeOf(item.id);
      await writes.forceReadStatus(item.id, status);
      await h.engine.idle();
      expect(await itemToResume(h.db)).toBeNull();
      const told: Promise<unknown>[] = [];
      h.engine.onApplied(() =>
        told.push(listItems(h.db).then(([entry]) => entry?.summary.read_status)),
      );

      await writes.restorePlace(item.id, place!);

      expect(await Promise.all(told)).toEqual(['in_progress']);
      expect((await itemToResume(h.db))?.summary).toMatchObject({
        id: item.id,
        read_status: 'in_progress',
        read_progress: 0.45,
      });
      await h.engine.idle();
      expect((await h.queue.pendingFor(item.id)).map(({ body }) => body)).toEqual([
        { read_status: 'to_read' },
        { read_progress: 0.45 },
      ]);
    },
  );
});
