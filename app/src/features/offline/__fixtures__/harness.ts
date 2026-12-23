// A copy and its queue of writes on two real SQLite files of one temporary folder (node:sqlite),
// its sync engine on a fake server, its writes on another one, and a fake clock. The starting
// state of a test is set by syncing fake pages and by the app's own write methods, never by SQL
// (testing.md; item-fiche design D17). The images of the captures are on the file system's fake,
// which outlives `setUp` as a phone's disk does, until `tearDown`; their upload reaches the server
// of the writes (app-capture design D4, D7).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createImageUpload } from '@/api/upload';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { captureFiles } from '@/features/offline/queue/captureFiles';
import { CaptureQueue } from '@/features/offline/queue/CaptureQueue';
import { EditionReads } from '@/features/offline/queue/EditionReads';
import { FollowWrites } from '@/features/offline/queue/FollowWrites';
import { openQueue } from '@/features/offline/queue/queueSchema';
import { ShoppingQueue } from '@/features/offline/queue/ShoppingQueue';
import { StoryMarks } from '@/features/offline/queue/StoryMarks';
import { WriteQueue } from '@/features/offline/queue/WriteQueue';
import { copyFingerprint, openCopy } from '@/features/offline/schema';
import {
  createSyncEngine,
  readSyncState,
  type SyncEngine,
  type SyncEngineOptions,
} from '@/features/offline/sync';
import { openNodeCacheDb } from '@/features/offline/testing/nodeCacheDb';
import { answerUploadsWith, resetFileSystem } from '@/testing/fakeFileSystem';
import { FakeWrites } from '@/testing/fakeWrites';
import { resetThemeChoice } from '@/testing/themeChoiceMemory';

import { answers, FakeSyncServer, TEST_SERVER_URL, TEST_TOKEN } from './fakeServer';
import { lastPage, type SyncPage } from './builders';

jest.mock(
  'expo-file-system',
  () =>
    jest.requireActual<typeof import('@/testing/fakeFileSystem')>('@/testing/fakeFileSystem')
      .fakeFileSystemModule,
);

export const COPY_FILE = 'hippo-cache.db';
export const QUEUE_FILE = 'hippo-writes.db';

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

/** Opens the queue of writes of `folder` as the app does, for the given token. */
export async function openTestQueue(folder: string, token: string = TEST_TOKEN): Promise<CacheDb> {
  const db = openNodeCacheDb(join(folder, QUEUE_FILE));
  databases.push(db);
  await openQueue(db, copyFingerprint(TEST_SERVER_URL, token));
  return db;
}

/** The app's own images and upload, on the file system's fake, for an engine of a test. */
export function imageOptions(
  token: string = TEST_TOKEN,
): Pick<SyncEngineOptions, 'captureFiles' | 'uploadImage'> {
  return {
    captureFiles,
    uploadImage: createImageUpload({ baseUrl: TEST_SERVER_URL, token }),
  };
}

export type Clock = { ms: number };

export type Harness = {
  folder: string;
  db: CacheDb;
  /** The queue's file, beside the copy. */
  queueDb: CacheDb;
  /** The queue, to read it and to write it as the app's writes do. */
  queue: WriteQueue;
  /** The captures of the queue, to read them. */
  captures: CaptureQueue;
  /** The editions finished of the queue, to read them, and to write one as a killed app did. */
  editionReads: EditionReads;
  /** The changes of the shopping list of the queue, to read them. */
  shopping: ShoppingQueue;
  /**
   * The gestures on the followed events of the queue, to read them, and to write one as a killed
   * app did.
   */
  follows: FollowWrites;
  /** The marks of the events of the queue, to read them, and to write one as a killed app did. */
  marks: StoryMarks;
  server: FakeSyncServer;
  /** The server of what the replay sends: the item writes and the captures, images included. */
  writes: FakeWrites;
  engine: SyncEngine;
  clock: Clock;
};

/**
 * A copy and its queue opened for `token`, its engine, fake servers reached with that token and
 * a clock at 2026-12-02 10:00 UTC.
 */
export async function setUp(
  folder: string = tempFolder(),
  token: string = TEST_TOKEN,
): Promise<Harness> {
  const db = await openTestCopy(folder, token);
  const queueDb = await openTestQueue(folder, token);
  const server = new FakeSyncServer(token);
  const writes = new FakeWrites(token);
  answerUploadsWith(writes.receiveUpload);
  const clock: Clock = { ms: Date.parse('2026-12-02T10:00:00Z') };
  const engine = createSyncEngine({
    openDb: async () => db,
    openQueue: async () => queueDb,
    client: server.client,
    writeClient: writes.client,
    ...imageOptions(token),
    now: () => clock.ms,
  });
  return {
    folder,
    db,
    queueDb,
    queue: new WriteQueue(queueDb),
    captures: new CaptureQueue(queueDb),
    editionReads: new EditionReads(queueDb),
    shopping: new ShoppingQueue(queueDb),
    follows: new FollowWrites(queueDb),
    marks: new StoryMarks(queueDb),
    server,
    writes,
    engine,
    clock,
  };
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

/**
 * Puts in the queue a write of the category as an app older than the other categories made it: the
 * main one alone. The app of today cannot write it.
 */
export async function writtenByAnOlderApp(
  h: Harness,
  itemId: string,
  body: { category_id: number | null },
): Promise<void> {
  await h.queueDb.write((tx) =>
    tx.run("INSERT INTO writes (item_id, kind, body, written_ms) VALUES (?, 'category', ?, ?)", [
      itemId,
      JSON.stringify(body),
      h.clock.ms,
    ]),
  );
}

/** Ends the app of `h`, its files left; `setUp(h.folder)` opens it again. */
export async function closeApp(h: Harness): Promise<void> {
  await h.engine.idle();
  await h.db.close();
  await h.queueDb.close();
}

/**
 * Closes the copies and queues and removes the folders of the test; forgets the theme choice
 * `renderApp` kept in memory, and the files of the phone.
 */
export async function tearDown(): Promise<void> {
  resetThemeChoice();
  resetFileSystem();
  for (const db of databases.splice(0)) {
    await db.close().catch(() => undefined);
  }
  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
}
