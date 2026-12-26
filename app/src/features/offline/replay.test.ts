// The replay of the queue (offline-writes, item-fiche design D6): a real copy and queue on
// node:sqlite, the syncs answered by FakeSyncServer, the writes by FakeWrites; the state is set by
// fake sync pages and by the app's own write methods, never by SQL.
import {
  aCategory,
  anItem,
  aTag,
  genericFiche,
  lastPage,
  type Item,
  type PageContent,
} from '@/features/offline/__fixtures__/builders';
import { answers, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import {
  setUp,
  syncLast,
  tearDown,
  writtenByAnOlderApp,
  type Harness,
} from '@/features/offline/__fixtures__/harness';
import { createItemWrites, type ItemWrites } from '@/features/offline/itemWrites';
import { getFicheEntry, getItem, itemToResume, listItems } from '@/features/offline/queries';
import type { Refusal } from '@/features/offline/replay';
import { captureConsole } from '@/testing/captureConsole';
import { writeAnswers } from '@/testing/fakeWrites';
import { readingServer } from '@/testing/readingServer';

afterEach(async () => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  await tearDown();
});

const FICHE_AT = '2026-11-20T03:00:00Z';
const NEW_FICHE_AT = '2026-12-02T03:00:00Z';
const DEV = aCategory(1, 'Dev');
const CUISINE = aCategory(5, 'Cuisine');
const KUBERNETES = aCategory(9, 'Kubernetes');

type Offline = Harness & { itemWrites: ItemWrites; refusals: Refusal[][] };

/**
 * A copy synced once with `content`, its writes without network; the later syncs answer `after`
 * (an empty last page by default), the writes `200` once the network is back.
 */
async function offlineCopyWith(content: PageContent, after: PageContent = {}): Promise<Offline> {
  const h = await setUp();
  await syncLast(h, content, 'T1');
  h.writes.networkOff = true;
  h.writes.fallback = () => writeAnswers.ok({});
  h.server.fallback = () => answers.page(lastPage(after, 'T2'));
  const refusals: Refusal[][] = [];
  h.engine.onRefusals((run) => refusals.push(run));
  return { ...h, itemWrites: createItemWrites(h.engine), refusals };
}

/**
 * The replays the offline writes asked have ended; then the network is back and a sync succeeds;
 * resolves once the engine rests.
 */
async function backOnline(h: Harness): Promise<void> {
  await h.engine.idle();
  h.writes.networkOff = false;
  await h.engine.sync();
  await h.engine.idle();
}

const bodies = (h: Harness) => h.writes.requests.map((request) => request.body);
const progressBodies = (h: Harness) =>
  h.writes.requests.filter((r) => r.path.endsWith('/progress')).map((r) => r.body);

describe('The item writes of RG-102 are queued and shown at once', () => {
  test('The queue outlives the app', async () => {
    const item = anItem();
    const first = await offlineCopyWith({ items: [item] });
    await first.itemWrites.setPinned(item.id, true);
    await first.engine.idle();
    expect(first.writes.requests).toEqual([]);
    await first.db.close();
    await first.queueDb.close();

    const h = await setUp(first.folder);
    h.writes.fallback = () => writeAnswers.ok({});
    h.server.fallback = () => answers.page(lastPage({}, 'T3'));
    await h.engine.sync();
    await h.engine.idle();

    expect(h.writes.requests.map((r) => [r.method, r.path, r.body])).toEqual([
      ['PATCH', `/api/items/${item.id}`, { is_pinned: true }],
    ]);
  });
});

describe('Each field is sent alone, the last write of a field winning', () => {
  test('Two fields are sent as two requests', async () => {
    const item = anItem();
    const h = await offlineCopyWith({ items: [item] });
    await h.itemWrites.setPinned(item.id, true);
    await h.itemWrites.setAnnotations(item.id, 'À relire.');

    await backOnline(h);

    expect(h.writes.requests.map((r) => [r.method, r.path, r.body])).toEqual([
      ['PATCH', `/api/items/${item.id}`, { is_pinned: true }],
      ['PATCH', `/api/items/${item.id}`, { annotations: 'À relire.' }],
    ]);
  });

  test('For one field the last write wins', async () => {
    const item = anItem();
    const h = await offlineCopyWith({ items: [item] });
    await h.itemWrites.setPinned(item.id, true);
    await h.itemWrites.setPinned(item.id, false);
    await h.itemWrites.setPinned(item.id, true);

    await backOnline(h);

    expect(bodies(h)).toEqual([{ is_pinned: true }]);
  });

  test('The main category and the others are one write', async () => {
    const item = anItem({ category_id: 2 });
    const h = await offlineCopyWith({
      items: [item],
      categories: [aCategory(2, 'IA'), aCategory(4, 'Infra'), DEV, CUISINE],
    });
    await h.itemWrites.setFiling(item.id, { main: 1, others: [] });
    await h.itemWrites.setFiling(item.id, { main: 1, others: [4] });
    await h.itemWrites.setFiling(item.id, { main: 5, others: [] });

    await backOnline(h);

    expect(bodies(h)).toEqual([{ category_id: 5, secondary_category_ids: [] }]);
  });

  test('A note is sent with the one it was written from', async () => {
    const item = anItem({ user_note: 'A' });
    const h = await offlineCopyWith({ items: [item] });
    const shown = async () =>
      (await getFicheEntry(h.db, await h.queue.pendingFor(item.id), item.id))?.item.user_note;
    await h.itemWrites.setUserNote(item.id, { text: 'B', from: 'A' });
    expect(await shown()).toBe('B');
    await h.itemWrites.setUserNote(item.id, { text: 'C', from: 'B' });
    expect(await shown()).toBe('C');

    await backOnline(h);

    expect(h.writes.requests.map((r) => [r.method, r.path, r.body])).toEqual([
      ['PATCH', `/api/items/${item.id}`, { user_note: 'C', user_note_bases: ['A', 'B'] }],
    ]);
  });

  // The server may have applied the former one: only it can tell what the new one replaces.
  test.each<[string, string | null, string, unknown]>([
    ['another', 'A', 'C', { user_note: 'C', user_note_bases: ['A', 'B'] }],
    ['a first note, another', null, 'C', { user_note: 'C', user_note_bases: [null, 'B'] }],
    ['a first note, cleared', null, '', { user_note: null, user_note_bases: [null, 'B'] }],
  ])(
    'A note changed while the former one leaves keeps both: %s',
    async (_what, first, second, expected) => {
      const item = anItem({ user_note: first });
      const h = await offlineCopyWith({ items: [item] });
      h.writes.networkOff = false;
      const held = h.writes.hold();
      h.writes.answer(held.answer);
      await h.itemWrites.setUserNote(item.id, { text: 'B', from: first });
      await h.writes.receivedRequests(1);

      await h.itemWrites.setUserNote(item.id, { text: second, from: 'B' });
      held.release(writeAnswers.ok({ ...item, user_note: 'B' }));
      await h.engine.idle();

      expect(bodies(h)).toEqual([{ user_note: 'B', user_note_bases: [first] }, expected]);
      expect((await h.queue.pending()).filter(({ acceptedMs }) => acceptedMs === null)).toEqual([]);
    },
  );

  test('a note changed after the answer to the former one was lost keeps both', async () => {
    const item = anItem({ user_note: 'A' });
    const h = await offlineCopyWith({ items: [item] });
    h.writes.networkOff = false;
    h.writes.answer(writeAnswers.noAnswer());
    await h.itemWrites.setUserNote(item.id, { text: 'B', from: 'A' });
    await h.engine.idle();
    h.writes.requests.length = 0;

    await h.itemWrites.setUserNote(item.id, { text: 'C', from: 'B' });
    await backOnline(h);

    expect(bodies(h)).toEqual([{ user_note: 'C', user_note_bases: ['A', 'B'] }]);
  });

  test('A long note written many times without network still leaves', async () => {
    const long = (mark: number) => `${mark} `.padEnd(50_000, 'é');
    const item = anItem({ user_note: long(0) });
    const h = await offlineCopyWith({ items: [item] });
    // As the server does with a body over 1 MiB.
    h.writes.fallback = ({ body }) =>
      new TextEncoder().encode(JSON.stringify(body)).length > 1_048_576
        ? writeAnswers.problem(413)
        : writeAnswers.ok({});
    for (let mark = 1; mark <= 20; mark += 1) {
      const change = { text: long(mark), from: long(mark - 1) };
      await h.itemWrites.setUserNote(item.id, change);
    }

    await backOnline(h);

    expect(h.refusals).toEqual([]);
    expect(bodies(h)).toEqual([
      { user_note: long(20), user_note_bases: [0, 17, 18, 19].map(long) },
    ]);
  });

  test('a write of an older app, the main category alone, still leaves as it was made', async () => {
    const item = anItem({ category_id: 1 });
    const h = await offlineCopyWith({ items: [item], categories: [DEV, CUISINE] });
    await writtenByAnOlderApp(h, item.id, { category_id: 5 });

    await backOnline(h);

    expect(bodies(h)).toEqual([{ category_id: 5 }]);
    expect(await h.queue.pending()).toEqual([]);
  });
});

describe('The writes are replayed in the order they were made', () => {
  test('Writes are replayed in their order', async () => {
    const item = anItem({ category_id: 1 });
    const h = await offlineCopyWith({ items: [item], categories: [DEV, CUISINE, KUBERNETES] });
    await h.itemWrites.setFiling(item.id, { main: 5, others: [] });
    await h.itemWrites.setPinned(item.id, true);
    await h.itemWrites.setFiling(item.id, { main: 9, others: [] });

    await backOnline(h);

    expect(bodies(h)).toEqual([
      { is_pinned: true },
      { category_id: 9, secondary_category_ids: [] },
    ]);
  });
});

describe('The reading writes of an item keep their meaning', () => {
  const withFiche = (overrides: Partial<Item> = {}) =>
    anItem({ fiche: genericFiche('Résumé.'), analyzed_at: FICHE_AT, ...overrides });

  test('A position after Lu is sent with it', async () => {
    const item = withFiche();
    const h = await offlineCopyWith({ items: [item] });
    await h.itemWrites.forceReadStatus(item.id, 'read');
    await h.itemWrites.recordPosition(item.id, 0.3, FICHE_AT, { notify: true });

    await backOnline(h);

    expect(progressBodies(h)).toEqual([{ read_status: 'read', read_progress: 0.3 }]);
  });

  test('A position after Non lu is sent after it', async () => {
    const item = withFiche({ read_status: 'read', read_progress: 1, read_at: FICHE_AT });
    const h = await offlineCopyWith({ items: [item] });
    await h.itemWrites.forceReadStatus(item.id, 'to_read');
    await h.itemWrites.recordPosition(item.id, 0, FICHE_AT, { notify: true });

    await backOnline(h);

    expect(progressBodies(h)).toEqual([{ read_status: 'to_read' }, { read_progress: 0 }]);
  });

  test('Non lu replaces the reading writes before it', async () => {
    const item = withFiche();
    const h = await offlineCopyWith({ items: [item] });
    await h.itemWrites.recordPosition(item.id, 0.6, FICHE_AT, { notify: true });
    await h.itemWrites.forceReadStatus(item.id, 'read');
    await h.itemWrites.forceReadStatus(item.id, 'to_read');

    await backOnline(h);

    expect(progressBodies(h)).toEqual([{ read_status: 'to_read' }]);
  });
});

describe('The replay runs after a sync and after each write', () => {
  test('A write with network is sent at once', async () => {
    const item = anItem();
    const h = await offlineCopyWith({ items: [item] });
    h.writes.networkOff = false;
    const syncsBefore = h.server.requests.length;

    await h.itemWrites.setPinned(item.id, true);
    await h.writes.receivedRequests(1);
    const syncsAtTheWrite = h.server.requests.length;
    await h.engine.idle();

    expect(bodies(h)).toEqual([{ is_pinned: true }]);
    expect(syncsAtTheWrite).toBe(syncsBefore);
    expect(h.server.requests.length).toBe(syncsBefore + 1);
  });

  test('A write made during a sync is sent after it', async () => {
    const item = anItem();
    // The sync after the write's answer brings it.
    const h = await offlineCopyWith({ items: [item] }, { items: [{ ...item, is_pinned: true }] });
    h.writes.networkOff = false;
    const page = h.server.hold();
    h.server.answer(page.answer);
    const syncsBefore = h.server.requests.length;
    const syncing = h.engine.sync();
    await h.server.receivedRequests(syncsBefore + 1);

    await h.itemWrites.setPinned(item.id, true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(h.writes.requests).toEqual([]);

    page.release(answers.page(lastPage({ items: [item] }, 'T2')));
    await syncing;
    await h.engine.idle();

    expect(bodies(h)).toEqual([{ is_pinned: true }]);
    expect((await listItems(h.db, { pinned: true })).map((e) => e.summary.id)).toEqual([item.id]);
  });

  test('Nothing pending sends nothing', async () => {
    const h = await offlineCopyWith({ items: [anItem()] });
    h.writes.networkOff = false;
    const syncsBefore = h.server.requests.length;

    await h.engine.sync();
    await h.engine.idle();

    expect(h.writes.requests).toEqual([]);
    expect(h.server.requests.length).toBe(syncsBefore + 1);
  });
});

describe('An accepted write stays shown until the sync after it', () => {
  test('An accepted write stays shown until the next sync brings it', async () => {
    const item = anItem();
    const h = await offlineCopyWith({ items: [item] });
    h.writes.networkOff = false;
    const pinned = async () => (await listItems(h.db, { pinned: true })).map((e) => e.summary.id);
    const write = h.writes.hold();
    h.writes.answer(write.answer);

    await h.itemWrites.setPinned(item.id, true);
    await h.writes.receivedRequests(1);
    expect(await pinned()).toEqual([item.id]);

    // A sync starts before the answer and brings the item as it was.
    const before = h.server.hold();
    const after = h.server.hold();
    h.server.answer(before.answer, after.answer);
    const syncsBefore = h.server.requests.length;
    const syncing = h.engine.sync();
    await h.server.receivedRequests(syncsBefore + 1);
    write.release(writeAnswers.ok({ ...item, is_pinned: true }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await pinned()).toEqual([item.id]);

    before.release(answers.page(lastPage({ items: [item] }, 'T2')));
    await syncing;
    // The sync the replay asked after its answer starts once that one ended.
    await h.server.receivedRequests(syncsBefore + 2);
    expect(await pinned()).toEqual([item.id]);
    expect(await h.queue.pending()).toHaveLength(1);

    after.release(answers.page(lastPage({ items: [{ ...item, is_pinned: true }] }, 'T3')));
    await h.engine.idle();

    expect(await pinned()).toEqual([item.id]);
    expect(await h.queue.pending()).toEqual([]);
  });
});

describe('Each field is sent alone, the last write of a field winning (in flight)', () => {
  test('A write changed while its request is in flight stays pending and is sent again', async () => {
    const item = anItem();
    const h = await offlineCopyWith({ items: [item] });
    h.writes.networkOff = false;
    const first = h.writes.hold();
    h.writes.answer(first.answer, writeAnswers.problem(500));

    await h.itemWrites.setPinned(item.id, true);
    await h.writes.receivedRequests(1);
    await h.itemWrites.setPinned(item.id, false);
    // The sync the replay asks after the answer is held, so that the queue can be read.
    const sync = h.server.hold();
    h.server.answer(sync.answer);
    const syncsBefore = h.server.requests.length;
    first.release(writeAnswers.ok({ ...item, is_pinned: true }));
    await h.server.receivedRequests(syncsBefore + 1);

    // The answer to `true` accepted nothing: the row now holds `false`, another content.
    expect((await h.queue.pending()).map((w) => [w.body, w.acceptedMs])).toEqual([
      [{ is_pinned: false }, null],
    ]);
    expect(bodies(h)).toEqual([{ is_pinned: true }, { is_pinned: false }]);

    sync.release(answers.page(lastPage({ items: [{ ...item, is_pinned: true }] }, 'T3')));
    await h.engine.idle();

    // The next replay sent `false` again, and it was accepted then brought by a sync.
    expect(bodies(h)).toEqual([{ is_pinned: true }, { is_pinned: false }, { is_pinned: false }]);
    expect(await h.queue.pending()).toEqual([]);
  });
});

describe('A refused write is dropped and said once', () => {
  test('The writes after a refused one are still sent', async () => {
    const item = anItem({ category_id: 1 });
    const h = await offlineCopyWith(
      { items: [item], categories: [DEV, KUBERNETES] },
      { items: [{ ...item, is_pinned: true }] },
    );
    await h.itemWrites.setFiling(item.id, { main: 9, others: [] });
    await h.itemWrites.setPinned(item.id, true);
    h.writes.answer(writeAnswers.problem(400, 'urn:hippo:problem:unknown-category'));

    await backOnline(h);

    expect(bodies(h)).toEqual([
      { category_id: 9, secondary_category_ids: [] },
      { is_pinned: true },
    ]);
    expect(await h.queue.pending()).toEqual([]);
    expect((await listItems(h.db, { pinned: true })).map((e) => e.summary.id)).toEqual([item.id]);
    expect((await listItems(h.db, { categoryId: 1 })).map((e) => e.summary.id)).toEqual([item.id]);
    expect(h.refusals).toEqual([
      [{ kind: 'category', problemType: 'urn:hippo:problem:unknown-category' }],
    ]);
  });
});

describe('A write for an item deleted meanwhile is dropped silently', () => {
  test('An item deleted meanwhile drops its writes silently', async () => {
    const item = anItem();
    const h = await offlineCopyWith({ items: [item] }, { deletedItems: [item.id] });
    await h.itemWrites.setAnnotations(item.id, 'À relire.');
    h.writes.answer(writeAnswers.problem(404));

    await backOnline(h);

    expect(bodies(h)).toEqual([{ annotations: 'À relire.' }]);
    expect(await h.queue.pending()).toEqual([]);
    expect(h.refusals).toEqual([]);
  });
});

describe('Without a usable answer the writes are kept for later', () => {
  test('A server error stops the replay and keeps the writes', async () => {
    const item = anItem();
    const h = await offlineCopyWith({ items: [item] });
    await h.itemWrites.setPinned(item.id, true);
    await h.itemWrites.setAnnotations(item.id, 'À relire.');
    h.writes.answer(writeAnswers.problem(500));

    await backOnline(h);

    expect(bodies(h)).toEqual([{ is_pinned: true }]);
    expect((await h.queue.pending()).map((w) => w.acceptedMs)).toEqual([null, null]);

    // The sync the replay asks after its answers is held: the accepted rows are still there.
    const sync = h.server.hold();
    h.server.answer(sync.answer);
    const syncsBefore = h.server.requests.length;
    h.engine.requestReplay();
    await h.server.receivedRequests(syncsBefore + 1);

    expect(bodies(h)).toEqual([
      { is_pinned: true },
      { is_pinned: true },
      { annotations: 'À relire.' },
    ]);
    expect((await h.queue.pending()).map((w) => w.acceptedMs !== null)).toEqual([true, true]);
    expect(h.refusals).toEqual([]);
    sync.release(answers.page(lastPage({ items: [item] }, 'T3')));
    await h.engine.idle();
  });

  test('A server that asks to try later keeps the writes', async () => {
    const item = anItem();
    const h = await offlineCopyWith({ items: [item] });
    await h.itemWrites.setPinned(item.id, true);
    h.writes.answer(writeAnswers.problem(408), writeAnswers.problem(429));

    await backOnline(h);
    h.engine.requestReplay();
    await h.engine.idle();

    expect(h.writes.requests.map((r) => r.body)).toEqual([
      { is_pinned: true },
      { is_pinned: true },
    ]);
    expect((await h.queue.pending()).map((w) => [w.body, w.acceptedMs])).toEqual([
      [{ is_pinned: true }, null],
    ]);
    expect(h.refusals).toEqual([]);
  });

  test('A refused token keeps every write', async () => {
    const item = anItem();
    const h = await offlineCopyWith({ items: [item] });
    await h.itemWrites.setPinned(item.id, true);
    h.writes.answer(writeAnswers.problem(401));

    await backOnline(h);

    expect(bodies(h)).toEqual([{ is_pinned: true }]);
    expect((await h.queue.pending()).map((w) => [w.body, w.acceptedMs])).toEqual([
      [{ is_pinned: true }, null],
    ]);
    expect(h.refusals).toEqual([]);
  });

  test('A write without answer is kept', async () => {
    const item = anItem();
    const h = await offlineCopyWith({ items: [item] });
    await h.itemWrites.setPinned(item.id, true);
    await h.engine.idle();
    h.writes.networkOff = false;
    h.writes.answer(writeAnswers.never());
    jest.useFakeTimers();

    h.engine.requestReplay();
    await jest.advanceTimersByTimeAsync(14_000);
    expect(h.writes.requests.map((r) => r.aborted)).toEqual([false]);
    await jest.advanceTimersByTimeAsync(1_000);
    jest.useRealTimers();
    await h.engine.idle();

    expect(h.writes.requests.map((r) => r.aborted)).toEqual([true]);
    expect((await h.queue.pending()).map((w) => [w.body, w.acceptedMs])).toEqual([
      [{ is_pinned: true }, null],
    ]);
  });
});

describe('A position measured on a fiche replaced meanwhile is dropped', () => {
  test('A position on a replaced fiche is dropped silently', async () => {
    const item = anItem({ fiche: genericFiche('Avant.'), analyzed_at: FICHE_AT });
    const h = await offlineCopyWith(
      { items: [item] },
      { items: [{ ...item, fiche: genericFiche('Après.'), analyzed_at: NEW_FICHE_AT }] },
    );
    await h.itemWrites.recordPosition(item.id, 0.6, FICHE_AT, { notify: true });

    await backOnline(h);

    expect(progressBodies(h)).toEqual([]);
    expect(h.refusals).toEqual([]);
    expect(await h.queue.pending()).toEqual([]);
    expect((await listItems(h.db))[0]?.summary).toMatchObject({
      read_status: 'to_read',
      read_progress: 0,
    });
  });

  test('A forced Lu keeps its status when its position is dropped', async () => {
    const item = anItem({ fiche: genericFiche('Avant.'), analyzed_at: FICHE_AT });
    const h = await offlineCopyWith(
      { items: [item] },
      { items: [{ ...item, fiche: genericFiche('Après.'), analyzed_at: NEW_FICHE_AT }] },
    );
    await h.itemWrites.forceReadStatus(item.id, 'read');
    await h.itemWrites.recordPosition(item.id, 0.3, FICHE_AT, { notify: true });

    await backOnline(h);

    expect(progressBodies(h)).toEqual([{ read_status: 'read' }]);
  });
});

describe('« Annuler » gives back the place of the fiche to resume', () => {
  const left = () =>
    anItem({
      fiche: genericFiche('Avant.'),
      analyzed_at: FICHE_AT,
      read_status: 'in_progress',
      read_progress: 0.45,
      read_progress_at: '2026-12-01T08:00:00Z',
    });

  test('A replay cut in the middle of Annuler loses no place', async () => {
    const held = readingServer(left());
    const { id } = held.item();
    const h = await offlineCopyWith({ items: [held.item()] });
    held.options.server(h.server);
    held.options.writes(h.writes);
    h.writes.networkOff = false;
    const place = await h.itemWrites.placeOf(id);
    await h.itemWrites.forceReadStatus(id, 'read');
    await h.engine.idle();
    expect(held.item().read_status).toBe('read');

    const shown: Promise<unknown>[] = [];
    h.engine.onApplied(() =>
      shown.push(
        Promise.all([itemToResume(h.db), listItems(h.db, { readStatus: 'to_read' })]).then(
          ([resume, toRead]) => [resume?.summary.read_progress, toRead.length],
        ),
      ),
    );
    h.writes.fallback = (seen) => {
      // It accepts « Non lu », then stops answering.
      h.writes.networkOff = true;
      return held.answer(seen);
    };
    await h.itemWrites.restorePlace(id, place!);
    await h.engine.idle();
    // What another iPhone then receives, and what this one brings back from a sync.
    expect(held.item().read_status).toBe('to_read');
    await h.engine.sync();
    await h.engine.idle();

    held.options.writes(h.writes);
    await backOnline(h);

    expect(held.item()).toMatchObject({
      read_status: 'in_progress',
      read_progress: 0.45,
      read_at: null,
    });
    expect(await h.queue.pending()).toEqual([]);
    // Told once at « Annuler », then by each sync.
    expect(shown.length).toBeGreaterThan(2);
    expect(new Set((await Promise.all(shown)).map((one) => JSON.stringify(one)))).toEqual(
      new Set(['[0.45,0]']),
    );
  });

  test('Annuler does not give an old place to a new fiche', async () => {
    const held = readingServer(left());
    const { id } = held.item();
    const h = await offlineCopyWith({ items: [held.item()] });
    held.options.server(h.server);
    held.options.writes(h.writes);
    h.writes.networkOff = false;
    const place = await h.itemWrites.placeOf(id);
    await h.itemWrites.forceReadStatus(id, 'read');
    await h.engine.idle();

    held.holds({
      ...held.item(),
      fiche: genericFiche('Après.'),
      analyzed_at: NEW_FICHE_AT,
      read_progress: 0,
    });
    await h.engine.sync();
    await h.itemWrites.restorePlace(id, place!);
    await h.engine.idle();

    expect(progressBodies(h)).toEqual([{ read_status: 'read' }, { read_status: 'read' }]);
    expect(await itemToResume(h.db)).toBeNull();
    expect((await listItems(h.db, { readStatus: 'read' })).map((e) => e.summary.id)).toEqual([id]);
    expect(h.refusals).toEqual([]);
    expect(await h.queue.pending()).toEqual([]);
  });

  test('a new analysis that comes before « Annuler » is replayed leaves the item to read', async () => {
    const held = readingServer(left());
    const { id } = held.item();
    const h = await offlineCopyWith({ items: [held.item()] });
    held.options.server(h.server);
    held.options.writes(h.writes);
    const place = await h.itemWrites.placeOf(id);
    await h.itemWrites.forceReadStatus(id, 'read');
    await h.itemWrites.restorePlace(id, place!);
    await h.engine.idle();

    held.holds({ ...held.item(), analyzed_at: NEW_FICHE_AT, read_progress: 0 });
    await h.engine.sync();
    await h.engine.idle();
    const before = progressBodies(h).length;
    h.writes.networkOff = false;
    h.engine.requestReplay();
    await h.engine.idle();

    expect(progressBodies(h).slice(before)).toEqual([{ read_status: 'to_read' }]);
    expect(await itemToResume(h.db)).toBeNull();
    expect((await listItems(h.db, { readStatus: 'to_read' })).map((e) => e.summary.id)).toEqual([
      id,
    ]);
    expect(await h.queue.pending()).toEqual([]);
  });
});

describe("A private item's writes are queued like the others", () => {
  test("A private item's annotations are replayed to the server only", async () => {
    const item = anItem({ is_private: true, fiche: genericFiche('Résumé.') });
    const h = await offlineCopyWith({ items: [item] });
    await h.itemWrites.setAnnotations(item.id, 'Pour moi seul.');

    await backOnline(h);

    expect(h.writes.requests.map((r) => [r.method, r.path, r.body])).toEqual([
      ['PATCH', `/api/items/${item.id}`, { annotations: 'Pour moi seul.' }],
    ]);
    expect(h.writes.requests.filter((r) => /\/(analyze|retry)$/.test(r.path))).toEqual([]);
    expect(await getItem(h.db, item.id)).toEqual(item);
  });
});

describe('The queue and the replay log nothing', () => {
  test('The replay logs neither token nor content', async () => {
    const printed = captureConsole();
    const item = anItem();
    const h = await offlineCopyWith({ items: [item], tags: [aTag(1, 'java')] });
    await h.itemWrites.setAnnotations(item.id, 'secret');
    await h.itemWrites.setTags(item.id, ['projet-x']);
    await h.engine.idle();
    h.writes.networkOff = false;
    h.writes.answer(
      writeAnswers.problem(500),
      writeAnswers.problem(400),
      writeAnswers.problem(401),
    );

    for (let run = 0; run < 3; run++) {
      h.engine.requestReplay();
      await h.engine.idle();
    }

    expect(h.writes.requests.length).toBeGreaterThanOrEqual(3);
    const output = printed();
    for (const secret of ['secret', 'projet-x', item.id, TEST_TOKEN]) {
      expect(output).not.toContain(secret);
    }
  });
});
