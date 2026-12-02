import { anItem, lastPage, middlePage } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { setUp, storedToken, syncLast, tearDown } from '@/features/offline/__fixtures__/harness';
import type { CacheExecutor } from '@/features/offline/db/CacheDb';
import { listItems } from '@/features/offline/queries';

afterEach(tearDown);

async function itemIds(db: CacheExecutor): Promise<string[]> {
  return (await listItems(db)).map((entry) => entry.summary.id).sort();
}

describe('A refused token makes the app sync everything again', () => {
  test('A 410 starts a full sync that replaces the copy', async () => {
    const h = await setUp();
    const [a, b] = [anItem(), anItem()];
    await syncLast(h, { items: [a] }, 'T1');

    h.server.answer(answers.expired(), answers.page(lastPage({ items: [b] }, 'T2')));
    await h.engine.sync();

    expect(h.server.requests.slice(1).map((r) => [r.syncToken, r.cursor])).toEqual([
      ['T1', null],
      [null, null],
    ]);
    expect(await itemIds(h.db)).toEqual([b.id]);
    expect(await storedToken(h.db)).toBe('T2');
  });

  test('A full sync after a 410 cut by the network is a full sync again next time', async () => {
    const h = await setUp();
    const a = anItem();
    await syncLast(h, { items: [a] }, 'T1');
    h.server.answer(answers.expired(), answers.noAnswer());

    await h.engine.sync();
    expect(await itemIds(h.db)).toEqual([a.id]);
    const held = h.server.hold();
    h.server.answer(held.answer);
    const again = h.engine.sync();
    await h.server.receivedRequests(4);

    expect(h.server.requests.at(-1)).toMatchObject({ syncToken: null, cursor: null });
    // A full sync that will replace an existing copy is a full resync, in this run as in the
    // first one.
    expect(h.engine.getState().kind).toBe('resyncing');
    held.release(answers.page(lastPage({ items: [a] }, 'T2')));
    await again;
    expect(h.engine.getState().kind).toBe('upToDate');
  });
});

describe('A 400 on an incremental sync starts a full sync once', () => {
  test('An unreadable token is replaced by a full sync', async () => {
    const h = await setUp();
    const [a, b] = [anItem(), anItem()];
    await syncLast(h, { items: [a] }, 'T1');

    h.server.answer(answers.status(400), answers.page(lastPage({ items: [b] }, 'T2')));
    await h.engine.sync();

    expect(h.server.requests.at(-1)?.syncToken).toBeNull();
    expect(await itemIds(h.db)).toEqual([b.id]);
    expect(await storedToken(h.db)).toBe('T2');
  });

  test('A 400 on a full sync fails without a loop', async () => {
    const h = await setUp();
    await syncLast(h, { items: [anItem()] }, 'T1');
    h.server.fallback = () => answers.status(400);

    await h.engine.sync();

    expect(h.server.requests.slice(1).map((r) => r.syncToken)).toEqual(['T1', null]);
    expect(h.engine.getState().kind).toBe('failed');
  });
});

describe('Only one sync runs at a time, and a request during it runs one more after', () => {
  test('Requests during a sync run one more sync after it', async () => {
    const h = await setUp();
    const held = h.server.hold();
    h.server.answer(held.answer);
    h.server.fallback = () => answers.page(lastPage({}, 'T2'));

    const first = h.engine.sync();
    await h.server.receivedRequests(1);
    const second = h.engine.sync();
    const third = h.engine.sync();
    held.release(answers.page(lastPage({}, 'T1')));
    await Promise.all([first, second, third]);

    expect(h.server.requests).toHaveLength(2);
    expect(h.server.requests[1]?.syncToken).toBe('T1');
    expect(h.server.maxInFlight).toBe(1);
  });

  test('A capture made during a sync is received by the sync that follows', async () => {
    const h = await setUp();
    const [a, b, captured] = [anItem(), anItem(), anItem()];
    const held = h.server.hold();
    h.server.answer(answers.page(middlePage({ items: [a] }, 'C1')), held.answer);

    const full = h.engine.sync();
    await h.server.receivedRequests(2);
    // The item is captured on the server after the first page: the full sync's bound excludes
    // it, the sync that follows answers it.
    h.server.answer(answers.page(lastPage({ items: [captured] }, 'T2')));
    const following = h.engine.sync();
    held.release(answers.page(lastPage({ items: [b] }, 'T1')));
    await Promise.all([full, following]);

    expect(h.server.requests[2]?.syncToken).toBe('T1');
    expect(await itemIds(h.db)).toEqual([a.id, b.id, captured.id].sort());
  });
});

describe('Going to the background stops the sync without reporting offline', () => {
  test('A sync cancelled by the background is not offline', async () => {
    const h = await setUp();
    h.clock.ms = Date.parse('2026-12-01T18:04:00Z');
    await syncLast(h, { items: [anItem()] }, 'T1');
    h.clock.ms = Date.parse('2026-12-02T10:00:00Z');
    h.server.answer(answers.never());

    const running = h.engine.sync();
    await h.server.receivedRequests(2);
    h.engine.cancel();
    await running;

    expect(h.server.requests[1]?.aborted).toBe(true);
    expect(h.engine.getState()).toEqual({
      kind: 'upToDate',
      lastSuccessMs: Date.parse('2026-12-01T18:04:00Z'),
    });
  });

  test('a cancelled sync drops the follow-up asked meanwhile', async () => {
    const h = await setUp();
    h.server.answer(answers.never());

    const running = h.engine.sync();
    await h.server.receivedRequests(1);
    const followUp = h.engine.sync();
    h.engine.cancel();
    await Promise.all([running, followUp]);

    expect(h.server.requests).toHaveLength(1);
    expect(h.engine.getState().kind).toBe('never');
  });
});
