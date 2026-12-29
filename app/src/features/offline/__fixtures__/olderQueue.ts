// A queue of each former version, as the builds before app-capture (version 1), news-today (2),
// shopping-list (3), news-follow (4), edition-redesign (5), capture-note (6), item-title (7) and
// fiche-passages (8) created it: the SQL below is what they shipped, frozen here apart from the app's migrations, so that editing a
// shipped entry fails a test. The state of a test is then written by the app's own methods (testing.md).
import { join } from 'node:path';

import type { CacheDb } from '@/features/offline/db/CacheDb';
import { openNodeCacheDb } from '@/features/offline/testing/nodeCacheDb';

import { QUEUE_FILE } from './harness';

/** Never edited: the schema of `queueSchema.ts` at commit 4aeb383, version 1. */
const VERSION_1 = `
  CREATE TABLE queue_state (id INTEGER PRIMARY KEY CHECK (id = 1), fingerprint TEXT) STRICT;
  INSERT INTO queue_state (id) VALUES (1);
  CREATE TABLE writes (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('pin', 'annotations', 'category', 'content_type', 'tags', 'unread', 'reading')),
    body TEXT NOT NULL,
    analyzed_at TEXT,
    written_ms INTEGER NOT NULL,
    accepted_ms INTEGER,
    UNIQUE (item_id, kind)
  ) STRICT;`;

/** Never edited: what version 2 of `queueSchema.ts` added, at commit be5378e. */
const VERSION_2 = `
  CREATE TABLE captures (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL CHECK (kind IN ('link', 'note', 'image')),
    body TEXT NOT NULL,
    image TEXT CHECK (image IN ('heic', 'png', 'webp', 'jpeg')),
    size INTEGER,
    captured_ms INTEGER NOT NULL,
    attempted INTEGER NOT NULL DEFAULT 0 CHECK (attempted IN (0, 1)),
    accepted_ms INTEGER,
    item_id TEXT,
    known_ms INTEGER,
    refused_status INTEGER,
    refused_detail TEXT,
    CHECK ((kind = 'image') = (image IS NOT NULL AND size IS NOT NULL))
  ) STRICT;`;

/** Never edited: what version 3 of `queueSchema.ts` added, at commit 06e5eec. */
const VERSION_3 = `
  CREATE TABLE edition_reads (
    date TEXT PRIMARY KEY,
    written_ms INTEGER NOT NULL,
    accepted_ms INTEGER
  ) STRICT;`;

/** Never edited: what version 4 of `queueSchema.ts` added, at commit 5df0c93. */
const VERSION_4 = `
  CREATE TABLE shopping_changes (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    body TEXT NOT NULL,
    written_ms INTEGER NOT NULL
  ) STRICT;`;

/** Never edited: what version 5 of `queueSchema.ts` added, at commit aff4f01. */
const VERSION_5 = `
  CREATE TABLE follow_writes (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    follow_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('follow', 'stop', 'resume')),
    body TEXT NOT NULL,
    written_ms INTEGER NOT NULL,
    accepted_ms INTEGER
  ) STRICT;`;

/** Never edited: what version 6 of `queueSchema.ts` added, at commit c30933b. */
const VERSION_6 = `
  CREATE TABLE story_marks (
    date TEXT NOT NULL,
    made_at TEXT NOT NULL,
    story_id INTEGER NOT NULL,
    field TEXT NOT NULL CHECK (field IN ('read', 'dismissed')),
    value INTEGER NOT NULL CHECK (value IN (0, 1)),
    written_ms INTEGER NOT NULL,
    accepted_ms INTEGER,
    PRIMARY KEY (date, story_id, field)
  ) STRICT;`;

/** Never edited: what version 7 of `queueSchema.ts` changed, at commit 7d47734. */
const VERSION_7 = `
  CREATE TABLE writes_7 (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id TEXT NOT NULL,
    kind TEXT NOT NULL
      CHECK (kind IN ('pin', 'annotations', 'category', 'content_type', 'tags', 'user_note', 'unread', 'reading')),
    body TEXT NOT NULL,
    analyzed_at TEXT,
    written_ms INTEGER NOT NULL,
    accepted_ms INTEGER,
    UNIQUE (item_id, kind)
  ) STRICT;
  INSERT INTO writes_7 (seq, item_id, kind, body, analyzed_at, written_ms, accepted_ms)
    SELECT seq, item_id, kind, body, analyzed_at, written_ms, accepted_ms FROM writes ORDER BY seq;
  DROP TABLE writes;
  ALTER TABLE writes_7 RENAME TO writes;`;

/** Never edited: what version 8 of `queueSchema.ts` changed, at commit 5dbdc28. */
const VERSION_8 = `
  CREATE TABLE writes_8 (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id TEXT NOT NULL,
    kind TEXT NOT NULL
      CHECK (kind IN ('pin', 'annotations', 'category', 'content_type', 'tags', 'user_note', 'title', 'unread', 'reading')),
    body TEXT NOT NULL,
    analyzed_at TEXT,
    written_ms INTEGER NOT NULL,
    accepted_ms INTEGER,
    UNIQUE (item_id, kind)
  ) STRICT;
  INSERT INTO writes_8 (seq, item_id, kind, body, analyzed_at, written_ms, accepted_ms)
    SELECT seq, item_id, kind, body, analyzed_at, written_ms, accepted_ms FROM writes ORDER BY seq;
  DROP TABLE writes;
  ALTER TABLE writes_8 RENAME TO writes;`;

/** Creates the queue of version 1 in `folder`, bound to `fingerprint`; the test closes it. */
export function createQueueVersion1(folder: string, fingerprint: string): Promise<CacheDb> {
  return createQueue(folder, fingerprint, [VERSION_1]);
}

/** Creates the queue of version 2, as `createQueueVersion1`. */
export function createQueueVersion2(folder: string, fingerprint: string): Promise<CacheDb> {
  return createQueue(folder, fingerprint, [VERSION_1, VERSION_2]);
}

/** Creates the queue of version 3, as `createQueueVersion1`. */
export function createQueueVersion3(folder: string, fingerprint: string): Promise<CacheDb> {
  return createQueue(folder, fingerprint, [VERSION_1, VERSION_2, VERSION_3]);
}

/** Creates the queue of version 4, as `createQueueVersion1`. */
export function createQueueVersion4(folder: string, fingerprint: string): Promise<CacheDb> {
  return createQueue(folder, fingerprint, [VERSION_1, VERSION_2, VERSION_3, VERSION_4]);
}

/** Creates the queue of version 5, as `createQueueVersion1`. */
export function createQueueVersion5(folder: string, fingerprint: string): Promise<CacheDb> {
  return createQueue(folder, fingerprint, [VERSION_1, VERSION_2, VERSION_3, VERSION_4, VERSION_5]);
}

/** Creates the queue of version 6, as `createQueueVersion1`. */
export function createQueueVersion6(folder: string, fingerprint: string): Promise<CacheDb> {
  return createQueue(folder, fingerprint, [
    VERSION_1,
    VERSION_2,
    VERSION_3,
    VERSION_4,
    VERSION_5,
    VERSION_6,
  ]);
}

/** Creates the queue of version 7, as `createQueueVersion1`. */
export function createQueueVersion7(folder: string, fingerprint: string): Promise<CacheDb> {
  return createQueue(folder, fingerprint, [
    VERSION_1,
    VERSION_2,
    VERSION_3,
    VERSION_4,
    VERSION_5,
    VERSION_6,
    VERSION_7,
  ]);
}

/** Creates the queue of version 8, as `createQueueVersion1`. */
export function createQueueVersion8(folder: string, fingerprint: string): Promise<CacheDb> {
  return createQueue(folder, fingerprint, [
    VERSION_1,
    VERSION_2,
    VERSION_3,
    VERSION_4,
    VERSION_5,
    VERSION_6,
    VERSION_7,
    VERSION_8,
  ]);
}

/** The queue of each former version, the first one first. */
export const FORMER_QUEUES = [
  createQueueVersion1,
  createQueueVersion2,
  createQueueVersion3,
  createQueueVersion4,
  createQueueVersion5,
  createQueueVersion6,
  createQueueVersion7,
  createQueueVersion8,
] as const;

async function createQueue(
  folder: string,
  fingerprint: string,
  versions: readonly string[],
): Promise<CacheDb> {
  const db = openNodeCacheDb(join(folder, QUEUE_FILE));
  await db.write(async (tx) => {
    for (const version of versions) {
      await tx.exec(version);
    }
    await tx.run('UPDATE queue_state SET fingerprint = ? WHERE id = 1', [fingerprint]);
    await tx.exec(`PRAGMA user_version = ${versions.length}`);
  });
  return db;
}
