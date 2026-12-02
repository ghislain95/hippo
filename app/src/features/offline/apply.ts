import type { components } from '@/api/schema.gen';
import type { CacheExecutor, SqlValue } from '@/features/offline/db/CacheDb';
import {
  createIndexes,
  tablesOf,
  type CopyTables,
  type CopyTarget,
} from '@/features/offline/schema';
import { searchText } from '@/features/offline/searchText';

type Item = components['schemas']['Item'];
type ItemSummary = components['schemas']['ItemSummary'];
export type SyncPage = components['schemas']['SyncPage'];

/** The number of rows and tombstones a page holds (the state's « rows received »). */
export function rowsOf(page: SyncPage): number {
  const { deleted } = page;
  return (
    page.items.length +
    page.categories.length +
    page.content_types.length +
    page.tags.length +
    deleted.items.length +
    deleted.categories.length +
    deleted.content_types.length +
    deleted.tags.length
  );
}

/**
 * Applies one page to the live copy or to the next one (design D5): live rows upserted by id
 * (a content type by its key), tombstones deleting their row, then the index rows of the page's
 * items and of every item carrying a tag the page received or removed rewritten (D6). On the
 * next copy, the tag names are rewritten for every item at the replacement (`replaceCopy`).
 */
export async function applyPage(
  tx: CacheExecutor,
  page: SyncPage,
  target: CopyTarget,
): Promise<void> {
  const t = tablesOf(target);

  for (const category of page.categories) {
    await tx.run(
      `INSERT INTO ${t.categories} (id, parent_id, name, color, display_color, row)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET parent_id = excluded.parent_id, name = excluded.name,
         color = excluded.color, display_color = excluded.display_color, row = excluded.row`,
      [
        category.id,
        category.parent_id,
        category.name,
        category.color,
        category.display_color,
        JSON.stringify(category),
      ],
    );
  }
  for (const type of page.content_types) {
    await tx.run(
      `INSERT INTO ${t.contentTypes} (key, name, row) VALUES (?, ?, ?)
       ON CONFLICT (key) DO UPDATE SET name = excluded.name, row = excluded.row`,
      [type.key, type.name, JSON.stringify(type)],
    );
  }
  for (const tag of page.tags) {
    await tx.run(
      `INSERT INTO ${t.tags} (id, name) VALUES (?, ?)
       ON CONFLICT (id) DO UPDATE SET name = excluded.name`,
      [tag.id, tag.name],
    );
  }
  for (const { id } of page.deleted.categories) {
    await tx.run(`DELETE FROM ${t.categories} WHERE id = ?`, [id]);
  }
  for (const { id } of page.deleted.content_types) {
    await tx.run(`DELETE FROM ${t.contentTypes} WHERE key = ?`, [id]);
  }
  for (const { id } of page.deleted.tags) {
    // The items carrying it keep their item_tags row: the queries only use present tags (D13).
    await tx.run(`DELETE FROM ${t.tags} WHERE id = ?`, [id]);
  }

  for (const item of page.items) {
    await upsertItem(tx, t, item);
  }
  for (const { id } of page.deleted.items) {
    await deleteItem(tx, t, id);
  }

  const changedTags = [
    ...page.tags.map((tag) => tag.id),
    ...page.deleted.tags.map((tag) => tag.id),
  ];
  if (target === 'live' && changedTags.length > 0) {
    await rewriteTagNames(tx, t, changedTags);
  }
}

/**
 * Replaces the live copy by the next one, at the last page of a full sync (design D8), in the
 * transaction of that page: the live tables dropped, the next ones renamed, the indexes
 * created, and the tag names of every item rewritten (an item may have come before its tag).
 */
export async function replaceCopy(tx: CacheExecutor): Promise<void> {
  const live = tablesOf('live');
  const next = tablesOf('next');
  // The index first: its shadow tables go with it.
  const order: (keyof CopyTables)[] = [
    'fts',
    'items',
    'itemTags',
    'categories',
    'contentTypes',
    'tags',
  ];
  for (const table of order) {
    await tx.exec(`DROP TABLE ${live[table]}`);
  }
  for (const table of order) {
    await tx.exec(`ALTER TABLE ${next[table]} RENAME TO ${live[table]}`);
  }
  await createIndexes(tx);
  await tx.exec(`UPDATE ${live.fts} SET tags = ${tagNamesOf(live, `${live.fts}.rowid`)}`);
}

function summaryOf(item: Item): ItemSummary {
  return {
    id: item.id,
    kind: item.kind,
    title: item.title,
    url: item.url,
    site_name: item.site_name,
    status: item.status,
    is_private: item.is_private,
    content_type: item.content_type,
    category_id: item.category_id,
    tag_ids: item.tag_ids,
    is_pinned: item.is_pinned,
    read_status: item.read_status,
    read_progress: item.read_progress,
    read_progress_at: item.read_progress_at,
    reading_minutes: item.reading_minutes,
    content_ok: item.content_ok,
    created_at: item.created_at,
    updated_at: item.updated_at,
  };
}

/** Milliseconds since the Unix epoch of an RFC 3339 date of the contract (design D3). */
function millisOf(date: string): number {
  const ms = Date.parse(date);
  if (Number.isNaN(ms)) {
    throw new Error('A date of the page is not RFC 3339');
  }
  return ms;
}

function bool(value: boolean): SqlValue {
  return value ? 1 : 0;
}

async function upsertItem(tx: CacheExecutor, t: CopyTables, item: Item): Promise<void> {
  await tx.run(
    `INSERT INTO ${t.items} (id, kind, status, is_private, content_type, category_id, is_pinned,
       read_status, created_ms, updated_ms, summary, item)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET kind = excluded.kind, status = excluded.status,
       is_private = excluded.is_private, content_type = excluded.content_type,
       category_id = excluded.category_id, is_pinned = excluded.is_pinned,
       read_status = excluded.read_status, created_ms = excluded.created_ms,
       updated_ms = excluded.updated_ms, summary = excluded.summary, item = excluded.item`,
    [
      item.id,
      item.kind,
      item.status,
      bool(item.is_private),
      item.content_type,
      item.category_id,
      bool(item.is_pinned),
      item.read_status,
      millisOf(item.created_at),
      millisOf(item.updated_at),
      JSON.stringify(summaryOf(item)),
      JSON.stringify(item),
    ],
  );
  await tx.run(`DELETE FROM ${t.itemTags} WHERE item_id = ?`, [item.id]);
  for (const tagId of new Set(item.tag_ids)) {
    await tx.run(`INSERT INTO ${t.itemTags} (item_id, tag_id) VALUES (?, ?)`, [item.id, tagId]);
  }
  const row = await tx.first<{ key: number }>(`SELECT key FROM ${t.items} WHERE id = ?`, [item.id]);
  if (row === null) {
    throw new Error('An item just written is missing');
  }
  await tx.run(`DELETE FROM ${t.fts} WHERE rowid = ?`, [row.key]);
  await tx.run(
    `INSERT INTO ${t.fts} (rowid, title, fiche, user_note, annotations, tags)
     VALUES (?, ?, ?, ?, ?, ${tagNamesOf(t, '?')})`,
    [
      row.key,
      item.title,
      item.fiche ? searchText(item.fiche) : '',
      item.user_note ?? '',
      item.annotations ?? '',
      row.key,
    ],
  );
}

async function deleteItem(tx: CacheExecutor, t: CopyTables, id: string): Promise<void> {
  const row = await tx.first<{ key: number }>(`SELECT key FROM ${t.items} WHERE id = ?`, [id]);
  if (row === null) {
    return;
  }
  await tx.run(`DELETE FROM ${t.fts} WHERE rowid = ?`, [row.key]);
  await tx.run(`DELETE FROM ${t.itemTags} WHERE item_id = ?`, [id]);
  await tx.run(`DELETE FROM ${t.items} WHERE key = ?`, [row.key]);
}

/**
 * The SQL of the names of the present tags of the item whose key is `key` (a placeholder or a
 * column), joined by a space; empty without any (D6).
 */
function tagNamesOf(t: CopyTables, key: string): string {
  return `coalesce((SELECT group_concat(tg.name, ' ') FROM ${t.itemTags} it
    JOIN ${t.tags} tg ON tg.id = it.tag_id
    WHERE it.item_id = (SELECT id FROM ${t.items} WHERE key = ${key})), '')`;
}

/** Rewrites the tag names of the index rows of every item carrying one of `tagIds`. */
async function rewriteTagNames(tx: CacheExecutor, t: CopyTables, tagIds: number[]) {
  const ids = [...new Set(tagIds)];
  await tx.run(
    `UPDATE ${t.fts} SET tags = ${tagNamesOf(t, `${t.fts}.rowid`)}
     WHERE rowid IN (SELECT i.key FROM ${t.items} i JOIN ${t.itemTags} it ON it.item_id = i.id
       WHERE it.tag_id IN (${ids.map(() => '?').join(', ')}))`,
    ids,
  );
}
