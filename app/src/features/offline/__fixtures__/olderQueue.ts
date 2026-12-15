// A queue of version 1, as the builds before app-capture created it (design D1): the SQL below is
// what they shipped, frozen here apart from the app's migrations, so that editing entry 1 fails a
// test. The state of a test is then written by the app's own methods (testing.md).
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

/** Creates the queue of version 1 in `folder`, bound to `fingerprint`; the test closes it. */
export async function createQueueVersion1(folder: string, fingerprint: string): Promise<CacheDb> {
  const db = openNodeCacheDb(join(folder, QUEUE_FILE));
  await db.write(async (tx) => {
    await tx.exec(VERSION_1);
    await tx.run('UPDATE queue_state SET fingerprint = ? WHERE id = 1', [fingerprint]);
    await tx.exec('PRAGMA user_version = 1');
  });
  return db;
}
