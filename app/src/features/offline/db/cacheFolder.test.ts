import { mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import {
  FakeSyncServer,
  TEST_SERVER_URL,
  TEST_TOKEN,
} from '@/features/offline/__fixtures__/fakeServer';
import { faultyDb } from '@/features/offline/__fixtures__/faultyDb';
import { tearDown, tempFolder } from '@/features/offline/__fixtures__/harness';
import { copyFingerprint } from '@/features/offline/schema';
import { createSyncEngine } from '@/features/offline/sync';
import { openNodeCacheDb } from '@/features/offline/testing/nodeCacheDb';

import { cacheFolderFrom } from './cacheFolder';
import { COPY_FILE_NAME, openCopyInCaches } from './openCopyInCaches';

afterEach(tearDown);

const FINGERPRINT = copyFingerprint(TEST_SERVER_URL, TEST_TOKEN);

/** Opens the copy's file in `folder` on node:sqlite, creating the folder as expo-sqlite does. */
const openAtNode = jest.fn(async (folder: string) => {
  mkdirSync(folder, { recursive: true });
  return openNodeCacheDb(join(folder, COPY_FILE_NAME));
});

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
      client: server.client,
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
      client: server.client,
    });

    expect(await engine.database()).toBeNull();
    await engine.sync();

    expect(faults).toMatchObject({ closed: true });
    expect(server.requests).toHaveLength(0);
    expect(engine.getState()).toEqual({ kind: 'unavailable', lastSuccessMs: null });
  });
});
