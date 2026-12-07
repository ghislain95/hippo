import type { components } from '@/api/schema.gen';
import type { CacheExecutor, SqlValue } from '@/features/offline/db/CacheDb';
import { overlayItem, tagIdsByName } from '@/features/offline/overlay';
import type { QueuedWrite } from '@/features/offline/queue/WriteQueue';
import { isBlank, matchExpression, searchWords } from '@/features/offline/searchQuery';

type Item = components['schemas']['Item'];
type ItemSummary = components['schemas']['ItemSummary'];
type Category = components['schemas']['Category'];
type ContentType = components['schemas']['ContentType'];
type Tag = components['schemas']['Tag'];
type ReadStatus = components['schemas']['ReadStatus'];

/** Filters and search of the library list (RG-96), combinable. */
export type ItemFilters = {
  /** The search: every word required, from its start, ignoring case and accents (RG-95). */
  q?: string;
  /** A content type key. */
  type?: string;
  /** A category, with its subcategories. */
  categoryId?: number;
  /** Every tag is required. */
  tagIds?: number[];
  readStatus?: ReadStatus;
  pinned?: boolean;
  /** À trier: the items without category (RG-13). */
  unsorted?: boolean;
  /** The items that have a fiche, kept while a new analysis is queued. */
  hasFiche?: boolean;
  limit?: number;
  offset?: number;
};

/** The names the copy holds for an item. */
type Names = {
  /** Its category with the colour to show, null when the copy holds none. */
  category: {
    id: number;
    name: string;
    color: string;
    root: { id: number; name: string } | null;
  } | null;
  /** The name of its content type, null when the copy holds none. */
  contentTypeName: string | null;
  /** Its tags present in the copy, by name. */
  tags: { id: number; name: string }[];
};

/** One card of the library: the item's summary and the names the copy holds for it. */
export type LibraryEntry = Names & { summary: ItemSummary };

/** An item with the names the copy holds for it. */
export type ItemEntry = Names & { item: Item };

/**
 * An item as the fiche shows it (item-fiche design D8): the Item with its writes of the queue,
 * its names, the names of its new tags the copy holds no tag for (id null), and how many of its
 * writes the server has not accepted yet.
 */
export type FicheEntry = Omit<Names, 'tags'> & {
  item: Item;
  tags: { id: number | null; name: string }[];
  pendingCount: number;
};

export type CategoryNode = Category & { subcategories: Category[] };

export const DEFAULT_LIST_LIMIT = 50;

type CategoryRow = {
  id: number;
  parent_id: number | null;
  name: string;
  color: string | null;
  display_color: string;
  row: string;
};

/** The rows a list holds; null when its filters and search can match none. */
type Selection = { from: string; where: string; params: SqlValue[]; searching: boolean };

/** Shared by the list and its count, so that they can never disagree (library design D3). */
function selectionOf(filters: ItemFilters): Selection | null {
  const where: string[] = [];
  const params: SqlValue[] = [];
  let from = 'items';
  const { q } = filters;
  const words = q === undefined || isBlank(q) ? null : searchWords(q);
  // A query without any word has nothing to match; À trier holds no item of a category.
  if (words?.length === 0 || (filters.unsorted && filters.categoryId !== undefined)) {
    return null;
  }
  if (words !== null) {
    from = 'items_fts JOIN items ON items.key = items_fts.rowid';
    where.push('items_fts MATCH ?');
    params.push(matchExpression(words));
  }
  if (filters.type !== undefined) {
    where.push('items.content_type = ? AND EXISTS (SELECT 1 FROM content_types WHERE key = ?)');
    params.push(filters.type, filters.type);
  }
  if (filters.categoryId !== undefined) {
    // The category and its subcategories, only while the category is in the copy.
    where.push(`items.category_id IN (SELECT c.id FROM categories c JOIN categories r ON r.id = ?
      WHERE c.id = r.id OR c.parent_id = r.id)`);
    params.push(filters.categoryId);
  }
  for (const tagId of new Set(filters.tagIds ?? [])) {
    where.push(`EXISTS (SELECT 1 FROM item_tags it JOIN tags t ON t.id = it.tag_id
      WHERE it.item_id = items.id AND it.tag_id = ?)`);
    params.push(tagId);
  }
  if (filters.readStatus !== undefined) {
    where.push('items.read_status = ?');
    params.push(filters.readStatus);
  }
  if (filters.pinned) {
    where.push('items.is_pinned = 1');
  }
  if (filters.unsorted) {
    where.push('items.category_id IS NULL');
  }
  if (filters.hasFiche) {
    // Written with the fiche, cleared only by a deletion: kept while a new analysis is queued.
    where.push("json_extract(items.summary, '$.content_ok') IS NOT NULL");
  }
  return {
    from,
    where: where.length > 0 ? `WHERE ${where.join(' AND ')}` : '',
    params,
    searching: words !== null,
  };
}

/**
 * The library list from the copy alone (offline-cache design D13): newest capture first; pinned
 * first within a category; by relevance with a search, the title weighing 10. A filter on a type,
 * category or tag absent from the copy answers an empty list, as the server does.
 */
export async function listItems(
  db: CacheExecutor,
  filters: ItemFilters = {},
): Promise<LibraryEntry[]> {
  const selection = selectionOf(filters);
  if (selection === null) {
    return [];
  }
  const order = selection.searching
    ? 'bm25(items_fts, 10.0, 1.0, 1.0, 1.0, 1.0), items.created_ms DESC, items.id DESC'
    : filters.categoryId !== undefined
      ? 'items.is_pinned DESC, items.created_ms DESC, items.id DESC'
      : 'items.created_ms DESC, items.id DESC';

  const rows = await db.all<{ summary: string }>(
    `SELECT items.summary FROM ${selection.from}
     ${selection.where}
     ORDER BY ${order} LIMIT ? OFFSET ?`,
    [...selection.params, filters.limit ?? DEFAULT_LIST_LIMIT, filters.offset ?? 0],
  );
  return entriesOf(db, rows.map(summaryOf));
}

/** The number of items the list would hold with the same filters and search, without any limit. */
export async function countItems(db: CacheExecutor, filters: ItemFilters = {}): Promise<number> {
  const selection = selectionOf(filters);
  if (selection === null) {
    return 0;
  }
  const row = await db.first<{ n: number }>(
    `SELECT count(*) AS n FROM ${selection.from} ${selection.where}`,
    selection.params,
  );
  return row?.n ?? 0;
}

/**
 * The item in progress read last (RG-101), null when none is, with its pending reading writes
 * (its summary carries them, item-fiche design D5). Its date is compared as an instant, not as
 * text: RFC 3339 without trailing zeros does not sort as text. A date missing or unreadable
 * comes last, then the newest capture.
 */
export async function itemToResume(db: CacheExecutor): Promise<LibraryEntry | null> {
  const rows = await db.all<{ id: string; read_at: string | null; created_ms: number }>(
    `SELECT id, json_extract(summary, '$.read_progress_at') AS read_at, created_ms
     FROM items WHERE read_status = 'in_progress'
     ORDER BY created_ms DESC, id DESC`,
  );
  const instantOf = (date: string | null) => {
    const ms = date === null ? NaN : Date.parse(date);
    return Number.isNaN(ms) ? -Infinity : ms;
  };
  let latest: { id: string; instant: number } | null = null;
  for (const row of rows) {
    const instant = instantOf(row.read_at);
    if (latest === null || instant > latest.instant) {
      latest = { id: row.id, instant };
    }
  }
  if (latest === null) {
    return null;
  }
  const row = await db.first<{ summary: string }>('SELECT summary FROM items WHERE id = ?', [
    latest.id,
  ]);
  const [entry] = row === null ? [] : await entriesOf(db, [summaryOf(row)]);
  return entry ?? null;
}

/** An item by its id, with the names the list gives; null for an id the copy lacks. */
export async function getEntry(db: CacheExecutor, id: string): Promise<ItemEntry | null> {
  const row = await db.first<{ item: string; summary: string }>(
    'SELECT item, summary FROM items WHERE id = ?',
    [id],
  );
  const [entry] = row === null ? [] : await entriesOf(db, [summaryOf(row)]);
  if (row === null || entry === undefined) {
    return null;
  }
  const { summary: _, ...names } = entry;
  return { ...names, item: JSON.parse(row.item) as Item };
}

/**
 * An item as the fiche shows it (item-fiche design D8): `writes` are the item's rows of the queue,
 * pending and accepted; null for an id the copy lacks. The copy and the queue are two reads: any
 * interleaving shows a write, since an accepted row stays until the sync after it.
 */
export async function getFicheEntry(
  db: CacheExecutor,
  writes: readonly QueuedWrite[],
  id: string,
): Promise<FicheEntry | null> {
  const row = await db.first<{ item: string; summary: string }>(
    'SELECT item, summary FROM items WHERE id = ?',
    [id],
  );
  const [entry] = row === null ? [] : await entriesOf(db, [summaryOf(row)]);
  if (row === null || entry === undefined) {
    return null;
  }
  const { shown, extraTagNames } = overlayItem(
    JSON.parse(row.item) as Item,
    writes,
    await tagIdsByName(db),
  );
  const tags: FicheEntry['tags'] = [
    ...entry.tags,
    ...extraTagNames.map((name) => ({ id: null, name })),
  ].sort(byName);
  return {
    category: entry.category,
    contentTypeName: entry.contentTypeName,
    tags,
    item: shown,
    pendingCount: writes.filter((write) => write.itemId === id && write.acceptedMs === null).length,
  };
}

function summaryOf(row: { summary: string }): ItemSummary {
  return JSON.parse(row.summary) as ItemSummary;
}

/** The complete Item the server answered, fiche included; null for an id the copy lacks. */
export async function getItem(db: CacheExecutor, id: string): Promise<Item | null> {
  const row = await db.first<{ item: string }>('SELECT item FROM items WHERE id = ?', [id]);
  return row === null ? null : (JSON.parse(row.item) as Item);
}

/**
 * The categories as a tree (design D14): roots by name, each with its subcategories by name; a
 * subcategory whose root is absent comes among the roots. Each carries the colour to show and
 * the number of the copy's items in it and its subcategories.
 */
export async function listCategories(db: CacheExecutor): Promise<CategoryNode[]> {
  const rows = await db.all<CategoryRow>(
    'SELECT id, parent_id, name, color, display_color, row FROM categories',
  );
  const counts = await db.all<{ id: number; n: number }>(
    'SELECT category_id AS id, count(*) AS n FROM items WHERE category_id IS NOT NULL GROUP BY category_id',
  );
  const own = new Map(counts.map((count) => [count.id, count.n]));
  const byId = new Map(rows.map((row) => [row.id, row]));
  const toCategory = (row: CategoryRow, itemCount: number): Category => ({
    ...(JSON.parse(row.row) as Category),
    parent_id: row.parent_id,
    name: row.name,
    color: row.color,
    display_color: colourOf(row, byId),
    item_count: itemCount,
  });

  const childrenOf = new Map<number, CategoryRow[]>();
  const tops: CategoryRow[] = [];
  for (const row of rows) {
    if (row.parent_id !== null && byId.has(row.parent_id)) {
      childrenOf.set(row.parent_id, [...(childrenOf.get(row.parent_id) ?? []), row]);
    } else {
      tops.push(row);
    }
  }
  return tops.sort(byName).map((top) => {
    const children = (childrenOf.get(top.id) ?? []).sort(byName);
    const childCount = children.reduce((sum, child) => sum + (own.get(child.id) ?? 0), 0);
    return {
      ...toCategory(top, (own.get(top.id) ?? 0) + childCount),
      subcategories: children.map((child) => toCategory(child, own.get(child.id) ?? 0)),
    };
  });
}

/** The content types by name, each with the number of the copy's items of that type. */
export async function listContentTypes(db: CacheExecutor): Promise<ContentType[]> {
  const rows = await db.all<{ row: string; name: string; n: number }>(
    `SELECT ct.row, ct.name, (SELECT count(*) FROM items i WHERE i.content_type = ct.key) AS n
     FROM content_types ct`,
  );
  return rows
    .map((row) => ({ ...(JSON.parse(row.row) as ContentType), name: row.name, item_count: row.n }))
    .sort(byName);
}

/** The tags by name, each with the number of the copy's items carrying it. */
export async function listTags(db: CacheExecutor): Promise<Tag[]> {
  const rows = await db.all<{ id: number; name: string; n: number }>(
    `SELECT t.id, t.name, (SELECT count(*) FROM item_tags it WHERE it.tag_id = t.id) AS n
     FROM tags t`,
  );
  return rows.map((row) => ({ id: row.id, name: row.name, item_count: row.n })).sort(byName);
}

/**
 * Its own colour, else, when its root is in the copy, the colour the server sent for the root,
 * else the colour the server sent for it (RG-59, design D14): a root recoloured or uncoloured
 * recolours its subcategories without the server rewriting them.
 */
function colourOf(row: CategoryRow, byId: Map<number, CategoryRow>): string {
  const root = row.parent_id === null ? undefined : byId.get(row.parent_id);
  return row.color ?? (root === undefined ? row.display_color : root.display_color);
}

/** The order of names shown to the user, the same for every list. */
function byName(a: { name: string }, b: { name: string }): number {
  return a.name.localeCompare(b.name, 'fr');
}

/** A failed item, as « Échecs » of Réglages lists it (settings design D5). */
export type FailedEntry = {
  id: string;
  title: string;
  isPrivate: boolean;
  /** Its category with the colour to show, null when the copy holds none (« À trier »). */
  category: LibraryEntry['category'];
  /** The reason of its last error, as the server sent it; null without one. */
  lastError: string | null;
};

/**
 * The items of the copy whose processing status is failed (RG-35), most recently updated first,
 * with their names and the reason of their last error, read from the Item the server answered.
 */
export async function listFailed(db: CacheExecutor): Promise<FailedEntry[]> {
  const rows = await db.all<{ summary: string; last_error: string | null }>(
    `SELECT summary, json_extract(item, '$.last_error') AS last_error
     FROM items WHERE status = 'failed'
     ORDER BY updated_ms DESC, id`,
  );
  const entries = await entriesOf(db, rows.map(summaryOf));
  return entries.map(({ summary, category }, index) => ({
    id: summary.id,
    title: summary.title,
    isPrivate: summary.is_private,
    category,
    lastError: rows[index]?.last_error ?? null,
  }));
}

/** What the « Revue de la nuit » block counts (review design D4). */
export type ReviewCounts = { items: number; categories: number; types: number };

/**
 * The items analysed strictly after the copy's review date (every analysed item before a first
 * review), compared as instants, with the live proposals of the copy; null while the review date
 * is unknown (review design D4). Private items count as the others (RG-13, RG-70).
 */
export async function reviewCounts(db: CacheExecutor): Promise<ReviewCounts | null> {
  // One statement: the review date and the counts come from the same state of the copy.
  const row = await db.first<ReviewCounts & { known: number }>(
    `SELECT s.review_known AS known,
       (SELECT count(*) FROM items i WHERE i.analyzed_ms IS NOT NULL
         AND (s.last_review_ms IS NULL OR i.analyzed_ms > s.last_review_ms)) AS items,
       (SELECT count(*) FROM categories WHERE json_extract(row, '$.status') = 'proposed')
         AS categories,
       (SELECT count(*) FROM content_types WHERE json_extract(row, '$.status') = 'proposed')
         AS types
     FROM sync_state s WHERE s.id = 1`,
  );
  if (row === null || row.known === 0) {
    return null;
  }
  return { items: row.items, categories: row.categories, types: row.types };
}

/** An item of the review, as the copy holds it, and whether its category and type are proposed. */
export type ReviewEntry = LibraryEntry & { categoryProposed: boolean; typeProposed: boolean };

/**
 * The items of a review in its order (review design D8): each as the copy holds it now, else as
 * the review answered it; the names from the copy, with whether its category and type are
 * proposals. The list is the review's, what each card shows follows the syncs.
 */
export async function reviewEntries(
  db: CacheExecutor,
  summaries: ItemSummary[],
): Promise<ReviewEntry[]> {
  const current = new Map<string, ItemSummary>();
  for (let start = 0; start < summaries.length; start += BULK) {
    const ids = summaries.slice(start, start + BULK).map((summary) => summary.id);
    const rows = await db.all<{ id: string; summary: string }>(
      `SELECT id, summary FROM items WHERE id IN (${ids.map(() => '?').join(', ')})`,
      ids,
    );
    for (const row of rows) {
      current.set(row.id, summaryOf(row));
    }
  }
  const entries = await entriesOf(
    db,
    summaries.map((summary) => current.get(summary.id) ?? summary),
  );
  const proposedCategories = new Set(
    (
      await db.all<{ id: number }>(
        "SELECT id FROM categories WHERE json_extract(row, '$.status') = 'proposed'",
      )
    ).map((row) => row.id),
  );
  const proposedTypes = new Set(
    (
      await db.all<{ key: string }>(
        "SELECT key FROM content_types WHERE json_extract(row, '$.status') = 'proposed'",
      )
    ).map((row) => row.key),
  );
  return entries.map((entry) => ({
    ...entry,
    categoryProposed: entry.category !== null && proposedCategories.has(entry.category.id),
    typeProposed:
      entry.contentTypeName !== null &&
      entry.summary.content_type !== null &&
      proposedTypes.has(entry.summary.content_type),
  }));
}

/** The name of every category of the copy, by id. */
export async function categoryNames(db: CacheExecutor): Promise<Record<number, string>> {
  const rows = await db.all<{ id: number; name: string }>('SELECT id, name FROM categories');
  return Object.fromEntries(rows.map((row) => [row.id, row.name]));
}

const BULK = 500;

async function entriesOf(db: CacheExecutor, summaries: ItemSummary[]): Promise<LibraryEntry[]> {
  if (summaries.length === 0) {
    return [];
  }
  const categories = await db.all<CategoryRow>(
    'SELECT id, parent_id, name, color, display_color, row FROM categories',
  );
  const byId = new Map(categories.map((row) => [row.id, row]));
  const types = await db.all<{ key: string; name: string }>('SELECT key, name FROM content_types');
  const typeNames = new Map(types.map((type) => [type.key, type.name]));
  const tagsOf = new Map<string, { id: number; name: string }[]>();
  for (let start = 0; start < summaries.length; start += BULK) {
    const ids = summaries.slice(start, start + BULK).map((summary) => summary.id);
    const rows = await db.all<{ item_id: string; id: number; name: string }>(
      `SELECT it.item_id, t.id, t.name FROM item_tags it JOIN tags t ON t.id = it.tag_id
       WHERE it.item_id IN (${ids.map(() => '?').join(', ')})`,
      ids,
    );
    for (const row of rows) {
      tagsOf.set(row.item_id, [...(tagsOf.get(row.item_id) ?? []), { id: row.id, name: row.name }]);
    }
  }

  for (const tags of tagsOf.values()) {
    tags.sort(byName);
  }

  return summaries.map((summary) => {
    const row = summary.category_id === null ? undefined : byId.get(summary.category_id);
    const root = row === undefined || row.parent_id === null ? undefined : byId.get(row.parent_id);
    return {
      summary,
      category:
        row === undefined
          ? null
          : {
              id: row.id,
              name: row.name,
              color: colourOf(row, byId),
              root: root === undefined ? null : { id: root.id, name: root.name },
            },
      contentTypeName:
        summary.content_type === null ? null : (typeNames.get(summary.content_type) ?? null),
      tags: tagsOf.get(summary.id) ?? [],
    };
  });
}
