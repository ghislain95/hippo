import type { CacheDb, CacheExecutor } from '@/features/offline/db/CacheDb';

/** The schema version of the queue this build creates (`PRAGMA user_version`, design D2). */
export const QUEUE_VERSION = 1;

/**
 * The queue's tables, version 1 (item-fiche design D2): its own file, never dropped with the
 * copy. `seq` follows the last change of a row and is never reused; `body` is the JSON body sent,
 * exactly; `analyzed_at` is the analysis date of the fiche a position was measured on;
 * `written_ms` is when the user made the write; `accepted_ms` is null while pending.
 */
const TABLES = `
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

/**
 * Opens the queue (design D2): creates version 1 on a new file; drops and creates again a queue
 * of another version (a build older than its queue) or whose creation failed; empties a queue
 * written for another fingerprint of server and token, which it then keeps, never the token.
 * Throws when the schema cannot be created twice: the copy is then unavailable.
 */
export async function openQueue(db: CacheDb, fingerprint: string): Promise<void> {
  const row = await db.first<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;
  if (version !== QUEUE_VERSION) {
    if (version !== 0) {
      await dropTables(db);
    }
    try {
      await create(db);
    } catch {
      await dropTables(db);
      await create(db);
    }
  }
  await db.write(async (tx) => {
    const state = await tx.first<{ fingerprint: string | null }>(
      'SELECT fingerprint FROM queue_state WHERE id = 1',
    );
    if (state?.fingerprint != null && state.fingerprint !== fingerprint) {
      await tx.exec('DELETE FROM writes');
    }
    await tx.run('UPDATE queue_state SET fingerprint = ? WHERE id = 1', [fingerprint]);
  });
}

async function create(db: CacheDb): Promise<void> {
  await db.write(async (tx) => {
    await tx.exec(TABLES);
    await tx.exec(`PRAGMA user_version = ${QUEUE_VERSION}`);
  });
}

/** Drops every table of the file, whatever its version wrote, and its version. */
async function dropTables(db: CacheDb): Promise<void> {
  await db.write(async (tx: CacheExecutor) => {
    const tables = await tx.all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    );
    for (const table of tables) {
      await tx.exec(`DROP TABLE IF EXISTS "${table.name.replaceAll('"', '""')}"`);
    }
    await tx.exec('PRAGMA user_version = 0');
  });
}
