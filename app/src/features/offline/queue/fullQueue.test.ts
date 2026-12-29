// A queue full of what waits, opened by the build that knows the capture note (offline-writes,
// capture-note design D21): its table of the writes is built again, and a migration that fails would
// drop every capture not sent (`openQueue`). On the real SQL of each former version, on node:sqlite;
// what is sent is received by FakeWrites, the images are on the file system's fake. Everything is
// fictitious.
import { join } from 'node:path';

import {
  aFollow,
  anEdition,
  anEditionStory,
  anItem,
  aPassage,
  followHeadOf,
  lastPage,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import {
  answers,
  FakeSyncServer,
  TEST_SERVER_URL,
  TEST_TOKEN,
} from '@/features/offline/__fixtures__/fakeServer';
import {
  closeApp,
  imageOptions,
  openTestCopy,
  QUEUE_FILE,
  setUp,
  tearDown,
  tempFolder,
} from '@/features/offline/__fixtures__/harness';
import { faultyDb } from '@/features/offline/__fixtures__/faultyDb';
import {
  createQueueVersion6,
  createQueueVersion7,
  createQueueVersion8,
  FORMER_QUEUES,
} from '@/features/offline/__fixtures__/olderQueue';
import { imageFileName } from '@/features/offline/captures';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { openQueueInCaches } from '@/features/offline/db/openQueueInCaches';
import { copyFingerprint } from '@/features/offline/schema';
import { createSyncEngine } from '@/features/offline/sync';
import { openNodeCacheDb } from '@/features/offline/testing/nodeCacheDb';
import { cacheFiles, putCacheFile } from '@/testing/fakeFileSystem';
import { FakeWrites, writeAnswers, type SeenWrite } from '@/testing/fakeWrites';

import { captureFiles } from './captureFiles';
import { CaptureQueue } from './CaptureQueue';
import { EditionReads } from './EditionReads';
import { FollowWrites } from './FollowWrites';
import { openQueue, QUEUE_VERSION } from './queueSchema';
import { ShoppingQueue } from './ShoppingQueue';
import { StoryMarks } from './StoryMarks';
import { WriteQueue } from './WriteQueue';

afterEach(tearDown);

const FINGERPRINT = copyFingerprint(TEST_SERVER_URL, TEST_TOKEN);
const DAY = '2026-12-16';
const EDITION = anEdition(DAY, { general: [anEditionStory({ id: 11, title: 'Arvenel' })] });
const STORY = { date: DAY, madeAt: EDITION.made_at, storyId: 11 };
const FOLLOW = '01JB8Z6Q4M1X2Y3Z4A0000000F';
const LINE = '01JB8Z6Q4M1X2Y3Z4A0000000G';
const ANALYZED_AT = '2026-12-01T03:00:00Z';
const PHOTO = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
/** Long before the clock of the harness: what was accepted then leaves with the first sync. */
const ACCEPTED_MS = 50;

const TABLES = [
  'writes',
  'captures',
  'edition_reads',
  'shopping_changes',
  'follow_writes',
  'story_marks',
] as const;

/** Every row of every table, in the order of the file: whole, but for the columns added since. */
async function rowsOf(db: CacheDb): Promise<Record<string, unknown[]>> {
  const rows: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    rows[table] = await db.all(`SELECT * FROM ${table} ORDER BY rowid`);
  }
  rows.writes = (rows.writes as { part?: string }[]).map(({ part = '', ...row }) => {
    // None of the kinds a former version knew has parts.
    expect(part).toBe('');
    return row;
  });
  return rows;
}

const analysed = (title: string): Item => anItem({ title, analyzed_at: ANALYZED_AT });

/** One write of each kind on an item, some changed since: their numbers are not in a row. */
async function writeEachKind(queue: WriteQueue, itemId: string): Promise<void> {
  await queue.setPinned(itemId, false, 1);
  await queue.setAnnotations(itemId, 'À relire, « vite » ; l’essentiel.', 2);
  await queue.setFiling(itemId, { main: 4, others: [7, 9] }, 3);
  await queue.setContentType(itemId, 'tutorial', 4);
  await queue.setTags(itemId, ['sqlite', 'golang'], 5);
  await queue.forceReadStatus(itemId, 'to_read', 6);
  await queue.recordPosition(itemId, 0.42, ANALYZED_AT, 7);
  await queue.setPinned(itemId, true, 8);
}

/** A queue of version 6 in `folder`, holding all it can: the ids of its captures. */
async function fill(folder: string, pending: Item, accepted: Item): Promise<string[]> {
  const db = await createQueueVersion6(folder, FINGERPRINT);
  const queue = new WriteQueue(db);
  await writeEachKind(queue, accepted.id);
  for (const { seq } of await queue.pending()) {
    await queue.accept(seq, ACCEPTED_MS);
  }
  await writeEachKind(queue, pending.id);

  const captures = new CaptureQueue(db);
  const moment = { capturedMs: 10, knownMs: 9 };
  const newId = () => captures.newId(10);
  const [link, note, image, refused] = [await newId(), await newId(), await newId(), await newId()];
  const common = (client_id: string) => ({
    is_private: false,
    client_id,
    source: 'manual' as const,
  });
  await captures.add(
    {
      clientId: link,
      kind: 'link',
      body: { url: 'https://example.com/a', user_note: 'Sans le bootcamp.', ...common(link) },
    },
    moment,
  );
  await captures.add(
    { clientId: note, kind: 'note', body: { note: 'Une idée.', ...common(note) } },
    moment,
  );
  const size = await captureFiles.keep(
    putCacheFile('ImagePicker/photo.png', PHOTO),
    imageFileName(image, 'png'),
  );
  await captures.add(
    { clientId: image, kind: 'image', body: common(image), format: 'png', size },
    moment,
  );
  await captures.add(
    { clientId: refused, kind: 'note', body: { note: 'Trop longue.', ...common(refused) } },
    moment,
  );
  const last = (await captures.all()).at(-1);
  await captures.refuse(last?.seq ?? -1, 413, 'Le texte est trop long.');

  await new EditionReads(db).add(DAY, 11);
  await new StoryMarks(db).mark({ ...STORY, date: '2026-12-15' }, { dismissed: true }, 12);
  await new FollowWrites(db).change(FOLLOW, true, 13);
  await new ShoppingQueue(db).add([{ id: LINE, remove: { ids: [LINE] } }], 14);
  await db.close();
  return [link, note, image, refused];
}

/** A server that takes everything, as the contract says. */
const accepting = ({ method, path }: SeenWrite) =>
  path === `/api/follows/${FOLLOW}`
    ? writeAnswers.ok(followHeadOf(aFollow({ id: FOLLOW })))
    : method === 'POST' && path === '/api/items'
      ? writeAnswers.created(anItem())
      : path.startsWith('/api/shopping-list')
        ? writeAnswers.ok({ lines: [] })
        : writeAnswers.ok({});

const sentTo = ({ method, path }: SeenWrite) => `${method} ${path}`;

describe('The queue keeps what waits when it learns the note', () => {
  test('A full queue of the former version loses nothing', async () => {
    const folder = tempFolder();
    const [pending, accepted] = [analysed('Attend'), analysed('Reçu')];
    const [link, note, image, refused] = await fill(folder, pending, accepted);
    const photo = imageFileName(image!, 'png');
    const before = await reopened(folder, rowsOf);
    expect(before.writes).toHaveLength(14);
    expect(before.captures).toHaveLength(4);

    const h = await setUp(folder);

    expect(await h.queueDb.first('PRAGMA user_version')).toEqual({ user_version: QUEUE_VERSION });
    expect(await rowsOf(h.queueDb)).toEqual(before);
    expect(cacheFiles().some((file) => file.endsWith(photo))).toBe(true);

    await h.queue.setUserNote(pending.id, { text: 'Avec le prix.', from: null }, 20);
    const last = (await h.queue.pending()).at(-1);
    expect(last).toMatchObject({ kind: 'user_note', itemId: pending.id });
    expect((await rowsOf(h.queueDb)).writes?.slice(0, -1)).toEqual(before.writes);

    h.server.editions.kept = [EDITION];
    h.server.follows.kept = [];
    h.server.fallback = () => answers.page(lastPage({ items: [pending, accepted] }, 'T1'));
    h.writes.fallback = accepting;
    await h.engine.sync();
    await h.engine.idle();

    const item = `/api/items/${pending.id}`;
    expect(h.writes.requests.map(sentTo)).toEqual([
      'POST /api/shopping-list/changes',
      ...Array<string>(4).fill(`PATCH ${item}`),
      `PUT ${item}/progress`,
      `PUT ${item}/progress`,
      ...Array<string>(2).fill(`PATCH ${item}`),
      `PUT /api/editions/${DAY}/read`,
      'PATCH /api/editions/2026-12-15/stories/11',
      `PATCH /api/follows/${FOLLOW}`,
      ...Array<string>(3).fill('POST /api/items'),
    ]);
    expect(h.writes.requests.slice(1, 9).map(({ body }) => body)).toEqual([
      { annotations: 'À relire, « vite » ; l’essentiel.' },
      { category_id: 4, secondary_category_ids: [7, 9] },
      { content_type: 'tutorial' },
      { tags: ['sqlite', 'golang'] },
      { read_status: 'to_read' },
      { read_progress: 0.42 },
      { is_pinned: true },
      { user_note: 'Avec le prix.', user_note_bases: [null] },
    ]);
    const captured = h.writes.requests.slice(-3).map(({ body }) => body as { client_id: string });
    expect(captured.map((body) => body.client_id)).toEqual([link, note, image]);
    expect(captured[2]).toMatchObject({ image: { bytes: PHOTO } });
    // The refused one is still there to be read, until he removes it (RG-06).
    expect(await h.captures.all()).toEqual([
      expect.objectContaining({ clientId: refused, refusal: expect.anything() as unknown }),
    ]);
  });

  test('what is written next comes after all that waits', async () => {
    const folder = tempFolder();
    const [pending, accepted] = [analysed('Attend'), analysed('Reçu')];
    await fill(folder, pending, accepted);
    const h = await setUp(folder);
    const seqs = async () => (await h.queue.pending()).map(({ seq }) => seq);
    const last = Math.max(...(await seqs()));

    await h.queue.setPinned(pending.id, false, 20);

    // Replaced, its row goes to the end under a number never used.
    expect((await h.queue.pending()).at(-1)).toMatchObject({ kind: 'pin', seq: last + 1 });
    expect(new Set(await seqs()).size).toBe(14);
    await h.queue.setUserNote(pending.id, { text: 'Avec le prix.', from: null }, 21);
    expect((await h.queue.pending()).at(-1)).toMatchObject({ kind: 'user_note', seq: last + 2 });
    const row = (kind: string) =>
      h.queueDb.write((tx) =>
        tx.run('INSERT INTO writes (item_id, kind, body, written_ms) VALUES (?, ?, ?, 22)', [
          pending.id,
          kind,
          '{"user_note":"Avec le prix."}',
        ]),
      );
    await expect(row('user_note')).rejects.toThrow(/UNIQUE/);
    await expect(row('unknown')).rejects.toThrow(/CHECK/);
  });

  test('Writes that waited before the title are still there', async () => {
    const folder = tempFolder();
    const item = analysed('Pain sans pétrissage');
    const older = await createQueueVersion7(folder, FINGERPRINT);
    const former = new WriteQueue(older);
    await former.setPinned(item.id, true, 1);
    await former.setUserNote(item.id, { text: 'Avec le four.', from: null }, 2);
    await former.recordPosition(item.id, 0.42, ANALYZED_AT, 3);
    const before = await former.pending();
    await expect(former.setTitle(item.id, 'Trop tôt', 4)).rejects.toThrow(/CHECK/);
    await older.close();

    const h = await setUp(folder);
    await h.queue.setTitle(item.id, 'Le pain du dimanche', 5);

    expect((await h.queue.pending()).slice(0, -1)).toEqual(before);
    h.server.fallback = () => answers.page(lastPage({ items: [item] }, 'T1'));
    h.writes.fallback = accepting;
    await h.engine.sync();
    await h.engine.idle();
    expect(h.writes.requests.map(({ body }) => body)).toEqual([
      { is_pinned: true },
      { user_note: 'Avec le four.', user_note_bases: [null] },
      { read_progress: 0.42 },
      { title: 'Le pain du dimanche' },
    ]);
  });

  test('Writes that waited before the passages are still there', async () => {
    const folder = tempFolder();
    const item = analysed('Pain sans pétrissage');
    const older = await createQueueVersion8(folder, FINGERPRINT);
    const former = new WriteQueue(older);
    await former.setPinned(item.id, true, 1);
    await former.setTitle(item.id, 'Le pain du dimanche', 2);
    await former.recordPosition(item.id, 0.42, ANALYZED_AT, 3);
    const before = await former.pending();
    expect(before.map(({ kind }) => kind)).toEqual(['pin', 'title', 'reading']);
    await older.close();
    const [first, second] = ['Un.', 'Deux.'].map((text, index) =>
      aPassage(item, { path: `steps/${index}`, text }, `${text} De lui.`),
    );

    const h = await setUp(folder);
    await h.queue.setPassage(item.id, first!, 4);
    await h.queue.setPassage(item.id, second!, 5);

    const after = await h.queue.pending();
    expect(after.slice(0, 3)).toEqual(before);
    expect(after.slice(3).map(({ kind, body }) => [kind, body])).toEqual([
      ['passage', { passage: first }],
      ['passage', { passage: second }],
    ]);
    h.server.fallback = () => answers.page(lastPage({ items: [item] }, 'T1'));
    h.writes.fallback = accepting;
    await h.engine.sync();
    await h.engine.idle();
    expect(h.writes.requests.map(({ body }) => body)).toEqual([
      { is_pinned: true },
      { title: 'Le pain du dimanche' },
      { read_progress: 0.42 },
      { passage: first },
      { passage: second },
    ]);
  });

  test('a queue whose writes have all left takes new ones', async () => {
    const folder = tempFolder();
    const older = await createQueueVersion6(folder, FINGERPRINT);
    const item = anItem();
    await new WriteQueue(older).setPinned(item.id, true, 1);
    await new WriteQueue(older).dropItem(item.id);
    await older.close();

    const h = await setUp(folder);
    await h.queue.setPinned(item.id, true, 2);
    await h.queue.setPinned(item.id, false, 3);

    expect(await h.queue.pending()).toEqual([
      expect.objectContaining({ body: { is_pinned: false } }),
    ]);
  });

  test.each(FORMER_QUEUES.map((create, index) => [index + 1, create] as const))(
    'A queue of the first version is brought up to date (version %i)',
    async (_version, create) => {
      const folder = tempFolder();
      const item = anItem();
      const older = await create(folder, FINGERPRINT);
      await new WriteQueue(older).setPinned(item.id, true, 1);
      await older.close();

      const h = await setUp(folder);
      h.server.fallback = () => answers.page(lastPage({ items: [item] }, 'T1'));
      h.writes.fallback = () => writeAnswers.ok(item);
      await h.engine.sync();
      await h.engine.idle();

      expect(h.writes.requests.map((seen) => [sentTo(seen), seen.body])).toEqual([
        [`PATCH /api/items/${item.id}`, { is_pinned: true }],
      ]);
      await closeApp(h);
    },
  );

  test('a migration cut in its middle leaves the former queue whole', async () => {
    const folder = tempFolder();
    await fill(folder, analysed('Attend'), analysed('Reçu'));
    const before = await reopened(folder, rowsOf);

    // Killed once the rows are copied, before the version is written: nothing after it runs either.
    await reopened(folder, async (real) => {
      const { db, faults } = faultyDb(real);
      faults.failExec = (sql) => sql.startsWith('PRAGMA user_version');
      await expect(openQueue(db, FINGERPRINT)).rejects.toThrow('Injected failure');
    });

    expect(await reopened(folder, rowsOf)).toEqual(before);
    const h = await setUp(folder);
    expect(await rowsOf(h.queueDb)).toEqual(before);
  });
});

describe('A new version of the queue keeps what waits in it', () => {
  /** Whether the disk refuses the copy of the writes, once: emptied, the queue would then fit. */
  const withoutRoomOnce = (real: CacheDb): CacheDb => {
    const { db, faults } = faultyDb(real);
    let refusals = 1;
    faults.failExec = (sql) => sql.includes('writes_7') && refusals-- > 0;
    return db;
  };

  /** The app opened on the files of `folder`, on a disk without room for the migration. */
  function withoutRoom(folder: string) {
    const writes = new FakeWrites();
    const engine = createSyncEngine({
      openDb: () => openTestCopy(folder),
      openQueue: () =>
        openQueueInCaches(
          '/var/mobile/X/Documents/SQLite',
          async () => withoutRoomOnce(openNodeCacheDb(join(folder, QUEUE_FILE))),
          FINGERPRINT,
        ),
      client: new FakeSyncServer().client,
      writeClient: writes.client,
      ...imageOptions(),
    });
    return { engine, writes };
  }

  test('A migration that fails loses no capture', async () => {
    const folder = tempFolder();
    const [pending, accepted] = [analysed('Attend'), analysed('Reçu')];
    const [link, note, image] = await fill(folder, pending, accepted);
    const before = await reopened(folder, rowsOf);
    const photo = `captures/${imageFileName(image!, 'png')}`;
    expect(cacheFiles()).toContain(photo);
    const { engine, writes } = withoutRoom(folder);

    await engine.sync();
    await engine.idle();

    // « Copie locale indisponible », everything still there.
    expect(engine.getState()).toEqual({ kind: 'unavailable', lastSuccessMs: null });
    expect(writes.requests).toEqual([]);
    expect(await reopened(folder, rowsOf)).toEqual(before);
    expect(cacheFiles()).toContain(photo);

    const h = await setUp(folder);
    h.server.follows.kept = [];
    h.server.fallback = () => answers.page(lastPage({ items: [pending, accepted] }, 'T1'));
    h.writes.fallback = accepting;
    await h.engine.sync();
    await h.engine.idle();

    const captured = h.writes.requests.slice(-3).map(({ body }) => body as { client_id: string });
    expect(captured.map((body) => body.client_id)).toEqual([link, note, image]);
    expect(captured[2]).toMatchObject({ image: { bytes: PHOTO } });
  });

  test('A migration that fails loses no change', async () => {
    const folder = tempFolder();
    const item = analysed('Attend');
    const older = await createQueueVersion6(folder, FINGERPRINT);
    await new WriteQueue(older).setAnnotations(item.id, 'À relire.', 1);
    await older.close();
    const { engine } = withoutRoom(folder);

    await engine.sync();
    await engine.idle();
    expect(engine.getState()).toEqual({ kind: 'unavailable', lastSuccessMs: null });

    const h = await setUp(folder);
    h.server.fallback = () => answers.page(lastPage({ items: [item] }, 'T1'));
    h.writes.fallback = accepting;
    await h.engine.sync();
    await h.engine.idle();
    expect(h.writes.requests.map((seen) => [sentTo(seen), seen.body])).toEqual([
      [`PATCH /api/items/${item.id}`, { annotations: 'À relire.' }],
    ]);
  });

  const aCapture = async (db: CacheDb) => {
    const captures = new CaptureQueue(db);
    const clientId = await captures.newId(1);
    await captures.add(
      {
        clientId,
        kind: 'note',
        body: { note: 'Idée', is_private: false, client_id: clientId, source: 'manual' },
      },
      { capturedMs: 1, knownMs: null },
    );
    return { captures, seq: (await captures.all())[0]?.seq ?? -1 };
  };

  /** What `write` puts in a queue of version 6, and what is left of it once its migration failed. */
  async function afterFailure(write: (db: CacheDb) => Promise<void>, fingerprint = FINGERPRINT) {
    const folder = tempFolder();
    const older = await createQueueVersion6(folder, FINGERPRINT);
    await write(older);
    await older.close();
    const before = await reopened(folder, rowsOf);
    expect(Object.values(before).flat()).not.toEqual([]);
    const failure = await reopened(folder, (db) =>
      openQueue(withoutRoomOnce(db), fingerprint).then(
        () => null,
        (error: Error) => error.message,
      ),
    );
    return { before, failure, after: await reopened(folder, rowsOf) };
  }

  test.each<[string, (db: CacheDb) => Promise<void>]>([
    [
      'a refused capture',
      async (db) => {
        const { captures, seq } = await aCapture(db);
        await captures.refuse(seq, 400, 'Refusée.');
      },
    ],
    ['a pin', (db) => new WriteQueue(db).setPinned(LINE, true, 1)],
    [
      'a change of the shopping list',
      async (db) => {
        await new ShoppingQueue(db).add([{ id: LINE, remove: { ids: [LINE] } }], 1);
      },
    ],
    [
      'a gesture on a follow',
      async (db) => {
        await new FollowWrites(db).change(FOLLOW, true, 1);
      },
    ],
  ])('a queue that cannot be migrated is left as it was with %s', async (_what, write) => {
    const { before, failure, after } = await afterFailure(write);

    expect(failure).toBe('Injected failure');
    expect(after).toEqual(before);
  });

  test('a queue that cannot be migrated is emptied when the server has all, readings apart', async () => {
    const { failure, after } = await afterFailure(async (db) => {
      const queue = new WriteQueue(db);
      await queue.setPinned(LINE, true, 1);
      const [pin] = await queue.pending();
      await queue.accept(pin?.seq ?? -1, 2);
      await queue.forceReadStatus(LINE, 'to_read', 3);
      await queue.recordPosition(LINE, 0.4, ANALYZED_AT, 4);
      const { captures, seq } = await aCapture(db);
      await captures.accept(seq, 5, LINE);
      const follows = new FollowWrites(db);
      await follows.change(FOLLOW, true, 6);
      await follows.accept((await follows.all())[0]?.seq ?? -1, 7);
      await new EditionReads(db).add(DAY, 8);
      await new StoryMarks(db).mark(STORY, { read: true }, 9);
    });

    expect(failure).toBeNull();
    expect(Object.values(after).flat()).toEqual([]);
  });

  test('a queue of another token that cannot be migrated is emptied: nothing of it may leave', async () => {
    const { failure, after } = await afterFailure(
      async (db) => {
        await aCapture(db);
        await new WriteQueue(db).setPinned(LINE, true, 1);
      },
      copyFingerprint(TEST_SERVER_URL, 'token-b-0123456789abcdef0123456789'),
    );

    expect(failure).toBeNull();
    expect(Object.values(after).flat()).toEqual([]);
  });
});

/** Opens the file of the queue alone, without the app: `read` of it, then closed. */
async function reopened<T>(folder: string, read: (db: CacheDb) => Promise<T>): Promise<T> {
  const db = openNodeCacheDb(join(folder, QUEUE_FILE));
  try {
    return await read(db);
  } finally {
    await db.close();
  }
}
