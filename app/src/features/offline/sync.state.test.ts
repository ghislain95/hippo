import {
  anItem,
  lastPage,
  middlePage,
  startingCategories,
  startingContentTypes,
} from '@/features/offline/__fixtures__/builders';
import { faultyDb } from '@/features/offline/__fixtures__/faultyDb';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import {
  imageOptions,
  setUp,
  storedToken,
  syncLast,
  syncPages,
  tearDown,
} from '@/features/offline/__fixtures__/harness';
import type { CacheExecutor } from '@/features/offline/db/CacheDb';
import { listItems } from '@/features/offline/queries';
import { createSyncEngine } from '@/features/offline/sync';
import { captureConsole } from '@/testing/captureConsole';

afterEach(async () => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  await tearDown();
});

const LAST_SUCCESS = Date.parse('2026-12-01T18:04:00Z');

async function itemIds(db: CacheExecutor): Promise<string[]> {
  return (await listItems(db)).map((entry) => entry.summary.id).sort();
}

/** A copy holding item A, last synced at 2026-12-01 18:04 UTC with token T1. */
async function copyWithItemA() {
  const h = await setUp();
  const a = anItem();
  h.clock.ms = LAST_SUCCESS;
  await syncLast(h, { items: [a] }, 'T1');
  h.clock.ms = Date.parse('2026-12-02T10:00:00Z');
  return { ...h, a };
}

describe('The sync state tells what the copy is worth', () => {
  test('A sync in progress counts the rows received', async () => {
    const h = await setUp();
    const firstPage = Array.from({ length: 100 }, () => anItem());
    const secondPage = Array.from({ length: 50 }, () => anItem());
    const held = h.server.hold();
    h.server.answer(answers.page(middlePage({ items: firstPage }, 'C1')), held.answer);

    const running = h.engine.sync();
    await h.server.receivedRequests(2);

    expect(h.engine.getState()).toEqual({
      kind: 'syncing',
      rowsReceived: 100,
      itemsReceived: 100,
      lastSuccessMs: null,
    });
    held.release(answers.page(lastPage({ items: secondPage }, 'T1')));
    await running;
  });

  test('A sync in progress counts the items received', async () => {
    const h = await setUp();
    const held = h.server.hold();
    h.server.answer(
      answers.page(
        middlePage(
          {
            items: [anItem(), anItem(), anItem()],
            categories: startingCategories(),
            contentTypes: startingContentTypes(),
          },
          'C1',
        ),
      ),
      held.answer,
    );

    const running = h.engine.sync();
    await h.server.receivedRequests(2);

    expect(h.engine.getState()).toMatchObject({ kind: 'syncing', itemsReceived: 3 });
    expect(h.engine.getState().rowsReceived).toBe(34);
    held.release(answers.page(lastPage({}, 'T1')));
    await running;
  });

  test('A successful sync reports up to date with its time', async () => {
    const h = await setUp();
    h.clock.ms = Date.parse('2026-12-02T10:00:00Z');

    await syncLast(h, {}, 'T1');

    expect(h.engine.getState()).toEqual({
      kind: 'upToDate',
      lastSuccessMs: Date.parse('2026-12-02T10:00:00Z'),
    });
  });

  test('No answer reports offline and keeps the copy', async () => {
    const h = await copyWithItemA();
    h.server.answer(answers.noAnswer());

    await h.engine.sync();

    expect(h.engine.getState()).toEqual({ kind: 'offline', lastSuccessMs: LAST_SUCCESS });
    expect(await itemIds(h.db)).toEqual([h.a.id]);
  });

  test('A gateway error reports offline', async () => {
    const h = await copyWithItemA();

    for (const status of [502, 503, 504]) {
      h.server.answer(answers.status(status));
      await h.engine.sync();

      expect(h.engine.getState()).toEqual({ kind: 'offline', lastSuccessMs: LAST_SUCCESS });
      expect(await itemIds(h.db)).toEqual([h.a.id]);
    }
  });

  test('A page without answer within 30 seconds reports offline', async () => {
    const h = await copyWithItemA();
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    h.server.answer(answers.never());

    const running = h.engine.sync();
    await h.server.receivedRequests(2);
    await jest.advanceTimersByTimeAsync(29_999);
    expect(h.engine.getState().kind).toBe('syncing');
    await jest.advanceTimersByTimeAsync(1);
    await running;

    expect(h.server.requests[1]?.aborted).toBe(true);
    expect(h.engine.getState()).toEqual({ kind: 'offline', lastSuccessMs: LAST_SUCCESS });
    expect(await itemIds(h.db)).toEqual([h.a.id]);
  });

  test('A 401 reports a refused token and keeps the copy', async () => {
    const h = await copyWithItemA();
    h.server.answer(answers.status(401));

    await h.engine.sync();

    expect(h.engine.getState()).toEqual({ kind: 'tokenRefused', lastSuccessMs: LAST_SUCCESS });
    expect(await itemIds(h.db)).toEqual([h.a.id]);
  });

  test('A server error reports a failed sync and keeps the copy', async () => {
    const h = await copyWithItemA();
    h.server.answer(answers.status(500));

    await h.engine.sync();

    expect(h.engine.getState()).toEqual({ kind: 'failed', lastSuccessMs: LAST_SUCCESS });
    expect(await itemIds(h.db)).toEqual([h.a.id]);
    expect(await storedToken(h.db)).toBe('T1');
  });

  test('A refused token reports a full resync while the copy is kept', async () => {
    const h = await copyWithItemA();
    const held = h.server.hold();
    h.server.answer(answers.expired(), held.answer);

    const running = h.engine.sync();
    await h.server.receivedRequests(3);

    expect(h.engine.getState()).toEqual({
      kind: 'resyncing',
      rowsReceived: 0,
      itemsReceived: 0,
      lastSuccessMs: LAST_SUCCESS,
    });
    expect(await itemIds(h.db)).toEqual([h.a.id]);
    held.release(answers.noAnswer());
    await running;
  });

  test('a body that is not a sync page reports a failed sync', async () => {
    const h = await copyWithItemA();
    // A body out of the contract, which the SyncPage type cannot express.
    h.server.answer(answers.page({ items: 'none' } as never));

    await h.engine.sync();

    expect(h.engine.getState().kind).toBe('failed');
    expect(await itemIds(h.db)).toEqual([h.a.id]);
  });
});

describe('The state outside a page', () => {
  test('a new engine on a copy already synced is up to date before any sync', async () => {
    const h = await copyWithItemA();
    const engine = createSyncEngine({
      openDb: async () => h.db,
      openQueue: async () => h.queueDb,
      client: h.server.client,
      writeClient: h.writes.client,
      ...imageOptions(),
    });
    const sent = h.server.requests.length;

    expect(await engine.database()).toBe(h.db);

    expect(engine.getState()).toEqual({ kind: 'upToDate', lastSuccessMs: LAST_SUCCESS });
    expect(h.server.requests).toHaveLength(sent);
  });

  test('a copy that throws when it opens is unavailable', async () => {
    const h = await setUp();
    const engine = createSyncEngine({
      openDb: async () => {
        throw new Error('Cannot open');
      },
      openQueue: async () => h.queueDb,
      client: h.server.client,
      writeClient: h.writes.client,
      ...imageOptions(),
    });

    await engine.sync();

    expect(engine.getState()).toEqual({ kind: 'unavailable', lastSuccessMs: null });
    expect(h.server.requests).toHaveLength(0);
  });

  test('a write that throws during a run reports a failed sync and keeps the copy', async () => {
    const h = await copyWithItemA();
    const { db, faults } = faultyDb(h.db);
    const engine = createSyncEngine({
      openDb: async () => db,
      openQueue: async () => h.queueDb,
      client: h.server.client,
      writeClient: h.writes.client,
      ...imageOptions(),
    });
    faults.beforeWrite = () => {
      throw new Error('Injected failure');
    };
    h.server.answer(answers.expired());

    await engine.sync();

    expect(engine.getState()).toEqual({ kind: 'failed', lastSuccessMs: LAST_SUCCESS });
    expect(await itemIds(h.db)).toEqual([h.a.id]);
    expect(await storedToken(h.db)).toBe('T1');
  });

  test('a write that throws in a cancelled run does not report a failed sync', async () => {
    const h = await copyWithItemA();
    const { db, faults } = faultyDb(h.db);
    const engine = createSyncEngine({
      openDb: async () => db,
      openQueue: async () => h.queueDb,
      client: h.server.client,
      writeClient: h.writes.client,
      ...imageOptions(),
    });
    await engine.database();
    faults.beforeWrite = () => {
      engine.cancel();
      throw new Error('Injected failure');
    };
    h.server.answer(answers.expired());

    await engine.sync();

    expect(engine.getState()).toEqual({ kind: 'upToDate', lastSuccessMs: LAST_SUCCESS });
  });

  test('the rows received restart from zero when a full sync starts over', async () => {
    const h = await setUp();
    const held = h.server.hold();
    h.server.answer(
      answers.page(middlePage({ items: [anItem()] }, 'C1')),
      answers.expired(),
      answers.page(middlePage({ items: [anItem(), anItem()] }, 'C2')),
      held.answer,
    );

    const running = h.engine.sync();
    await h.server.receivedRequests(4);

    expect(h.engine.getState()).toEqual({
      kind: 'syncing',
      rowsReceived: 2,
      itemsReceived: 2,
      lastSuccessMs: null,
    });
    held.release(answers.page(lastPage({}, 'T1')));
    await running;
  });
});

describe('The engine tells when the visible copy changed', () => {
  /** Counts the notifications of the engine from now on. */
  function notifications(engine: ReturnType<typeof createSyncEngine>): () => number {
    let count = 0;
    engine.onApplied(() => {
      count += 1;
    });
    return () => count;
  }

  test('once at the replacement of a full sync, not after each page of the next copy', async () => {
    const h = await setUp();
    const count = notifications(h.engine);
    const held = h.server.hold();
    h.server.answer(
      answers.page(middlePage({ items: [anItem()] }, 'C1')),
      answers.page(middlePage({ items: [anItem()] }, 'C2')),
      held.answer,
    );

    const running = h.engine.sync();
    await h.server.receivedRequests(3);
    expect(count()).toBe(0);
    held.release(answers.page(lastPage({ items: [anItem()] }, 'T1')));
    await running;

    expect(count()).toBe(1);
  });

  test('after each incremental page that holds rows, not after an empty one', async () => {
    const h = await copyWithItemA();
    const count = notifications(h.engine);

    await syncPages(
      h,
      middlePage({ items: [anItem()] }, 'C1'),
      lastPage({ deletedItems: [h.a.id] }, 'T2'),
    );
    expect(count()).toBe(2);
    await syncLast(h, {}, 'T3');

    expect(count()).toBe(2);
  });

  test('a sync has started once its run has read the copy, not when the copy is opened', async () => {
    const h = await copyWithItemA();
    const engine = createSyncEngine({
      openDb: async () => h.db,
      openQueue: async () => h.queueDb,
      client: h.server.client,
      writeClient: h.writes.client,
      ...imageOptions(),
    });

    await engine.database();
    expect(engine.hasStarted()).toBe(false);
    h.server.answer(answers.noAnswer());
    await engine.sync();

    expect(engine.hasStarted()).toBe(true);
  });
});

describe('The copy and the sync log nothing', () => {
  test('A sync logs neither token nor content', async () => {
    const printed = captureConsole();
    const h = await setUp();
    const token = 'sync-token-marker-0001';
    const cursor = 'sync-cursor-marker-0001';
    await syncPages(
      h,
      middlePage({}, cursor),
      lastPage({ items: [anItem({ title: 'Tarte tatin' })] }, token),
    );

    h.server.answer(answers.expired(), answers.status(500));
    await h.engine.sync();
    await listItems(h.db, { q: 'tatin' });

    expect(h.server.requests[2]?.syncToken).toBe(token);
    expect(printed()).not.toContain(token);
    expect(printed()).not.toContain(cursor);
    expect(printed()).not.toContain('Tarte tatin');
  });
});
