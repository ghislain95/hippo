// A copy of an older schema version, for the migration tests (review design D13): a copy filled by
// sync pages at the current version, then the schema of the later entries reversed. The only schema
// SQL of the fixtures; it writes no data but the rows it moves back to their former table and what the
// index held of the items, so the state stays the one the sync pages set (testing.md).
import type { CacheDb, CacheExecutor } from '@/features/offline/db/CacheDb';
import { searchText } from '@/features/offline/searchText';
import { indexedFiche } from '@/features/offline/webSupplement';

import type { Item } from './builders';

async function hasTable(tx: CacheExecutor, name: string): Promise<boolean> {
  const row = await tx.first<{ found: number }>(
    "SELECT 1 AS found FROM sqlite_master WHERE type = 'table' AND name = ?",
    [name],
  );
  return row !== null;
}

/**
 * Turns a copy of the current version back into a copy of version 14, as an app older than the passages
 * of the user left it: each item as the server answered it, its passages included, and an index of the
 * fiche of Hippo.
 */
export async function asVersion14(db: CacheDb): Promise<void> {
  await indexAs(db, 14, (item) => indexedFiche({ ...item, passages: [] }));
}

/**
 * Turns a copy of the current version back into a copy of version 13, as an app older than the
 * requests of a note left it: each item as the server answered it, its requests included, and an index
 * of its fiche and its supplement alone.
 */
export async function asVersion13(db: CacheDb): Promise<void> {
  await indexAs(db, 13, (item) => indexedFiche({ ...item, passages: [], requests: [] }));
}

/**
 * Turns a copy of the current version back into a copy of version 12, as an app older than the web
 * supplement left it: each item as the server answered it, its supplement included, and an index of
 * its fiche alone.
 */
export async function asVersion12(db: CacheDb): Promise<void> {
  await indexAs(db, 12, ({ fiche }) => (fiche ? searchText(fiche) : ''));
}

/** Leaves the copy to this version, what its index holds of the fiche of each item written by `text`. */
async function indexAs(db: CacheDb, version: number, text: (item: Item) => string): Promise<void> {
  await db.write(async (tx) => {
    for (const items of ['items', 'next_items']) {
      if (!(await hasTable(tx, items))) {
        continue;
      }
      const rows = await tx.all<{ key: number; item: string }>(`SELECT key, item FROM ${items}`);
      for (const { key, item } of rows) {
        await tx.run(`UPDATE ${items}_fts SET fiche = ? WHERE rowid = ?`, [
          text(JSON.parse(item) as Item),
          key,
        ]);
      }
    }
    await tx.exec(`PRAGMA user_version = ${version}`);
  });
}

/** Turns a copy of the current version back into a copy of version 11, its rows kept but the cards passed. */
export async function asVersion11(db: CacheDb): Promise<void> {
  await asVersion12(db);
  await db.write((tx) =>
    tx.exec(`
      DROP TABLE passed_cards;
      PRAGMA user_version = 11;`),
  );
}

/**
 * Turns a copy of the current version back into a copy of version 10, its rows kept, as an app older
 * than the other categories left it: without their table, nor any trace of them in a summary.
 */
export async function asVersion10(db: CacheDb): Promise<void> {
  await asVersion11(db);
  await db.write(async (tx) => {
    for (const [items, categories] of [
      ['items', 'item_categories'],
      ['next_items', 'next_item_categories'],
    ] as const) {
      if (await hasTable(tx, items)) {
        await tx.exec(`
          DROP TABLE ${categories};
          UPDATE ${items} SET summary = json_remove(summary, '$.secondary_category_ids');`);
      }
    }
    await tx.exec('PRAGMA user_version = 10');
  });
}

/**
 * Turns a copy of the current version back into a copy of version 9, as an app older than the
 * covers filled it: each item as the server answered it, its cover included, and a summary without.
 */
export async function asVersion9(db: CacheDb): Promise<void> {
  await asVersion10(db);
  await db.write(async (tx) => {
    for (const items of ['items', 'next_items']) {
      if (await hasTable(tx, items)) {
        await tx.exec(`UPDATE ${items} SET summary = json_remove(summary, '$.cover')`);
      }
    }
    await tx.exec('PRAGMA user_version = 9');
  });
}

/** Turns a copy of the current version back into a copy of version 8, its rows kept but the proposals. */
export async function asVersion8(db: CacheDb): Promise<void> {
  await asVersion9(db);
  await db.write((tx) =>
    tx.exec(`
      DROP TABLE less_proposals;
      PRAGMA user_version = 8;`),
  );
}

/**
 * Turns a copy of the current version back into a copy of version 7, its rows kept: the swipe
 * setting of the edition goes back to the one row of `gesture_setting`, the one of « À lire » is
 * lost, as version 7 had none (reading-gestures design D4).
 */
export async function asVersion7(db: CacheDb): Promise<void> {
  await asVersion8(db);
  await db.write((tx) =>
    tx.exec(`
      CREATE TABLE gesture_setting (id INTEGER PRIMARY KEY CHECK (id = 1), body TEXT NOT NULL) STRICT;
      INSERT INTO gesture_setting (id, body)
        SELECT 1, body FROM gesture_settings WHERE kind = 'edition';
      DROP TABLE gesture_settings;
      PRAGMA user_version = 7;`),
  );
}

/**
 * Turns a copy of the current version back into a copy of version 6, its rows kept but the states
 * of the editions and the swipe setting.
 */
export async function asVersion6(db: CacheDb): Promise<void> {
  await asVersion7(db);
  await db.write((tx) =>
    tx.exec(`
      DROP TABLE gesture_setting;
      ALTER TABLE editions DROP COLUMN states;
      PRAGMA user_version = 6;`),
  );
}

/** Turns a copy of the current version back into a copy of version 5, its rows kept. */
export async function asVersion5(db: CacheDb): Promise<void> {
  await asVersion6(db);
  await db.write((tx) =>
    tx.exec(`
      DROP TABLE follows;
      PRAGMA user_version = 5;`),
  );
}

/** Turns a copy of the current version back into a copy of version 4, its rows kept. */
export async function asVersion4(db: CacheDb): Promise<void> {
  await asVersion5(db);
  await db.write((tx) =>
    tx.exec(`
      DROP TABLE shopping_list;
      PRAGMA user_version = 4;`),
  );
}

/**
 * Turns a copy of the current version back into a copy of version 3, its rows kept: entry 4 changes
 * no table.
 */
export async function asVersion3(db: CacheDb): Promise<void> {
  await asVersion4(db);
  await db.write((tx) => tx.exec('PRAGMA user_version = 3'));
}

/** Turns a copy of the current version back into a copy of version 2, its rows kept. */
export async function asVersion2(db: CacheDb): Promise<void> {
  await asVersion3(db);
  await db.write((tx) =>
    tx.exec(`
      DROP TABLE editions;
      ALTER TABLE sync_state DROP COLUMN editions_checked_ms;
      PRAGMA user_version = 2;`),
  );
}

/** Turns a copy of the current version back into a copy of version 1, its rows kept. */
export async function asVersion1(db: CacheDb): Promise<void> {
  await asVersion2(db);
  await db.write(async (tx) => {
    await tx.exec('ALTER TABLE items DROP COLUMN analyzed_ms');
    if (await hasTable(tx, 'next_items')) {
      await tx.exec('ALTER TABLE next_items DROP COLUMN analyzed_ms');
    }
    await tx.exec(`
      ALTER TABLE sync_state DROP COLUMN review_known;
      ALTER TABLE sync_state DROP COLUMN last_review_ms;
      PRAGMA user_version = 1;`);
  });
}
