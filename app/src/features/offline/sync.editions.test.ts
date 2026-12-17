// The morning editions in the copy (offline-cache, news-today design D4): the real engine on
// node:sqlite, the editions answered by `h.server.editions`, apart from the syncs.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  anEdition,
  anEditionStory,
  anItem,
  headOf,
  lastPage,
  middlePage,
  titleOfDay,
} from '@/features/offline/__fixtures__/builders';
import { answers, TEST_SERVER_URL, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import { faultyDb } from '@/features/offline/__fixtures__/faultyDb';
import {
  closeApp,
  imageOptions,
  setUp,
  syncLast,
  tearDown,
  type Harness,
} from '@/features/offline/__fixtures__/harness';
import { asVersion2, asVersion3 } from '@/features/offline/__fixtures__/olderCopy';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { editionOf, editionsCheckedMs, heldEditions } from '@/features/offline/editions';
import { createItemWrites } from '@/features/offline/itemWrites';
import { listItems } from '@/features/offline/queries';
import {
  copyFingerprint,
  openCopy,
  SCHEMA_VERSION,
  schemaVersion,
} from '@/features/offline/schema';
import { createSyncEngine } from '@/features/offline/sync';
import { captureConsole } from '@/testing/captureConsole';
import { writeAnswers } from '@/testing/fakeWrites';

afterEach(async () => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  await tearDown();
});

const at = (date: string) => Date.parse(date);
const MORNING = at('2026-12-16T07:00:00+01:00');
const [D14, D15, D16] = ['2026-12-14', '2026-12-15', '2026-12-16'].map((day) => anEdition(day)) as [
  ReturnType<typeof anEdition>,
  ReturnType<typeof anEdition>,
  ReturnType<typeof anEdition>,
];

/** The app on the morning of 16 December, on a server that answers empty syncs. */
async function morning(folder?: string, token?: string): Promise<Harness> {
  const h = await setUp(folder, token);
  h.clock.ms = MORNING;
  h.server.fallback = () => answers.page(lastPage({}, 'T'));
  return h;
}

/** The same, its copy holding `editions`, the requests that brought them forgotten. */
async function morningWith(...editions: ReturnType<typeof anEdition>[]): Promise<Harness> {
  const h = await morning();
  h.server.editions.kept = editions;
  await syncAll(h);
  h.server.editions.requests.length = 0;
  h.server.requests.length = 0;
  return h;
}

/** A sync, then the editions that follow it. */
async function syncAll(h: Harness): Promise<void> {
  await h.engine.sync();
  await h.engine.idle();
}

/** The edition of 16 December, its only event replaced by `event`, whatever its shape. */
const withEvent = (event: unknown, section: 'general' | 'tech' = 'general') => ({
  ...D16,
  [section]: [event],
});
const [anArticle] = anEditionStory().articles;

const daysHeld = async (db: CacheDb) => (await heldEditions(db)).map(({ date }) => date);
const titlesOf = async (db: CacheDb, date: string) =>
  (await editionOf(db, date))?.edition.general.map(({ title }) => title);
const itemIds = async (db: CacheDb) => (await listItems(db)).map((entry) => entry.summary.id);

/** Whether a text without accents can be read in a file of the copy. */
function isInFiles(folder: string, text: string): boolean {
  return readdirSync(folder)
    .filter((name) => name.startsWith('hippo-cache.db'))
    .some((name) =>
      new TextDecoder('latin1').decode(readFileSync(join(folder, name))).includes(text),
    );
}

/** Counts the changes of the copy told to the screens from now on. */
function changesTold(h: Harness): () => number {
  let count = 0;
  h.engine.onApplied(() => {
    count += 1;
  });
  return () => count;
}

describe('The copy holds the editions of the last seven days', () => {
  test('A first sync brings the editions', async () => {
    const h = await morning();
    h.server.editions.kept = [D14, D16, D15];
    const heldAtEachChange: Promise<string[]>[] = [];
    h.engine.onApplied(() => heldAtEachChange.push(daysHeld(h.db)));

    await syncAll(h);

    expect(h.server.editions.listsAsked).toBe(1);
    expect(h.server.editions.daysAsked).toEqual(['2026-12-16', '2026-12-15', '2026-12-14']);
    expect(await daysHeld(h.db)).toEqual(['2026-12-16', '2026-12-15', '2026-12-14']);
    expect(await editionOf(h.db, '2026-12-16')).toEqual({ edition: D16, read: false });
    expect(await editionsCheckedMs(h.db)).toBe(MORNING);
    // The library first, then each edition as soon as it is stored.
    expect((await Promise.all(heldAtEachChange)).map((days) => days.length)).toEqual([0, 1, 2, 3]);
  });

  test('A later sync asks only for what is new', async () => {
    const h = await morningWith(D14, D15);
    h.server.editions.kept = [D16, D15, D14];

    await syncAll(h);
    await syncAll(h);

    expect(h.server.editions.listsAsked).toBe(2);
    expect(h.server.editions.daysAsked).toEqual(['2026-12-16']);
    expect(await daysHeld(h.db)).toEqual(['2026-12-16', '2026-12-15', '2026-12-14']);
  });

  test('An edition made again replaces the one held', async () => {
    const h = await morningWith(D16);
    const again = anEdition('2026-12-16', {
      made_at: '2026-12-16T05:40:00Z',
      general: [anEditionStory({ title: 'Arvenel, seconde édition' })],
    });
    h.server.editions.kept = [again];
    const held = h.server.hold();
    h.server.editions.answer('2026-12-16', held.answer);

    const syncing = h.engine.sync();
    await h.server.editions.receivedRequests(2);
    // The one held is read until the new one is there.
    expect(await titlesOf(h.db, '2026-12-16')).toEqual([titleOfDay('2026-12-16')]);
    held.release(answers.json(again));
    await syncing;
    await h.engine.idle();

    expect(await heldEditions(h.db)).toEqual([
      { date: '2026-12-16', madeAt: again.made_at, read: false },
    ]);
    expect(await titlesOf(h.db, '2026-12-16')).toEqual(['Arvenel, seconde édition']);
  });

  test('An edition no longer listed leaves the copy', async () => {
    const h = await morningWith(D15, D16);
    h.server.editions.kept = [D16];
    const told = changesTold(h);

    await syncAll(h);

    expect(await daysHeld(h.db)).toEqual(['2026-12-16']);
    expect(told()).toBe(1);
  });

  test('An edition read on another iPhone is read here', async () => {
    const h = await morningWith(D16);
    expect(await heldEditions(h.db)).toMatchObject([{ read: false }]);
    h.server.editions.kept = [{ ...D16, read_at: '2026-12-16T06:12:00Z' }];
    const told = changesTold(h);

    await syncAll(h);

    expect(await heldEditions(h.db)).toMatchObject([{ date: '2026-12-16', read: true }]);
    expect(h.server.editions.daysAsked).toEqual([]);
    expect(told()).toBe(1);
  });

  test('the mark of an edition made again says nothing of the one still held', async () => {
    const h = await morningWith(D16);
    h.server.editions.kept = [
      { ...D16, made_at: '2026-12-16T05:40:00Z', read_at: '2026-12-16T06:12:00Z' },
    ];
    h.server.editions.answer('2026-12-16', answers.status(500));

    await syncAll(h);
    expect(await heldEditions(h.db)).toMatchObject([{ madeAt: D16.made_at, read: false }]);
    await syncAll(h);

    expect(await heldEditions(h.db)).toMatchObject([{ read: true }]);
  });

  test('an edition already read when it arrives is read', async () => {
    const h = await morningWith({ ...D16, read_at: '2026-12-16T06:12:00Z' });

    expect(await heldEditions(h.db)).toMatchObject([{ date: '2026-12-16', read: true }]);
  });

  test('a sync that brings nothing new tells the screens nothing', async () => {
    const h = await morningWith(D15, D16);
    const told = changesTold(h);

    await syncAll(h);

    expect(told()).toBe(0);
  });

  test('a complete refresh without the edition of the day is told: only it can say there is none', async () => {
    const h = await morningWith(D15);
    const told = changesTold(h);
    h.clock.ms = at('2026-12-16T12:30:00+01:00');

    await syncAll(h);

    expect(told()).toBe(1);
    expect(await editionsCheckedMs(h.db)).toBe(h.clock.ms);
  });
});

describe('The editions never prevent the library from syncing', () => {
  test('A failure of the editions keeps the sync up to date', async () => {
    const h = await morningWith(D16);
    const item = anItem();
    h.server.answer(answers.page(lastPage({ items: [item] }, 'T2')));
    h.server.editions.answer('list', answers.status(500));
    h.clock.ms += 60_000;

    await syncAll(h);

    expect(await itemIds(h.db)).toEqual([item.id]);
    expect(h.engine.getState()).toEqual({ kind: 'upToDate', lastSuccessMs: h.clock.ms });
    expect(await daysHeld(h.db)).toEqual(['2026-12-16']);
    expect(await editionsCheckedMs(h.db)).toBe(MORNING);
  });

  test('An edition cut by the network comes at the next sync', async () => {
    const h = await morning();
    h.server.editions.kept = [D16, D15, D14];
    h.server.editions.answer('2026-12-15', answers.noAnswer());

    await syncAll(h);
    // Without network the next one is not even asked.
    expect(h.server.editions.daysAsked).toEqual(['2026-12-16', '2026-12-15']);
    expect(await daysHeld(h.db)).toEqual(['2026-12-16']);
    // Something is missing: nothing can be said of the days without edition.
    expect(await editionsCheckedMs(h.db)).toBeNull();
    await syncAll(h);

    expect(await daysHeld(h.db)).toEqual(['2026-12-16', '2026-12-15', '2026-12-14']);
    expect(h.server.editions.daysAsked.slice(2)).toEqual(['2026-12-15', '2026-12-14']);
    expect(await editionsCheckedMs(h.db)).toBe(MORNING);
  });

  test.each([
    ['an error', answers.status(500)],
    ['an edition deleted meanwhile', answers.status(404)],
    ['a body out of the contract', answers.json({ date: '2026-12-16' })],
    ['a body that is not JSON', answers.text('<html></html>')],
  ])(
    'An edition the server cannot give does not hold back the others: %s',
    async (_name, answer) => {
      const h = await morning();
      h.server.editions.kept = [D16, D15];
      h.server.editions.answer('2026-12-16', answer);

      await syncAll(h);
      expect(await daysHeld(h.db)).toEqual(['2026-12-15']);
      expect(await editionsCheckedMs(h.db)).toBeNull();
      await syncAll(h);

      expect(h.server.editions.daysAsked).toEqual(['2026-12-16', '2026-12-15', '2026-12-16']);
      expect(await daysHeld(h.db)).toEqual(['2026-12-16', '2026-12-15']);
      expect(await editionsCheckedMs(h.db)).toBe(MORNING);
    },
  );

  test('A failed library still brings the edition', async () => {
    const h = await morning();
    h.server.editions.kept = [D16];
    h.server.answer(answers.status(500));

    await syncAll(h);

    expect(h.engine.getState().kind).toBe('failed');
    expect(await daysHeld(h.db)).toEqual(['2026-12-16']);
  });

  test.each([
    ['no answer', answers.noAnswer()],
    ['a gateway error', answers.status(502)],
    ['a refused token', answers.status(401)],
  ])('a library stopped by %s asks no edition', async (_name, answer) => {
    const h = await morning();
    h.server.answer(answer);

    await syncAll(h);

    expect(h.server.editions.requests).toEqual([]);
  });

  test('A server without editions changes nothing', async () => {
    const h = await morning();
    h.server.editions.answer('list', answers.status(404));

    await syncAll(h);

    expect(h.engine.getState()).toEqual({ kind: 'upToDate', lastSuccessMs: MORNING });
    expect(await daysHeld(h.db)).toEqual([]);
    expect(await editionsCheckedMs(h.db)).toBeNull();
  });

  test.each<[string, unknown]>([
    ['without its sections', { ...headOf(D16), sources_failed: false, reading_minutes: 1 }],
    ['of another day', D15],
    ['that is not an object', 'edition'],
    ['with an event that is null', withEvent(null)],
    ['with a tech event that is null', withEvent(null, 'tech')],
    ['with an event without a title', withEvent({ ...anEditionStory(), title: null })],
    ['with a topic that is not a text', withEvent({ ...anEditionStory(), topic: {} }, 'tech')],
    ['with an event without `articles`', withEvent({ ...anEditionStory(), articles: undefined })],
    ['with `articles` null', withEvent({ ...anEditionStory(), articles: null })],
    ['with `articles` empty', withEvent({ ...anEditionStory(), articles: [] })],
    ['with an article that is null', withEvent({ ...anEditionStory(), articles: [null] })],
    ...(['media', 'title', 'url'] as const).map((field): [string, unknown] => [
      `with an article whose \`${field}\` is not a text`,
      withEvent({ ...anEditionStory(), articles: [anArticle, { ...anArticle, [field]: 1 }] }),
    ]),
    ['with an event without `sentences`', withEvent({ ...anEditionStory(), sentences: undefined })],
    ['with `sentences` null', withEvent({ ...anEditionStory(), sentences: null })],
    ['with a sentence that is null', withEvent({ ...anEditionStory(), sentences: [null] })],
    [
      'with a sentence whose text is not one',
      withEvent({ ...anEditionStory(), sentences: [{ text: null, sources: [1] }] }),
    ],
    [
      'with `sources` null',
      withEvent({ ...anEditionStory(), sentences: [{ text: 'Une phrase.', sources: null }] }),
    ],
    [
      'with a source that is not a number',
      withEvent({ ...anEditionStory(), sentences: [{ text: 'Une phrase.', sources: ['1'] }] }),
    ],
  ])('An answer that is not an edition is not stored: %s', async (_name, body) => {
    const h = await morning();
    h.server.editions.kept = [D16];
    h.server.editions.answer('2026-12-16', answers.json(body));

    await syncAll(h);

    expect(await daysHeld(h.db)).toEqual([]);
    expect(h.engine.getState().kind).toBe('upToDate');
    expect(await editionsCheckedMs(h.db)).toBeNull();
  });

  test.each([[{}], [{ editions: 'none' }], [{ editions: [{ date: '2026-12-16' }] }]])(
    'a list out of the contract leaves the copy as it was: %j',
    async (body) => {
      const h = await morningWith(D16);
      h.server.editions.answer('list', answers.json(body));

      await syncAll(h);

      expect(await daysHeld(h.db)).toEqual(['2026-12-16']);
      expect(h.engine.getState().kind).toBe('upToDate');
    },
  );

  test('Going to the background stops the editions', async () => {
    const h = await morning();
    h.server.editions.kept = [D16];
    h.server.editions.answer('2026-12-16', answers.never());

    const syncing = h.engine.sync();
    await h.server.editions.receivedRequests(2);
    expect(h.engine.getState()).toEqual({ kind: 'upToDate', lastSuccessMs: MORNING });
    h.engine.cancel();
    await syncing;
    await h.engine.idle();

    expect(h.server.editions.requests.map(({ aborted }) => aborted)).toEqual([false, true]);
    expect(h.engine.getState()).toEqual({ kind: 'upToDate', lastSuccessMs: MORNING });
  });

  test('The library does not wait for the editions', async () => {
    const h = await morningWith(D15);
    const item = anItem();
    h.writes.fallback = () => writeAnswers.ok({});
    h.server.answer(answers.page(lastPage({ items: [item] }, 'T2')));
    h.server.editions.kept = [D16, D15];
    h.server.editions.answer('2026-12-16', answers.never());

    // What a pull to refresh waits for.
    await h.engine.sync();
    await h.server.editions.receivedRequests(2);
    expect(h.engine.getState().kind).toBe('upToDate');
    // A write made meanwhile is sent, and the sync after it runs, then brings the edition.
    await createItemWrites(h.engine).setPinned(item.id, true);
    await h.engine.idle();

    expect(h.writes.requests.map(({ path }) => path)).toEqual([`/api/items/${item.id}`]);
    expect(h.server.requests).toHaveLength(2);
    expect(h.server.editions.requests[1]?.aborted).toBe(true);
    expect(await daysHeld(h.db)).toEqual(['2026-12-16', '2026-12-15']);
  });

  test('going to the background during the library asks no edition', async () => {
    const h = await morningWith(D15);
    h.server.editions.kept = [D16, D15];
    h.server.answer(answers.never());

    const syncing = h.engine.sync();
    await h.server.receivedRequests(1);
    h.engine.cancel();
    await syncing;
    await h.engine.idle();

    // Its state is « up to date » again: it is the run that was cancelled.
    expect(h.engine.getState().kind).toBe('upToDate');
    expect(h.server.editions.requests).toEqual([]);
  });

  test('an edition without answer is left after 30 seconds', async () => {
    const h = await morning();
    h.server.editions.kept = [D16];
    h.server.editions.answer('2026-12-16', answers.never());
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });

    const syncing = h.engine.sync();
    await h.server.editions.receivedRequests(2);
    await jest.advanceTimersByTimeAsync(29_999);
    expect(h.server.editions.requests[1]?.aborted).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    await syncing;
    await h.engine.idle();

    expect(h.server.editions.requests[1]?.aborted).toBe(true);
    expect(h.engine.getState().kind).toBe('upToDate');
  });

  test('an edition that cannot be written leaves the library up to date', async () => {
    const h = await morning();
    h.server.editions.kept = [D16];
    const { db, faults } = faultyDb(h.db);
    const engine = createSyncEngine({
      openDb: async () => db,
      openQueue: async () => h.queueDb,
      client: h.server.client,
      writeClient: h.writes.client,
      ...imageOptions(),
      now: () => h.clock.ms,
    });
    engine.subscribe(() => {
      // The library is settled: what is written from now on is the editions'.
      if (engine.getState().kind === 'upToDate') {
        faults.beforeWrite = () => {
          throw new Error('Injected failure');
        };
      }
    });

    await engine.sync();
    await engine.idle();

    expect(engine.getState()).toEqual({ kind: 'upToDate', lastSuccessMs: MORNING });
    expect(await daysHeld(h.db)).toEqual([]);
  });
});

describe('An edition leaves the iPhone after its seven days', () => {
  const days = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => `2026-12-${from + i}`);

  /** The days whose title can be read in a file of the copy. */
  const daysInFiles = (folder: string) =>
    days(10, 16).filter((day) => isInFiles(folder, titleOfDay(day)));

  test('An old copy loses its editions without network', async () => {
    const first = await morningWith(...days(10, 16).map((day) => anEdition(day)));
    const { folder } = first;
    // Marking them read writes their rows again: no former version of a row may stay either.
    for (const day of days(10, 16)) {
      await first.engine.finishEdition(day);
    }
    expect(daysInFiles(folder)).toEqual(days(10, 16));
    await closeApp(first);

    const openedOn = async (date: string) => {
      const h = await setUp(folder);
      h.clock.ms = at(`${date}T08:00:00+01:00`);
      h.server.fallback = () => answers.noAnswer();
      h.writes.networkOff = true;
      await h.engine.database();
      const atOpening = await daysHeld(h.db);
      const inFiles = daysInFiles(folder);
      await syncAll(h);
      expect(await daysHeld(h.db)).toEqual(atOpening);
      await closeApp(h);
      return { atOpening, inFiles };
    };

    expect(await openedOn('2026-12-20')).toEqual({
      atOpening: ['2026-12-16', '2026-12-15', '2026-12-14'],
      inFiles: ['2026-12-14', '2026-12-15', '2026-12-16'],
    });
    expect(await openedOn('2026-12-24')).toEqual({ atOpening: [], inFiles: [] });
  });

  test('an edition replaced by the one made again leaves no text in the files', async () => {
    const long = anEdition('2026-12-16', {
      general: Array.from({ length: 40 }, (_, i) => anEditionStory({ title: `Ancien titre ${i}` })),
    });
    const first = await morningWith(long);
    first.server.editions.kept = [anEdition('2026-12-16', { made_at: '2026-12-16T05:40:00Z' })];
    await syncAll(first);
    await closeApp(first);

    const h = await morning(first.folder);
    await h.engine.database();

    expect(isInFiles(first.folder, titleOfDay('2026-12-16'))).toBe(true);
    expect(isInFiles(first.folder, 'Ancien titre')).toBe(false);
  });

  test('marking an edition read overwrites what it replaces', async () => {
    const h = await morningWith(D16);
    const { db, faults } = faultyDb(h.db);
    const engine = createSyncEngine({
      openDb: async () => db,
      openQueue: async () => h.queueDb,
      client: h.server.client,
      writeClient: h.writes.client,
      ...imageOptions(),
      now: () => h.clock.ms,
    });
    await engine.database();
    h.writes.networkOff = true;
    const run: string[] = [];
    faults.failExec = (sql) => {
      run.push(sql);
      return false;
    };

    await engine.finishEdition('2026-12-16');
    await engine.idle();

    // SQLite often writes the row in place, so that its files alone do not always show the lack.
    expect(run).toEqual(['PRAGMA secure_delete = ON']);
  });

  test('an app left open loses them at its next sync, before any answer', async () => {
    const h = await morningWith(D14, D16);
    const told = changesTold(h);
    h.clock.ms = at('2026-12-21T00:00:00+01:00');
    h.server.answer(answers.noAnswer());

    await syncAll(h);

    expect(await daysHeld(h.db)).toEqual(['2026-12-16']);
    expect(told()).toBe(1);
  });

  test('an edition listed but out of the seven days of the phone is neither asked nor kept', async () => {
    const h = await morning();
    h.clock.ms = at('2026-12-21T00:01:00+01:00');
    h.server.editions.kept = [D14, D16];

    await syncAll(h);

    expect(h.server.editions.daysAsked).toEqual(['2026-12-16']);
    expect(await daysHeld(h.db)).toEqual(['2026-12-16']);
    expect(await editionsCheckedMs(h.db)).toBe(h.clock.ms);
  });
});

describe('The editions follow the life of the copy', () => {
  test('A copy of the former version gains the editions', async () => {
    const [kept, resynced] = [anItem(), anItem()];
    const first = await morning();
    await syncLast(first, { items: [kept] }, 'T1');
    await asVersion2(first.db);
    await closeApp(first);

    // Its token kept, the copy syncs on from it.
    const second = await morning(first.folder);
    second.server.editions.kept = [D15];
    await syncAll(second);
    expect(await schemaVersion(second.db)).toBe(SCHEMA_VERSION);
    expect(second.server.requests[0]).toMatchObject({ syncToken: 'T1', cursor: null });
    expect(await itemIds(second.db)).toEqual([kept.id]);
    expect(await daysHeld(second.db)).toEqual(['2026-12-15']);

    // Its full resync interrupted, it goes on from its cursor.
    second.server.answer(
      answers.expired(),
      answers.page(middlePage({ items: [resynced] }, 'C1')),
      answers.noAnswer(),
    );
    await syncAll(second);
    await asVersion2(second.db);
    await closeApp(second);
    const h = await morning(first.folder);
    expect(await itemIds(h.db)).toEqual([kept.id]);
    h.server.editions.kept = [D16];
    await syncAll(h);

    expect(h.server.requests[0]).toMatchObject({ syncToken: null, cursor: 'C1' });
    expect(await itemIds(h.db)).toEqual([resynced.id]);
    expect(await daysHeld(h.db)).toEqual(['2026-12-16']);
  });

  test('A copy of the former version gets its editions again', async () => {
    const item = anItem();
    const readAt = '2026-12-16T06:12:00Z';
    // As a server older than the mark answers it.
    const told = { ...D16, read_at: readAt };
    const untold = {
      ...told,
      general: told.general.map((story) => ({
        ...story,
        articles: story.articles.map(({ link_only: _, ...article }) => article),
      })),
    };
    const first = await morning();
    await syncLast(first, { items: [item] }, 'T1');
    first.server.editions.kept = [told];
    first.server.editions.answer('2026-12-16', answers.json(untold));
    first.server.answer(answers.page(lastPage({}, 'T1')));
    await syncAll(first);
    await asVersion3(first.db);
    await closeApp(first);

    const h = await morning(first.folder);
    h.server.editions.kept = [told];
    h.server.answer(answers.noAnswer());
    await syncAll(h);
    expect(await schemaVersion(h.db)).toBe(SCHEMA_VERSION);
    expect(await itemIds(h.db)).toEqual([item.id]);
    expect(await editionOf(h.db, '2026-12-16')).toEqual({ edition: untold, read: true });
    expect(h.server.editions.daysAsked).toEqual([]);

    await syncAll(h);
    expect(h.server.requests.map(({ syncToken }) => syncToken)).toEqual(['T1', 'T1']);
    expect(h.server.editions.daysAsked).toEqual(['2026-12-16']);
    expect(await editionOf(h.db, '2026-12-16')).toEqual({ edition: told, read: true });

    // Once: the next sync asks nothing again, whatever the server told of the AI.
    await syncAll(h);
    expect(h.server.editions.daysAsked).toHaveLength(1);
  });

  test('the migration to version 4 overwrites what it replaces', async () => {
    const h = await morningWith(D16);
    await asVersion3(h.db);
    const { db, faults } = faultyDb(h.db);
    const run: string[] = [];
    faults.failExec = (sql) => {
      run.push(sql);
      return false;
    };

    await openCopy(db, copyFingerprint(TEST_SERVER_URL, TEST_TOKEN));

    expect(run[0]).toBe('PRAGMA secure_delete = ON');
  });

  test('A full resync keeps the editions', async () => {
    const h = await morningWith(D16);
    const held = h.server.hold();
    h.server.answer(answers.expired(), held.answer);

    const syncing = h.engine.sync();
    await h.server.receivedRequests(2);
    expect(h.engine.getState().kind).toBe('resyncing');
    expect(await titlesOf(h.db, '2026-12-16')).toEqual([titleOfDay('2026-12-16')]);
    held.release(answers.page(lastPage({ items: [anItem()] }, 'T2')));
    await syncing;
    await h.engine.idle();

    expect(await titlesOf(h.db, '2026-12-16')).toEqual([titleOfDay('2026-12-16')]);
    expect(h.server.editions.daysAsked).toEqual([]);
  });

  test('Another token empties the editions', async () => {
    const first = await morningWith(D16);
    await closeApp(first);
    expect(isInFiles(first.folder, titleOfDay('2026-12-16'))).toBe(true);

    const h = await morning(first.folder, 'token-b-0123456789abcdef0123456789');
    await h.engine.database();

    expect(await daysHeld(h.db)).toEqual([]);
    expect(await editionsCheckedMs(h.db)).toBeNull();
    expect(isInFiles(first.folder, titleOfDay('2026-12-16'))).toBe(false);
  });

  test('another token overwrites all that it deletes', async () => {
    const h = await morningWith(D16);
    const { db, faults } = faultyDb(h.db);
    const run: string[] = [];
    faults.failExec = (sql) => {
      run.push(sql);
      return false;
    };

    await openCopy(db, copyFingerprint(TEST_SERVER_URL, 'token-b-0123456789abcdef0123456789'));

    // The vacuum at the opening hides the lack in the files: the order is what can be read.
    const sql = run.join('\n');
    expect(sql).toContain('DROP TABLE');
    expect(sql).toContain('PRAGMA secure_delete = ON');
    expect(sql.indexOf('PRAGMA secure_delete = ON')).toBeLessThan(sql.indexOf('DROP TABLE'));
  });
});

test('The editions log neither their content nor the token', async () => {
  const printed = captureConsole();
  const h = await morning();
  h.server.editions.kept = [D16, D15];
  h.server.editions.answer('2026-12-15', answers.status(500), answers.json('édition'));

  await syncAll(h);
  await syncAll(h);
  await h.engine.finishEdition('2026-12-16');
  await h.engine.idle();

  for (const secret of ['Arvenel', 'octet.example', '2026-12-16', TEST_TOKEN]) {
    expect(printed()).not.toContain(secret);
  }
});
