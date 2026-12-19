import type { CacheDb, CacheExecutor } from '@/features/offline/db/CacheDb';

/** The schema version of the queue this build creates (`PRAGMA user_version`, design D2). */
export const QUEUE_VERSION = 6;

/**
 * The migrations, in order: entry n brings a queue from version n to n + 1. A later version adds
 * an entry, it never edits one, as the copy's (`schema.ts`).
 */
const MIGRATIONS: readonly string[] = [
  // Entry 1 (item-fiche design D2), the writes of existing items: `seq` follows the last change of
  // a row and is never reused; `body` is the JSON body sent, exactly; `analyzed_at` is the
  // analysis date of the fiche a position was measured on; `written_ms` is when the user made the
  // write; `accepted_ms` is null while pending.
  `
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
  ) STRICT;`,
  // Entry 2 (app-capture design D1), the captures: `body` is the JSON of the contract's members,
  // `client_id` included, without the image; `image` is the format of an image and `size` its
  // bytes, its file being `<client_id>.<format>`; `attempted` is set before the first sending
  // leaves; `item_id` is the item the server answered; `known_ms` is the newest creation date the
  // copy knew at the capture, null for an empty copy (D5).
  `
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
  ) STRICT;`,
  // Entry 3 (news-today design D5), the editions finished: `date` is the day of the edition,
  // `written_ms` when the user finished it, `accepted_ms` null until the server accepted it.
  `
  CREATE TABLE edition_reads (
    date TEXT PRIMARY KEY,
    written_ms INTEGER NOT NULL,
    accepted_ms INTEGER
  ) STRICT;`,
  // Entry 4 (shopping-list design D3), the changes of the shopping list: `body` is the JSON of the
  // change as it is sent, its `id` included; a row leaves once the server applied it.
  `
  CREATE TABLE shopping_changes (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    body TEXT NOT NULL,
    written_ms INTEGER NOT NULL
  ) STRICT;`,
  // Entry 5 (news-follow design D13), the gestures on the followed events, one row each, in the
  // order made: `follow_id` is the identifier the app chose, or the one the server answered for the
  // same event; `body` is the JSON sent, exactly; `accepted_ms` is null until the server accepted
  // it, the row then kept until a refresh of the follows started later.
  `
  CREATE TABLE follow_writes (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    follow_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('follow', 'stop', 'resume')),
    body TEXT NOT NULL,
    written_ms INTEGER NOT NULL,
    accepted_ms INTEGER
  ) STRICT;`,
  // Entry 6 (edition-redesign design D4), the marks of the events of the editions, one row per
  // event and field: `made_at` is the making of the edition the event is of; `field` is `read` or
  // `dismissed` and `value` what it was set to; a new mark of a field replaces the row; `accepted_ms`
  // is null until the server accepted it, the row then kept until a refresh of the editions started
  // later.
  `
  CREATE TABLE story_marks (
    date TEXT NOT NULL,
    made_at TEXT NOT NULL,
    story_id INTEGER NOT NULL,
    field TEXT NOT NULL CHECK (field IN ('read', 'dismissed')),
    value INTEGER NOT NULL CHECK (value IN (0, 1)),
    written_ms INTEGER NOT NULL,
    accepted_ms INTEGER,
    PRIMARY KEY (date, story_id, field)
  ) STRICT;`,
];

/**
 * Opens the queue (item-fiche design D2, app-capture design D1): creates the current version on a
 * new file; migrates an older queue in one transaction, what waits in it kept; drops and creates
 * again a queue of a newer version (a build older than its queue) or whose migration failed;
 * empties a queue written for another fingerprint of server and token, which it then keeps, never
 * the token. Throws when the schema cannot be created twice: the copy is then unavailable.
 */
export async function openQueue(db: CacheDb, fingerprint: string): Promise<void> {
  const row = await db.first<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  if (version > QUEUE_VERSION) {
    await dropTables(db);
    version = 0;
  }
  if (version < QUEUE_VERSION) {
    try {
      await migrate(db, version);
    } catch {
      await dropTables(db);
      await migrate(db, 0);
    }
  }
  await db.write(async (tx) => {
    const state = await tx.first<{ fingerprint: string | null }>(
      'SELECT fingerprint FROM queue_state WHERE id = 1',
    );
    if (state?.fingerprint != null && state.fingerprint !== fingerprint) {
      // The images of these captures have no row any more: the engine deletes them (D7, D8).
      await tx.exec(`
        DELETE FROM writes; DELETE FROM captures; DELETE FROM edition_reads;
        DELETE FROM shopping_changes; DELETE FROM follow_writes; DELETE FROM story_marks;`);
    }
    await tx.run('UPDATE queue_state SET fingerprint = ? WHERE id = 1', [fingerprint]);
  });
}

/** Brings a queue from version `from` to the current one, in one transaction. */
async function migrate(db: CacheDb, from: number): Promise<void> {
  await db.write(async (tx) => {
    for (const migration of MIGRATIONS.slice(from)) {
      await tx.exec(migration);
    }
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
