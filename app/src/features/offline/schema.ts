import type { components } from '@/api/schema.gen';
import type { CacheDb, CacheExecutor } from '@/features/offline/db/CacheDb';
import { sha256Hex } from '@/features/offline/sha256';
import { indexedFiche } from '@/features/offline/webSupplement';

/** The schema version of the copy this build creates (`PRAGMA user_version`, design D3). */
export const SCHEMA_VERSION = 15;

/** The live copy's tables, or the next copy's a full sync fills (design D8). */
export type CopyTarget = 'live' | 'next';

export type CopyTables = {
  items: string;
  itemTags: string;
  itemCategories: string;
  categories: string;
  contentTypes: string;
  tags: string;
  fts: string;
};

/** Table names of a target: a fixed list, never built from data. */
export function tablesOf(target: CopyTarget): CopyTables {
  const prefix = target === 'next' ? 'next_' : '';
  return {
    items: `${prefix}items`,
    itemTags: `${prefix}item_tags`,
    itemCategories: `${prefix}item_categories`,
    categories: `${prefix}categories`,
    contentTypes: `${prefix}content_types`,
    tags: `${prefix}tags`,
    fts: `${prefix}items_fts`,
  };
}

/**
 * The data tables of a copy (design D3), without their secondary indexes: those keep their name
 * through a rename, so they are created on the live tables only (`createIndexes`).
 *
 * Frozen with entry 1, as `createIndexes`: entry 1 calls them, and `create` runs every entry, so
 * a later migration never edits them. It adds a step that both its entry and `createNextCopy`
 * call (review design D2): `addAnalysisColumn`.
 */
function dataTables(target: CopyTarget): string {
  const t = tablesOf(target);
  return `
    CREATE TABLE ${t.items} (
      key INTEGER PRIMARY KEY,
      id TEXT NOT NULL UNIQUE,
      kind TEXT NOT NULL,
      status TEXT NOT NULL,
      is_private INTEGER NOT NULL,
      content_type TEXT,
      category_id INTEGER,
      is_pinned INTEGER NOT NULL,
      read_status TEXT NOT NULL,
      created_ms INTEGER NOT NULL,
      updated_ms INTEGER NOT NULL,
      summary TEXT NOT NULL,
      item TEXT NOT NULL
    ) STRICT;
    CREATE TABLE ${t.itemTags} (
      item_id TEXT NOT NULL,
      tag_id INTEGER NOT NULL,
      PRIMARY KEY (item_id, tag_id)
    ) STRICT, WITHOUT ROWID;
    CREATE TABLE ${t.categories} (
      id INTEGER PRIMARY KEY,
      parent_id INTEGER,
      name TEXT NOT NULL,
      color TEXT,
      display_color TEXT NOT NULL,
      row TEXT NOT NULL
    ) STRICT;
    CREATE TABLE ${t.contentTypes} (key TEXT PRIMARY KEY, name TEXT NOT NULL, row TEXT NOT NULL) STRICT;
    CREATE TABLE ${t.tags} (id INTEGER PRIMARY KEY, name TEXT NOT NULL) STRICT;
    CREATE VIRTUAL TABLE ${t.fts} USING fts5(
      title, fiche, user_note, annotations, tags,
      tokenize = 'unicode61 remove_diacritics 2'
    );`;
}

/** The secondary indexes of the live tables. Frozen with entry 1, as `dataTables`. */
export async function createIndexes(tx: CacheExecutor): Promise<void> {
  await tx.exec(`
    CREATE INDEX items_created ON items (created_ms DESC, id DESC);
    CREATE INDEX items_category ON items (category_id);
    CREATE INDEX item_tags_tag ON item_tags (tag_id);`);
}

async function hasTable(tx: CacheExecutor, name: string): Promise<boolean> {
  const row = await tx.first<{ found: number }>(
    "SELECT 1 AS found FROM sqlite_master WHERE type = 'table' AND name = ?",
    [name],
  );
  return row !== null;
}

/**
 * Adds `analyzed_ms` (milliseconds since the epoch, null when never analysed) to a target's items
 * and fills it from the stored Item JSON, as `apply.ts` parses `created_at`. An unreadable or
 * missing date stays null rather than failing the migration, which would drop the copy. Frozen
 * with entry 2 (review design D2).
 */
async function addAnalysisColumn(tx: CacheExecutor, target: CopyTarget): Promise<void> {
  const { items } = tablesOf(target);
  await tx.exec(`ALTER TABLE ${items} ADD COLUMN analyzed_ms INTEGER`);
  const rows = await tx.all<{ key: number; analyzed_at: unknown }>(
    `SELECT key, json_extract(item, '$.analyzed_at') AS analyzed_at FROM ${items}`,
  );
  for (const row of rows) {
    const ms = typeof row.analyzed_at === 'string' ? Date.parse(row.analyzed_at) : NaN;
    if (!Number.isNaN(ms)) {
      await tx.run(`UPDATE ${items} SET analyzed_ms = ? WHERE key = ?`, [ms, row.key]);
    }
  }
}

/**
 * Gives the summaries of a target the covers its items already have. Frozen with its entry
 * (item-covers design D9).
 */
async function addCovers(tx: CacheExecutor, target: CopyTarget): Promise<void> {
  const { items } = tablesOf(target);
  await tx.exec(`
    UPDATE ${items} SET summary = json_set(summary, '$.cover', json(json_extract(item, '$.cover')))
    WHERE json_type(item, '$.cover') = 'object'`);
}

/**
 * Adds the other categories of a target's items (RG-50, secondary-categories design D6), and fills
 * them from the Item stored, as the server answered it: none without the member (an older server),
 * nor for an item in À trier, and never the main one the copy shows, a pending write included. The
 * summaries say them too: `json` around the subquery, since some versions of SQLite make a text of the
 * list it answers. Frozen with entry 11.
 */
async function addItemCategories(tx: CacheExecutor, target: CopyTarget): Promise<void> {
  const { items, itemCategories } = tablesOf(target);
  await tx.exec(`
    CREATE TABLE ${itemCategories} (
      item_id TEXT NOT NULL,
      category_id INTEGER NOT NULL,
      PRIMARY KEY (item_id, category_id)
    ) STRICT, WITHOUT ROWID;
    INSERT OR IGNORE INTO ${itemCategories} (item_id, category_id)
      SELECT i.id, other.value FROM ${items} i, json_each(i.item, '$.secondary_category_ids') other
      WHERE other.type = 'integer' AND other.value <> i.category_id;
    UPDATE ${items} SET summary = json_set(summary, '$.secondary_category_ids', json((
        SELECT json_group_array(category_id) FROM ${itemCategories} WHERE item_id = ${items}.id)))
      WHERE id IN (SELECT item_id FROM ${itemCategories});`);
}

/** The index of the live other categories, as those of `createIndexes`. Frozen with entry 11. */
export async function indexItemCategories(tx: CacheExecutor): Promise<void> {
  await tx.exec('CREATE INDEX item_categories_category ON item_categories (category_id)');
}

/**
 * Indexes again the items of a target that hold a web supplement, their sentences with their fiche
 * as `writeItemRow` indexes them (web-supplement design D11). The other columns of the index stay:
 * they show the pending writes. Its tables do not change: `createNextCopy` has no step for it.
 */
async function indexWebSupplements(tx: CacheExecutor, target: CopyTarget): Promise<void> {
  const { items, fts } = tablesOf(target);
  const rows = await tx.all<{ key: number; item: string }>(
    `SELECT key, item FROM ${items} WHERE json_type(item, '$.web_supplement.sentences') = 'array'`,
  );
  for (const { key, item } of rows) {
    await tx.run(`UPDATE ${fts} SET fiche = ? WHERE rowid = ?`, [
      indexedFiche(JSON.parse(item) as components['schemas']['Item']),
      key,
    ]);
  }
}

/**
 * Indexes again the items of a target whose requests gave sentences (capture-note design D15), as
 * `indexWebSupplements` does those that hold a supplement.
 */
async function indexAskedSentences(tx: CacheExecutor, target: CopyTarget): Promise<void> {
  const { items, fts } = tablesOf(target);
  const rows = await tx.all<{ key: number; item: string }>(
    `SELECT key, item FROM ${items} WHERE EXISTS (
       SELECT 1 FROM json_each(item, '$.requests') request
       WHERE json_type(request.value, '$.answer.sentences[0]') = 'object')`,
  );
  for (const { key, item } of rows) {
    await tx.run(`UPDATE ${fts} SET fiche = ? WHERE rowid = ?`, [
      indexedFiche(JSON.parse(item) as components['schemas']['Item']),
      key,
    ]);
  }
}

/**
 * Indexes again the items of a target whose user did something to a passage (fiche-passages design D8),
 * as `indexWebSupplements` does those that hold a supplement.
 */
async function indexPassages(tx: CacheExecutor, target: CopyTarget): Promise<void> {
  const { items, fts } = tablesOf(target);
  const rows = await tx.all<{ key: number; item: string }>(
    `SELECT key, item FROM ${items} WHERE json_type(item, '$.passages[0]') = 'object'`,
  );
  for (const { key, item } of rows) {
    await tx.run(`UPDATE ${fts} SET fiche = ? WHERE rowid = ?`, [
      indexedFiche(JSON.parse(item) as components['schemas']['Item']),
      key,
    ]);
  }
}

/**
 * The migrations, in order: entry n brings a copy from version n to n + 1. A later version adds
 * an entry, it never edits one (design D4). Exported for the migration tests only.
 */
export const MIGRATIONS: readonly ((tx: CacheExecutor) => Promise<void>)[] = [
  // Entry 1: the first copy.
  async (tx) => {
    await tx.exec(dataTables('live'));
    await createIndexes(tx);
    await tx.exec(`
      CREATE TABLE sync_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        fingerprint TEXT,
        sync_token TEXT,
        next_cursor TEXT,
        last_success_ms INTEGER
      ) STRICT;
      INSERT INTO sync_state (id) VALUES (1);`);
  },
  // Entry 2: each item's analysis date, and the review date of the last page (review design D2).
  // The next copy of an interrupted full sync is migrated too, so that the sync resumes it.
  async (tx) => {
    await addAnalysisColumn(tx, 'live');
    if (await hasTable(tx, tablesOf('next').items)) {
      await addAnalysisColumn(tx, 'next');
    }
    // review_known 0: the date is unknown until the next sync's last page brings it.
    await tx.exec(`
      ALTER TABLE sync_state ADD COLUMN review_known INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE sync_state ADD COLUMN last_review_ms INTEGER;`);
  },
  // Entry 3: the morning editions (news-today design D4), and when the last complete refresh of
  // them was listed. Not in `tablesOf`: a full sync replaces the library and leaves them. `body` is
  // the Edition as answered, its `read_at` included, which is the one of the day it was received:
  // `read` alone tells whether it is read.
  async (tx) => {
    await tx.exec(`
      CREATE TABLE editions (
        date TEXT PRIMARY KEY,
        made_at TEXT NOT NULL,
        read INTEGER NOT NULL CHECK (read IN (0, 1)),
        body TEXT NOT NULL
      ) STRICT;
      ALTER TABLE sync_state ADD COLUMN editions_checked_ms INTEGER;`);
  },
  // Entry 4: the editions are asked again, for what each article says of the AI (news-keep design
  // D11). Made at no time, each differs from the one listed, and is read until it is replaced.
  async (tx) => {
    // As every write of the editions (`writeEditions`, RG-124).
    await tx.exec('PRAGMA secure_delete = ON');
    await tx.exec("UPDATE editions SET made_at = ''");
  },
  // Entry 5: the shopping list as answered (shopping-list design D3), no row before the first one.
  // Not in `tablesOf` either.
  async (tx) => {
    await tx.exec(
      'CREATE TABLE shopping_list (id INTEGER PRIMARY KEY CHECK (id = 1), body TEXT NOT NULL) STRICT',
    );
  },
  // Entry 6: the followed events (news-follow design D13), one row each: `head` as the list
  // answered it, `thread` as its own read answered it, and `steps` the number of steps of that
  // thread, 0 until it is read, which tells whether it must be asked again. Not in `tablesOf`
  // either: a full sync keeps them. Nothing of the editions held changes: none of them has a next
  // step.
  async (tx) => {
    await tx.exec(`
      CREATE TABLE follows (
        id TEXT PRIMARY KEY,
        steps INTEGER NOT NULL,
        head TEXT NOT NULL,
        thread TEXT NOT NULL
      ) STRICT;`);
  },
  // Entry 7 (edition-redesign design D14): `states`, the `story_states` of each edition as the list
  // last answered them, null until one does; the swipe setting as the server answered it, no row
  // before the first one (design D13), not in `tablesOf` either. The editions held are asked again,
  // for the identifiers of their events, as entry 4 did.
  async (tx) => {
    await tx.exec('PRAGMA secure_delete = ON');
    await tx.exec(`
      ALTER TABLE editions ADD COLUMN states TEXT;
      CREATE TABLE gesture_setting (id INTEGER PRIMARY KEY CHECK (id = 1), body TEXT NOT NULL) STRICT;
      UPDATE editions SET made_at = '';`);
  },
  // Entry 8 (reading-gestures design D4): the swipe settings, one row per kind (`edition`, `item`),
  // each as the server answered it, no row before the first one; the row of the edition moved from
  // `gesture_setting`. No CHECK on the kind: a later one needs no entry. Not in `tablesOf` either.
  async (tx) => {
    await tx.exec(`
      CREATE TABLE gesture_settings (kind TEXT PRIMARY KEY, body TEXT NOT NULL) STRICT;
      INSERT INTO gesture_settings (kind, body) SELECT 'edition', body FROM gesture_setting;
      DROP TABLE gesture_setting;`);
  },
  // Entry 9 (dismiss-learns design D8): the proposals of less room as the last list of the editions
  // answered them, in its order (`position`, from 0). Not in `tablesOf` either: a full sync keeps
  // them. The editions held are not asked again: their close events are in their body as answered,
  // and an edition answered without them is read with none.
  async (tx) => {
    await tx.exec(`
      CREATE TABLE less_proposals (
        topic_id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        dismissed INTEGER NOT NULL,
        position INTEGER NOT NULL
      ) STRICT;`);
  },
  // The covers (item-covers design D9): the NAS updates itself, the app does not. An app older than
  // the covers stored them in the items it synced and left them out of the summaries its lists
  // read; no later sync brings those items again.
  async (tx) => {
    await addCovers(tx, 'live');
    if (await hasTable(tx, tablesOf('next').items)) {
      await addCovers(tx, 'next');
    }
  },
  // Entry 11 (secondary-categories design D6): the categories an item is in besides its main one.
  // The NAS updates itself, the app does not: the items a newer server sent carry them already. It
  // reads the items alone, whatever an entry before it did.
  async (tx) => {
    await addItemCategories(tx, 'live');
    await indexItemCategories(tx);
    if (await hasTable(tx, tablesOf('next').items)) {
      await addItemCategories(tx, 'next');
    }
  },
  // Entry 12 (review-deck design D4): the cards passed of a review left before « Terminer », one row
  // each, in the order they were passed (`position`): the key of the card, the analysis the card of
  // an item showed, and the `last_review_at` of that review as answered, null for a first one. The
  // iPhone's own, never sent. Not in `tablesOf` either: a full sync keeps them.
  async (tx) => {
    await tx.exec(`
      CREATE TABLE passed_cards (
        position INTEGER PRIMARY KEY,
        key TEXT NOT NULL UNIQUE,
        analyzed_ms INTEGER,
        last_review_at TEXT
      ) STRICT;`);
  },
  // Entry 13 (web-supplement design D11): what was found on the web is searched. The NAS updates
  // itself, the app does not: an older app stored the supplements it received without indexing them,
  // and no later sync brings those items again.
  async (tx) => {
    await indexWebSupplements(tx, 'live');
    if (await hasTable(tx, tablesOf('next').items)) {
      await indexWebSupplements(tx, 'next');
    }
  },
  // Entry 14 (capture-note design D15): what was found for the requests of a note is searched. Same
  // reason as entry 13: an older app stored the requests a newer server sent without indexing them.
  async (tx) => {
    await indexAskedSentences(tx, 'live');
    if (await hasTable(tx, tablesOf('next').items)) {
      await indexAskedSentences(tx, 'next');
    }
  },
  // Entry 15 (fiche-passages design D8): the version of the user is searched. Same reason as entry 13:
  // an older app stored the passages a newer server sent and indexed the fiche of Hippo.
  async (tx) => {
    await indexPassages(tx, 'live');
    if (await hasTable(tx, tablesOf('next').items)) {
      await indexPassages(tx, 'next');
    }
  },
];

/**
 * The fingerprint that binds the copy to its server and token: the first 16 bytes of the
 * SHA-256 of `<server URL>\n<token>`, in hex. The token itself is never stored (design D4).
 */
export function copyFingerprint(serverUrl: string, token: string): string {
  return sha256Hex(`${serverUrl}\n${token}`).slice(0, 32);
}

/**
 * Opens the copy (design D4): creates or migrates its schema, drops a copy of a newer or
 * unknown version or whose migration fails, drops the next copy a killed app left unless a full
 * sync can resume it, and empties a copy filled for another fingerprint. Throws only when the
 * current schema cannot be created (an SQLite without FTS5): the copy is then unavailable.
 */
export async function openCopy(db: CacheDb, fingerprint: string): Promise<void> {
  const version = await schemaVersion(db);
  if (version === 0) {
    await create(db);
  } else if (version > SCHEMA_VERSION) {
    await recreate(db);
  } else if (version < SCHEMA_VERSION) {
    try {
      await db.write(async (tx) => {
        for (let next = version; next < SCHEMA_VERSION; next++) {
          await MIGRATIONS[next]?.(tx);
        }
        await tx.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
      });
    } catch {
      await recreate(db);
    }
  }

  await db.write(async (tx) => {
    const state = await tx.first<{ fingerprint: string | null; next_cursor: string | null }>(
      'SELECT fingerprint, next_cursor FROM sync_state WHERE id = 1',
    );
    if (state?.fingerprint != null && state.fingerprint !== fingerprint) {
      // What another server or token brought is overwritten in the file, not only freed (RG-124).
      await tx.exec('PRAGMA secure_delete = ON');
      await dropNextCopy(tx);
      await tx.exec(`
        DELETE FROM items; DELETE FROM item_tags; DELETE FROM item_categories;
        DELETE FROM categories;
        DELETE FROM content_types; DELETE FROM tags; DELETE FROM items_fts;
        DELETE FROM editions; DELETE FROM shopping_list; DELETE FROM follows;
        DELETE FROM gesture_settings; DELETE FROM less_proposals; DELETE FROM passed_cards;
        UPDATE sync_state SET sync_token = NULL, next_cursor = NULL, last_success_ms = NULL,
          review_known = 0, last_review_ms = NULL, editions_checked_ms = NULL;`);
    } else if (state?.next_cursor == null) {
      // Leftovers of a killed app with no cursor to resume them; with a cursor, the next sync
      // continues the interrupted full sync into them (D8).
      await dropNextCopy(tx);
    }
    await tx.run('UPDATE sync_state SET fingerprint = ? WHERE id = 1', [fingerprint]);
  });
  await db.write((tx) => tx.exec('PRAGMA incremental_vacuum'));
}

export async function schemaVersion(db: CacheDb): Promise<number> {
  const row = await db.first<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version ?? 0;
}

/** Drops the next copy's tables, if any, the index first (its shadow tables go with it). */
export async function dropNextCopy(tx: CacheExecutor): Promise<void> {
  const t = tablesOf('next');
  await tx.exec(`
    DROP TABLE IF EXISTS ${t.fts};
    DROP TABLE IF EXISTS ${t.items};
    DROP TABLE IF EXISTS ${t.itemTags};
    DROP TABLE IF EXISTS ${t.itemCategories};
    DROP TABLE IF EXISTS ${t.categories};
    DROP TABLE IF EXISTS ${t.contentTypes};
    DROP TABLE IF EXISTS ${t.tags};`);
}

/** Creates the next copy, empty, for a full sync that starts without a cursor (D8). */
export async function createNextCopy(tx: CacheExecutor): Promise<void> {
  await dropNextCopy(tx);
  await tx.exec(dataTables('next'));
  await addAnalysisColumn(tx, 'next');
  await addItemCategories(tx, 'next');
}

async function create(db: CacheDb): Promise<void> {
  // auto_vacuum only takes effect before the first table, or through a VACUUM; the adapter has
  // already set WAL, which wrote the file's header, hence the VACUUM (cheap on an empty file).
  await db.exec('PRAGMA auto_vacuum = INCREMENTAL');
  await db.exec('VACUUM');
  await db.write(async (tx) => {
    for (const migration of MIGRATIONS) {
      await migration(tx);
    }
    await tx.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}

/** Drops every table, then creates the current version, empty: the next sync fills it. */
async function recreate(db: CacheDb): Promise<void> {
  await db.write(async (tx) => {
    // Virtual tables first: their shadow tables go with them.
    for (const pass of ['virtual', 'other'] as const) {
      const tables = await tx.all<{ name: string; sql: string | null }>(
        "SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
      );
      for (const table of tables) {
        const isVirtual = /^CREATE VIRTUAL TABLE/i.test(table.sql ?? '');
        if ((pass === 'virtual') === isVirtual) {
          await tx.exec(`DROP TABLE IF EXISTS "${table.name.replaceAll('"', '""')}"`);
        }
      }
    }
    await tx.exec('PRAGMA user_version = 0');
  });
  await create(db);
}
