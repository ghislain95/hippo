import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { anItem } from '@/features/offline/__fixtures__/builders';
import { TEST_SERVER_URL } from '@/features/offline/__fixtures__/fakeServer';
import { faultyDb } from '@/features/offline/__fixtures__/faultyDb';
import {
  QUEUE_FILE,
  setUp,
  syncLast,
  tearDown,
  tempFolder,
} from '@/features/offline/__fixtures__/harness';
import {
  createQueueVersion1,
  createQueueVersion2,
  createQueueVersion3,
  createQueueVersion4,
  createQueueVersion5,
} from '@/features/offline/__fixtures__/olderQueue';
import { cacheFolderFrom } from '@/features/offline/db/cacheFolder';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { COPY_FILE_NAME, openCopyInCaches } from '@/features/offline/db/openCopyInCaches';
import { openQueueInCaches, QUEUE_FILE_NAME } from '@/features/offline/db/openQueueInCaches';
import { copyFingerprint } from '@/features/offline/schema';
import { openNodeCacheDb } from '@/features/offline/testing/nodeCacheDb';

import { CaptureQueue } from './CaptureQueue';
import { openQueue, QUEUE_VERSION } from './queueSchema';
import { WriteQueue } from './WriteQueue';

afterEach(tearDown);

const TOKEN_A = 'token-a-0123456789abcdef0123456789';
const TOKEN_B = 'token-b-0123456789abcdef0123456789';
const TABLES = [
  'captures',
  'edition_reads',
  'follow_writes',
  'queue_state',
  'shopping_changes',
  'story_marks',
  'writes',
];
const opened: CacheDb[] = [];

afterEach(async () => {
  for (const db of opened.splice(0)) {
    await db.close().catch(() => undefined);
  }
});

/** Opens `fileName` in `folder` on node:sqlite, creating the folder as expo-sqlite does. */
const openAtNode = (fileName: string) => async (folder: string) => {
  mkdirSync(folder, { recursive: true });
  const db = openNodeCacheDb(join(folder, fileName));
  opened.push(db);
  return db;
};

async function versionOf(db: CacheDb): Promise<number> {
  return (await db.first<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;
}

describe('The queue lives next to the copy, out of the backups, bound to its token', () => {
  test('The queue goes to the caches folder next to the copy', async () => {
    expect(cacheFolderFrom('/var/mobile/Containers/Data/Application/X/Documents/SQLite')).toBe(
      '/var/mobile/Containers/Data/Application/X/Library/Caches/SQLite',
    );
    const app = tempFolder();
    const fingerprint = copyFingerprint(TEST_SERVER_URL, TOKEN_A);
    const defaultFolder = join(app, 'Documents', 'SQLite');

    const copy = await openCopyInCaches(defaultFolder, openAtNode(COPY_FILE_NAME), fingerprint);
    const queue = await openQueueInCaches(defaultFolder, openAtNode(QUEUE_FILE_NAME), fingerprint);

    const caches = join(app, 'Library', 'Caches', 'SQLite');
    expect(QUEUE_FILE_NAME).toBe('hippo-writes.db');
    expect(readdirSync(caches)).toEqual(expect.arrayContaining([COPY_FILE_NAME, QUEUE_FILE_NAME]));
    expect(readdirSync(app)).not.toContain('Documents');
    expect(queue).not.toBeNull();
    expect(copy).not.toBeNull();
    expect(await versionOf(queue as CacheDb)).toBe(QUEUE_VERSION);
    expect(QUEUE_VERSION).toBe(6);
  });

  test('An unexpected default folder opens no queue', async () => {
    const openAt = jest.fn(openAtNode(QUEUE_FILE_NAME));

    const queue = await openQueueInCaches('/var/mobile/X/Library/SQLite', openAt, 'f');

    expect(queue).toBeNull();
    expect(openAt).not.toHaveBeenCalled();
  });

  test('A queue filled for another token is emptied', async () => {
    const folder = tempFolder();
    const item = anItem();
    const withA = await setUp(folder, TOKEN_A);
    await syncLast(withA, { items: [item] }, 'T1');
    await withA.queue.setPinned(item.id, true, withA.clock.ms);
    expect(await withA.queue.pending()).toHaveLength(1);
    await withA.queueDb.close();
    await withA.db.close();

    const h = await setUp(folder, TOKEN_B);
    await syncLast(h, { items: [item] }, 'T2');
    await h.engine.idle();

    expect(await h.queue.pending()).toEqual([]);
    expect(h.writes.requests).toEqual([]);
    const encode = (text: string) => new TextEncoder().encode(text);
    for (const file of readdirSync(folder)) {
      const bytes = readFileSync(join(folder, file));
      for (const marker of [TOKEN_A, TOKEN_B]) {
        expect(indexOf(bytes, encode(marker))).toBe(-1);
      }
    }
  });

  test('A queue of a newer version is recreated empty at the current version', async () => {
    const folder = tempFolder();
    const fingerprint = copyFingerprint(TEST_SERVER_URL, TOKEN_A);
    const first = openNodeCacheDb(join(folder, QUEUE_FILE));
    opened.push(first);
    await openQueue(first, fingerprint);
    await new WriteQueue(first).setPinned('01JB8Z6Q4M1X2Y3Z4A00000001', true, 1);
    // A later build's queue: another version, another table.
    await first.write(async (tx) => {
      await tx.exec('CREATE TABLE later_writes (n INTEGER) STRICT');
      await tx.exec('PRAGMA user_version = 7');
    });
    await first.close();

    const db = openNodeCacheDb(join(folder, QUEUE_FILE));
    opened.push(db);
    await openQueue(db, fingerprint);

    expect(await versionOf(db)).toBe(QUEUE_VERSION);
    expect(await new WriteQueue(db).pending()).toEqual([]);
    expect(await new CaptureQueue(db).all()).toEqual([]);
    expect(await tablesIn(db)).toEqual(TABLES);
  });
});

describe('A new version of the queue keeps what waits in it', () => {
  const ITEM = '01JB8Z6Q4M1X2Y3Z4A00000001';
  const FINGERPRINT = copyFingerprint(TEST_SERVER_URL, TOKEN_A);

  /** A queue of version 1 holding a pending pin and an accepted one, closed. */
  async function queueOfVersion1(): Promise<string> {
    const folder = tempFolder();
    const db = await createQueueVersion1(folder, FINGERPRINT);
    opened.push(db);
    const queue = new WriteQueue(db);
    await queue.setAnnotations(ITEM, 'Note.', 1);
    await queue.setPinned(ITEM, true, 2);
    const [annotations] = await queue.pending();
    await queue.accept(annotations?.seq ?? -1, 5);
    await db.close();
    return folder;
  }

  test('an older queue is migrated, its pending and accepted writes kept', async () => {
    const folder = await queueOfVersion1();
    const db = openNodeCacheDb(join(folder, QUEUE_FILE));
    opened.push(db);
    expect(await versionOf(db)).toBe(1);
    const before = await new WriteQueue(db).pending();

    await openQueue(db, FINGERPRINT);

    expect(await versionOf(db)).toBe(QUEUE_VERSION);
    expect(before.map((write) => [write.kind, write.acceptedMs])).toEqual([
      ['annotations', 5],
      ['pin', null],
    ]);
    expect(await new WriteQueue(db).pending()).toEqual(before);
    expect(await new CaptureQueue(db).all()).toEqual([]);
  });

  test('an older queue gets the schema of a new one: an entry is never edited', async () => {
    const schemaOf = async (db: CacheDb) => {
      const rows = await db.all<{ name: string; sql: string | null }>(
        'SELECT name, sql FROM sqlite_master ORDER BY name',
      );
      return rows.map(({ name, sql }) => [name, sql?.replace(/\s+/g, ' ')]);
    };
    const older = openNodeCacheDb(join(await queueOfVersion1(), QUEUE_FILE));
    const fresh = openNodeCacheDb(join(tempFolder(), QUEUE_FILE));
    const second = await createQueueVersion2(tempFolder(), FINGERPRINT);
    const third = await createQueueVersion3(tempFolder(), FINGERPRINT);
    const fourth = await createQueueVersion4(tempFolder(), FINGERPRINT);
    const fifth = await createQueueVersion5(tempFolder(), FINGERPRINT);
    opened.push(older, fresh, second, third, fourth, fifth);

    await openQueue(older, FINGERPRINT);
    await openQueue(second, FINGERPRINT);
    await openQueue(third, FINGERPRINT);
    await openQueue(fourth, FINGERPRINT);
    await openQueue(fifth, FINGERPRINT);
    await openQueue(fresh, FINGERPRINT);

    expect(await schemaOf(older)).toEqual(await schemaOf(fresh));
    expect(await schemaOf(second)).toEqual(await schemaOf(fresh));
    expect(await schemaOf(third)).toEqual(await schemaOf(fresh));
    expect(await schemaOf(fourth)).toEqual(await schemaOf(fresh));
    expect(await schemaOf(fifth)).toEqual(await schemaOf(fresh));
  });

  test('a migration that fails recreates the queue, empty', async () => {
    const folder = await queueOfVersion1();
    const real = openNodeCacheDb(join(folder, QUEUE_FILE));
    opened.push(real);
    const { db, faults } = faultyDb(real);
    let failures = 1;
    faults.failExec = (sql) => sql.includes('CREATE TABLE captures') && failures-- > 0;

    await openQueue(db, FINGERPRINT);

    expect(await versionOf(real)).toBe(QUEUE_VERSION);
    expect(await new WriteQueue(real).pending()).toEqual([]);
    expect(await tablesIn(real)).toEqual(TABLES);
  });

  test('a queue opened again at the same version keeps its captures', async () => {
    const folder = tempFolder();
    const first = openNodeCacheDb(join(folder, QUEUE_FILE));
    opened.push(first);
    await openQueue(first, FINGERPRINT);
    await aQueuedNote(first);
    await first.close();

    const db = openNodeCacheDb(join(folder, QUEUE_FILE));
    opened.push(db);
    await openQueue(db, FINGERPRINT);

    expect(await new CaptureQueue(db).all()).toHaveLength(1);
  });

  test('another token empties the captures with the writes', async () => {
    const folder = tempFolder();
    const first = openNodeCacheDb(join(folder, QUEUE_FILE));
    opened.push(first);
    await openQueue(first, FINGERPRINT);
    await aQueuedNote(first);
    await first.close();

    const db = openNodeCacheDb(join(folder, QUEUE_FILE));
    opened.push(db);
    await openQueue(db, copyFingerprint(TEST_SERVER_URL, TOKEN_B));

    expect(await new CaptureQueue(db).all()).toEqual([]);
  });
});

async function aQueuedNote(db: CacheDb): Promise<void> {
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
}

async function tablesIn(db: CacheDb): Promise<string[]> {
  const tables = await db.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  );
  return tables.map((table) => table.name);
}

function indexOf(haystack: Uint8Array, needle: Uint8Array): number {
  outer: for (let i = 0; i + needle.length <= haystack.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) {
        continue outer;
      }
    }
    return i;
  }
  return -1;
}
