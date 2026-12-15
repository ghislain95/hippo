import { mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import {
  FakeSyncServer,
  TEST_SERVER_URL,
  TEST_TOKEN,
} from '@/features/offline/__fixtures__/fakeServer';
import { faultyDb } from '@/features/offline/__fixtures__/faultyDb';
import { imageOptions, tearDown, tempFolder } from '@/features/offline/__fixtures__/harness';
import { copyFingerprint } from '@/features/offline/schema';
import { createSyncEngine } from '@/features/offline/sync';
import { openNodeCacheDb } from '@/features/offline/testing/nodeCacheDb';

import { FakeWrites } from '@/testing/fakeWrites';

import { cacheFolderFrom } from './cacheFolder';
import { COPY_FILE_NAME, openCopyInCaches } from './openCopyInCaches';
import { openQueueInCaches, QUEUE_FILE_NAME } from './openQueueInCaches';

afterEach(tearDown);

const FINGERPRINT = copyFingerprint(TEST_SERVER_URL, TEST_TOKEN);

/** Opens the copy's file in `folder` on node:sqlite, creating the folder as expo-sqlite does. */
const openAtNode = jest.fn(async (folder: string) => {
  mkdirSync(folder, { recursive: true });
  return openNodeCacheDb(join(folder, COPY_FILE_NAME));
});

/** Opens the queue's file in `folder` on node:sqlite. */
const openQueueAt = async (folder: string) => {
  mkdirSync(folder, { recursive: true });
  return openNodeCacheDb(join(folder, QUEUE_FILE_NAME));
};

beforeEach(() => openAtNode.mockClear());

describe("The copy is never in the iPhone's backup", () => {
  test('The copy goes to the caches folder', async () => {
    expect(cacheFolderFrom('/var/mobile/Containers/Data/Application/X/Documents/SQLite')).toBe(
      '/var/mobile/Containers/Data/Application/X/Library/Caches/SQLite',
    );

    const app = tempFolder();
    const db = await openCopyInCaches(join(app, 'Documents', 'SQLite'), openAtNode, FINGERPRINT);

    expect(openAtNode).toHaveBeenCalledWith(join(app, 'Library', 'Caches', 'SQLite'));
    expect(readdirSync(join(app, 'Library', 'Caches', 'SQLite'))).toContain(COPY_FILE_NAME);
    expect(readdirSync(app)).not.toContain('Documents');
    await db?.close();
  });

  test('An unexpected default folder is refused', async () => {
    for (const folder of [
      '/var/mobile/Containers/Data/Application/X/Library/SQLite',
      '/var/mobile/Containers/Data/Application/X/Documents',
      'Documents/SQLite',
      '/var/mobile/Containers/Data/Application/X/Documents/SQLite/Other',
      '',
      null,
      undefined,
    ]) {
      expect(cacheFolderFrom(folder)).toBeNull();
    }

    const server = new FakeSyncServer();
    const engine = createSyncEngine({
      openDb: () => openCopyInCaches('/var/mobile/X/Library/SQLite', openAtNode, FINGERPRINT),
      openQueue: () => openQueueInCaches('/var/mobile/X/Library/SQLite', openAtNode, FINGERPRINT),
      client: server.client,
      writeClient: new FakeWrites().client,
      ...imageOptions(),
    });
    await engine.sync();

    expect(openAtNode).not.toHaveBeenCalled();
    expect(server.requests).toHaveLength(0);
    expect(engine.getState()).toEqual({ kind: 'unavailable', lastSuccessMs: null });
  });
});

describe('A copy whose schema cannot be created', () => {
  test('is closed and leaves the state copy unavailable', async () => {
    const app = tempFolder();
    let faults: ReturnType<typeof faultyDb>['faults'] | null = null;
    // An SQLite without FTS5: the creation of the index fails.
    const openWithoutFts5 = async (folder: string) => {
      const opened = faultyDb(await openAtNode(folder));
      opened.faults.failExec = (sql) => sql.includes('CREATE VIRTUAL TABLE');
      faults = opened.faults;
      return opened.db;
    };
    const server = new FakeSyncServer();
    const engine = createSyncEngine({
      openDb: () =>
        openCopyInCaches(join(app, 'Documents', 'SQLite'), openWithoutFts5, FINGERPRINT),
      openQueue: () =>
        openQueueInCaches(join(app, 'Documents', 'SQLite'), openQueueAt, FINGERPRINT),
      client: server.client,
      writeClient: new FakeWrites().client,
      ...imageOptions(),
    });

    expect(await engine.database()).toBeNull();
    await engine.sync();

    expect(faults).toMatchObject({ closed: true });
    expect(server.requests).toHaveLength(0);
    expect(engine.getState()).toEqual({ kind: 'unavailable', lastSuccessMs: null });
  });
});

describe('A queue that cannot be opened', () => {
  test('leaves the copy unavailable, whatever the copy', async () => {
    const app = tempFolder();
    const server = new FakeSyncServer();
    // A queue whose every write fails (an injected failure, as a full disk): its schema can be
    // created neither the first time nor after its tables are dropped.
    const openBrokenQueue = async (folder: string) => {
      const opened = faultyDb(await openQueueAt(folder));
      opened.faults.beforeWrite = () => {
        throw new Error('Injected failure');
      };
      return opened.db;
    };
    let copyFaults: ReturnType<typeof faultyDb>['faults'] | null = null;
    const openCopyAt = async (folder: string) => {
      const opened = faultyDb(await openAtNode(folder));
      copyFaults = opened.faults;
      return opened.db;
    };
    const engine = createSyncEngine({
      openDb: () => openCopyInCaches(join(app, 'Documents', 'SQLite'), openCopyAt, FINGERPRINT),
      openQueue: () =>
        openQueueInCaches(join(app, 'Documents', 'SQLite'), openBrokenQueue, FINGERPRINT),
      client: server.client,
      writeClient: new FakeWrites().client,
      ...imageOptions(),
    });

    expect(await engine.database()).toBeNull();
    await engine.sync();

    expect(server.requests).toHaveLength(0);
    expect(engine.getState()).toEqual({ kind: 'unavailable', lastSuccessMs: null });
    // The copy opened first is closed: the engine holds both or neither.
    expect(copyFaults).toMatchObject({ closed: true });
  });
});
