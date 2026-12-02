// A copy on a real SQLite file in a temporary folder (node:sqlite), its sync engine on a fake
// server, and a fake clock. The starting state of a test is set by syncing fake pages, never by
// SQL (testing.md).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { CacheDb } from '@/features/offline/db/CacheDb';
import { copyFingerprint, openCopy } from '@/features/offline/schema';
import { createSyncEngine, readSyncState, type SyncEngine } from '@/features/offline/sync';
import { openNodeCacheDb } from '@/features/offline/testing/nodeCacheDb';

import { answers, FakeSyncServer, TEST_SERVER_URL, TEST_TOKEN } from './fakeServer';
import { lastPage, type SyncPage } from './builders';

export const COPY_FILE = 'hippo-cache.db';

const folders: string[] = [];
const databases: CacheDb[] = [];

/** A new empty temporary folder, removed after the test. */
export function tempFolder(): string {
  const folder = mkdtempSync(join(tmpdir(), 'hippo-offline-'));
  folders.push(folder);
  return folder;
}

/** Opens the copy of `folder` as the app does, for the given token. */
export async function openTestCopy(folder: string, token: string = TEST_TOKEN): Promise<CacheDb> {
  const db = openNodeCacheDb(join(folder, COPY_FILE));
  databases.push(db);
  await openCopy(db, copyFingerprint(TEST_SERVER_URL, token));
  return db;
}

export type Clock = { ms: number };

export type Harness = {
  folder: string;
  db: CacheDb;
  server: FakeSyncServer;
  engine: SyncEngine;
  clock: Clock;
};

/**
 * A copy opened for `token`, its engine, a fake server reached with that token and a clock at
 * 2026-12-02 10:00 UTC.
 */
export async function setUp(
  folder: string = tempFolder(),
  token: string = TEST_TOKEN,
): Promise<Harness> {
  const db = await openTestCopy(folder, token);
  const server = new FakeSyncServer(token);
  const clock: Clock = { ms: Date.parse('2026-12-02T10:00:00Z') };
  const engine = createSyncEngine({
    openDb: async () => db,
    client: server.client,
    now: () => clock.ms,
  });
  return { folder, db, server, engine, clock };
}

/** Fills the copy by a full sync answering `pages`; resolves when the sync has ended. */
export async function syncPages(h: Harness, ...pages: SyncPage[]): Promise<void> {
  h.server.answer(...pages.map(answers.page));
  await h.engine.sync();
}

/** Syncs one last page holding `content`, with `token`. */
export async function syncLast(
  h: Harness,
  content: Parameters<typeof lastPage>[0],
  token: string,
): Promise<void> {
  await syncPages(h, lastPage(content, token));
}

export async function storedToken(db: CacheDb): Promise<string | null> {
  return (await readSyncState(db)).syncToken;
}

/** Closes the databases and removes the folders of the test. */
export async function tearDown(): Promise<void> {
  for (const db of databases.splice(0)) {
    await db.close().catch(() => undefined);
  }
  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
}
