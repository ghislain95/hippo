import type { components } from '@/api/schema.gen';
import {
  byName,
  categoryTree,
  flattenTree,
  pathOf,
  type CategoryNode,
  type CategoryRow,
  type Filed,
} from '@/features/offline/categoryTree';
import type { CacheExecutor, SqlValue } from '@/features/offline/db/CacheDb';
import { otherCategoryIds } from '@/features/offline/itemCategories';
import { overlayItem, tagIdsByName } from '@/features/offline/overlay';
import type { QueuedWrite } from '@/features/offline/queue/WriteQueue';
import { PLACE_THRESHOLD, type KeptPlace } from '@/features/offline/reading';
import { otherTitlesOf } from '@/features/offline/relatedItems';
import { isBlank, matchExpression, searchWords } from '@/features/offline/searchQuery';
import { startOfDay } from '@/ui/dates';
import { hashOf } from '@/ui/hashOf';

type Item = components['schemas']['Item'];
type ItemSummary = components['schemas']['ItemSummary'];
type ContentType = components['schemas']['ContentType'];
type Tag = components['schemas']['Tag'];
type ReadStatus = components['schemas']['ReadStatus'];

/** Filters and search of the library list (RG-96), combinable. */
export type ItemFilters = {
  /** The search: every word required, from its start, ignoring case and accents (RG-95). */
  q?: string;
  /** A content type key. */
  type?: string;
  /** A category, with every category below it. */
  categoryId?: number;
  /** Every tag is required. */
  tagIds?: number[];
  /** As the user reads it: `read` is every item opened, `in_progress` those whose place is kept. */
  readStatus?: ReadStatus;
  pinned?: boolean;
  /** À trier: the items without category (RG-13). */
  unsorted?: boolean;
  /** The items that have a fiche, kept while a new analysis is queued. */
  hasFiche?: boolean;
  /** Captured at this instant or after it, in ms: the start of a period (RG-152). */
  capturedFrom?: number;
  /** Captured before this instant, itself left out: the end of a period. */
  capturedBefore?: number;
  /**
   * The pinned items first, then the others, as the library lists them (RG-77, RG-131). Without
   * effect on a search, which keeps its relevance, nor on À trier (`putsPinnedFirst`).
   */
  pinnedFirst?: boolean;
  limit?: number;
  offset?: number;
};

/** The names the copy holds for an item. */
type Names = {
  /** Its category with the colour and icon to show, null when the copy holds none. */
  category: {
    id: number;
    name: string;
    color: string;
    icon: CategoryNode['display_icon'];
    /** The categories above it in the copy, its root first. */
    parents: { id: number; name: string }[];
  } | null;
  /** The other categories it is in, among those of the copy, in the order of the tree (RG-50). */
  otherCategories: { id: number; name: string }[];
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
 * its names, the names of its new tags the copy holds no tag for (id null), how many of its
 * writes the server has not accepted yet, and the titles of the items linked to it or compared.
 */
export type FicheEntry = Omit<Names, 'tags'> & {
  item: Item;
  tags: { id: number | null; name: string }[];
  pendingCount: number;
  /** The title of each item linked to it or compared with it that the copy holds, by id (RG-144, RG-158). */
  otherTitles: Record<string, string>;
};

export const DEFAULT_LIST_LIMIT = 50;

/** Written with the fiche, cleared only by a deletion: kept while a new analysis is queued. */
const HAS_FICHE = "json_extract(items.summary, '$.content_ok') IS NOT NULL";

/** What `isRead` and `placeKept` say (`reading.ts`); the parameter is `PLACE_THRESHOLD`. */
const IS_READ = "items.read_status <> 'to_read'";
const PLACE_KEPT =
  "items.read_status = 'in_progress' AND json_extract(items.summary, '$.read_progress') >= ?";

/** The rows a list holds; null when its filters and search can match none. */
type Selection = { from: string; where: string; params: SqlValue[]; searching: boolean };

/** Shared by the list, its count and its dates, so that they can never disagree (library design D3). */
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
    // The items in the category or in one below it, as their main one or another, only while the
    // category is in the copy. UNION, never UNION ALL, and no other column: `under` ends on two
    // categories under each other, and an item in several of them comes once.
    where.push(`items.id IN (
      WITH RECURSIVE under(id) AS (
        SELECT id FROM categories WHERE id = ?
        UNION
        SELECT c.id FROM under JOIN categories c ON c.parent_id = under.id)
      SELECT i.id FROM under JOIN items i ON i.category_id = under.id
      UNION
      SELECT ic.item_id FROM under JOIN item_categories ic ON ic.category_id = under.id)`);
    params.push(filters.categoryId);
  }
  for (const tagId of new Set(filters.tagIds ?? [])) {
    where.push(`EXISTS (SELECT 1 FROM item_tags it JOIN tags t ON t.id = it.tag_id
      WHERE it.item_id = items.id AND it.tag_id = ?)`);
    params.push(tagId);
  }
  if (filters.readStatus === 'read') {
    where.push(IS_READ);
  } else if (filters.readStatus === 'in_progress') {
    where.push(PLACE_KEPT);
    params.push(PLACE_THRESHOLD);
  } else if (filters.readStatus === 'to_read') {
    where.push("items.read_status = 'to_read'");
  }
  if (filters.pinned) {
    where.push('items.is_pinned = 1');
  }
  if (filters.unsorted) {
    where.push('items.category_id IS NULL');
  }
  if (filters.hasFiche) {
    where.push(HAS_FICHE);
  }
  if (filters.capturedFrom !== undefined) {
    where.push('items.created_ms >= ?');
    params.push(filters.capturedFrom);
  }
  if (filters.capturedBefore !== undefined) {
    where.push('items.created_ms < ?');
    params.push(filters.capturedBefore);
  }
  return {
    from,
    where: where.length > 0 ? `WHERE ${where.join(' AND ')}` : '',
    params,
    searching: words !== null,
  };
}

/** Whether a list has its pinned items first: asked for, in neither a search nor À trier (RG-77). */
export function putsPinnedFirst(filters: ItemFilters): boolean {
  const searching = filters.q !== undefined && !isBlank(filters.q);
  return filters.pinnedFirst === true && !searching && filters.unsorted !== true;
}

/**
 * The library list from the copy alone (offline-cache design D13): newest capture first; the pinned
 * items first when the list asks for them (`putsPinnedFirst`); by relevance with a search, the title
 * weighing 10. A filter on a type, category or tag absent from the copy answers an empty list, as
 * the server does.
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
    : putsPinnedFirst(filters)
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

/** When an item was captured, and whether it is pinned: what its band is made of (RG-131). */
export type ListDate = { pinned: boolean; createdMs: number };

/**
 * The date and the pin of every item the list holds, read or not yet, in no order: the numbers of
 * its bands are true from its first page (library-shelves design D6).
 */
export async function listDates(db: CacheExecutor, filters: ItemFilters = {}): Promise<ListDate[]> {
  const selection = selectionOf(filters);
  if (selection === null) {
    return [];
  }
  const rows = await db.all<{ pinned: number; ms: number }>(
    `SELECT items.is_pinned AS pinned, items.created_ms AS ms
     FROM ${selection.from} ${selection.where}`,
    selection.params,
  );
  return rows.map((row) => ({ pinned: row.pinned === 1, createdMs: row.ms }));
}

/** An item as « Plonger » sorts and draws it: neither its summary nor its names (dive design D1). */
export type DatedItem = { id: string; createdMs: number; hasFiche: boolean };

/** Every item of the copy, newest capture first. */
export async function datedItems(db: CacheExecutor): Promise<DatedItem[]> {
  const rows = await db.all<{ id: string; ms: number; fiche: number }>(
    `SELECT items.id, items.created_ms AS ms, ${HAS_FICHE} AS fiche FROM items
     ORDER BY items.created_ms DESC, items.id DESC`,
  );
  return rows.map((row) => ({ id: row.id, createdMs: row.ms, hasFiche: row.fiche === 1 }));
}

/** Whether an item of the copy has a fiche: « Plonger » has something to show (RG-152). */
export async function holdsFiche(db: CacheExecutor): Promise<boolean> {
  return (await db.first(`SELECT 1 FROM items WHERE ${HAS_FICHE} LIMIT 1`)) !== null;
}

/**
 * The rank of an item on the day of `now`, by the phone: the lowest are drawn (RG-151, RG-152).
 * Nothing is stored: the same item has the same one all day, on every iPhone.
 */
export function rankOn(now: number, id: string): number {
  return hashOf(`${new Date(now).toDateString()} ${id}`);
}

/** The newest items to read that have a fiche: the block « À lire » (RG-100). */
export function fichesToRead(db: CacheExecutor, limit: number): Promise<LibraryEntry[]> {
  return listItems(db, { readStatus: 'to_read', hasFiche: true, limit });
}

/** The first of them that is not this item, offered at the end of its fiche (RG-162); null without any. */
export async function nextFiche(db: CacheExecutor, itemId: string): Promise<LibraryEntry | null> {
  const firsts = await fichesToRead(db, 2);
  return firsts.find(({ summary }) => summary.id !== itemId) ?? null;
}

/**
 * The item read last among those whose place is kept (RG-101), null without any, with its pending
 * reading writes (its summary carries them, item-fiche design D5). Its date is compared as an
 * instant, not as text: RFC 3339 without trailing zeros does not sort as text. A date missing or
 * unreadable comes last, then the newest capture.
 */
export async function itemToResume(db: CacheExecutor): Promise<LibraryEntry | null> {
  const rows = await db.all<{ id: string; read_at: string | null; created_ms: number }>(
    `SELECT id, json_extract(summary, '$.read_progress_at') AS read_at, created_ms
     FROM items WHERE ${PLACE_KEPT}
     ORDER BY created_ms DESC, id DESC`,
    [PLACE_THRESHOLD],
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
  return latest === null ? null : summaryEntry(db, latest.id);
}

/** The analysis date of an item, as the server wrote it: the fiche a position is measured on (RG-62). */
const ANALYZED_AT = "json_extract(items.item, '$.analyzed_at')";

/** The analysis date of the copy's item: null when never analysed, undefined when absent. */
export async function analysisDateOf(
  db: CacheExecutor,
  itemId: string,
): Promise<string | null | undefined> {
  const row = await db.first<{ analyzed_at: string | null }>(
    `SELECT ${ANALYZED_AT} AS analyzed_at FROM items WHERE id = ?`,
    [itemId],
  );
  return row === null ? undefined : row.analyzed_at;
}

/**
 * The place an item keeps (RG-75), with its pending writes, and the analysis it was measured on; null
 * without a place, or when the item was never analysed.
 */
export async function keptPlace(db: CacheExecutor, itemId: string): Promise<KeptPlace | null> {
  const row = await db.first<{ progress: number; analyzed_at: string | null }>(
    `SELECT json_extract(summary, '$.read_progress') AS progress, ${ANALYZED_AT} AS analyzed_at
     FROM items WHERE id = ? AND ${PLACE_KEPT}`,
    [itemId, PLACE_THRESHOLD],
  );
  return row === null || row.analyzed_at === null
    ? null
    : { progress: row.progress, analyzedAt: row.analyzed_at };
}

/** An item is forgotten once it was captured more days ago than these (RG-151). */
const FORGOTTEN_DAYS = 30;

/**
 * The item that comes back up on the day of `now` (RG-151, today-scene design D8), null without any:
 * of the items to read that have a fiche, captured more than 30 days ago and not among those `shown`
 * by « À lire », the one whose rank of the day is the lowest (`rankOn`): the same copy gives the same
 * item, on every iPhone. The days are those of the phone, so that no item becomes old enough
 * in the middle of one, and changes the draw.
 */
export async function forgottenItem(
  db: CacheExecutor,
  { now, shown }: { now: number; shown: readonly string[] },
): Promise<LibraryEntry | null> {
  // In the order of the index: two iPhones that received them in another order read them in this one.
  const rows = await db.all<{ id: string }>(
    `SELECT items.id FROM items
     WHERE items.created_ms < ? AND items.read_status = 'to_read' AND ${HAS_FICHE}
     ORDER BY items.created_ms DESC, items.id DESC`,
    [startOfDay(now, FORGOTTEN_DAYS)],
  );
  let lowest: { id: string; rank: number } | null = null;
  for (const { id } of rows) {
    if (!shown.includes(id)) {
      const rank = rankOn(now, id);
      if (lowest === null || rank < lowest.rank) {
        lowest = { id, rank };
      }
    }
  }
  return lowest === null ? null : summaryEntry(db, lowest.id);
}

/**
 * An item is in a bottle once it was last read more days ago than these, on one Sunday only of this many
 * that follow (RG-167).
 */
const BOTTLE = { days: 30, sundays: 8 };

/**
 * When the only Sunday of a reading starts, by the phone (sea-fantasies design D1): it follows from the
 * item and from when it was last read. Nothing has to remember what was ignored, for it never comes back.
 */
export function bottleSunday(id: string, readAt: number): number {
  const over = startOfDay(readAt, -(BOTTLE.days + 1));
  const toSunday = (7 - new Date(over).getDay()) % 7;
  const weeks = hashOf(`${id} ${readAt}`) % BOTTLE.sundays;
  // By the calendar: a week may last an hour less, or more.
  return startOfDay(over, -(toSunday + 7 * weeks));
}

/** What a bottle holds: an item, and when it was last read. */
export type Bottle = { entry: LibraryEntry; readAt: number };

/**
 * The item the bottle of Aujourd'hui gives back (RG-167, sea-fantasies design D1); null without any, and,
 * the copy not even read, on every day of the phone but Sunday. Of the read items that have a fiche and
 * whose Sunday it is, the one whose rank of the day is the lowest, as `forgottenItem`. « Read » is what the
 * user calls so (`isRead`): opened is enough. `shown`, the item of « Reprendre la lecture », is left out.
 * The date is the one of the summary, pending writes included: read to its end again, an item may keep it.
 */
export async function bottleItem(
  db: CacheExecutor,
  { now, shown }: { now: number; shown: string | null },
): Promise<Bottle | null> {
  if (new Date(now).getDay() !== 0) {
    return null;
  }
  const today = startOfDay(now);
  const rows = await db.all<{ id: string; read_at: string | null }>(
    `SELECT items.id, json_extract(items.summary, '$.read_progress_at') AS read_at FROM items
     WHERE ${IS_READ} AND ${HAS_FICHE}
     ORDER BY items.created_ms DESC, items.id DESC`,
  );
  let lowest: { id: string; readAt: number; rank: number } | null = null;
  for (const { id, read_at } of rows) {
    // No date, or one that cannot be read, is no number: no Sunday is its own.
    const readAt = read_at === null ? NaN : Date.parse(read_at);
    if (id !== shown && bottleSunday(id, readAt) === today) {
      const rank = rankOn(now, id);
      if (lowest === null || rank < lowest.rank) {
        lowest = { id, readAt, rank };
      }
    }
  }
  if (lowest === null) {
    return null;
  }
  const entry = await summaryEntry(db, lowest.id);
  return entry === null ? null : { entry, readAt: lowest.readAt };
}

/** An item as a list gives it; null for an id the copy lacks. */
async function summaryEntry(db: CacheExecutor, id: string): Promise<LibraryEntry | null> {
  const [entry] = await entriesById(db, [id]);
  return entry ?? null;
}

/** Some items as a list gives them, in the order of `ids`, without those the copy lacks. */
export async function entriesById(
  db: CacheExecutor,
  ids: readonly string[],
): Promise<LibraryEntry[]> {
  const found = new Map<string, ItemSummary>();
  for (let start = 0; start < ids.length; start += BULK) {
    const some = ids.slice(start, start + BULK);
    const rows = await db.all<{ id: string; summary: string }>(
      `SELECT id, summary FROM items WHERE id IN (${some.map(() => '?').join(', ')})`,
      some,
    );
    for (const row of rows) {
      found.set(row.id, summaryOf(row));
    }
  }
  return entriesOf(
    db,
    ids.flatMap((id) => found.get(id) ?? []),
  );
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
 * interleaving shows a write, since an accepted row stays until the sync after it. The names are
 * those of the item with its writes, not of its row, which may still wait to be written again.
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
  if (row === null) {
    return null;
  }
  const tagIds = await tagIdsByName(db);
  const { shown, extraTagNames } = overlayItem(JSON.parse(row.item) as Item, writes, tagIds);
  const { category_id, secondary_category_ids, content_type } = shown;
  const [entry] = await entriesOf(db, [
    { ...summaryOf(row), category_id, secondary_category_ids, content_type },
  ]);
  if (entry === undefined) {
    return null;
  }
  const tags: FicheEntry['tags'] = [
    ...[...tagIds]
      .filter(([, tagId]) => shown.tag_ids.includes(tagId))
      .map(([name, tagId]) => ({ id: tagId, name })),
    ...extraTagNames.map((name) => ({ id: null, name })),
  ].sort(byName);
  return {
    category: entry.category,
    otherCategories: entry.otherCategories,
    contentTypeName: entry.contentTypeName,
    tags,
    item: shown,
    pendingCount: writes.filter((write) => write.itemId === id && write.acceptedMs === null).length,
    otherTitles: await otherTitlesOf(db, shown),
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

async function readCategoryRows(db: CacheExecutor): Promise<CategoryRow[]> {
  return db.all<CategoryRow>(
    'SELECT id, parent_id, name, color, display_color, row FROM categories',
  );
}

/** The categories of the copy as a tree; its counts are all 0. */
async function readTree(db: CacheExecutor): Promise<CategoryNode[]> {
  return categoryTree(await readCategoryRows(db));
}

/** What `categoryTree` builds the tree from. */
export type CategoryRows = {
  rows: CategoryRow[];
  /** The categories of the copy's items. */
  filed: Filed;
};

/** The categories as the copy stores them, for a screen that lays changes over them. */
export async function listCategoryRows(db: CacheExecutor): Promise<CategoryRows> {
  return { rows: await readCategoryRows(db), filed: await readFiled(db) };
}

/** The categories of the items, those of one category counted by the copy: they are the most. */
async function readFiled(db: CacheExecutor): Promise<Filed> {
  const counts = await db.all<{ id: number; n: number }>(
    `SELECT category_id AS id, count(*) AS n FROM items
     WHERE category_id IS NOT NULL AND id NOT IN (SELECT item_id FROM item_categories)
     GROUP BY category_id`,
  );
  const several = await db.all<{ item_id: string; main: number; other: number }>(
    `SELECT i.id AS item_id, i.category_id AS main, ic.category_id AS other
     FROM item_categories ic JOIN items i ON i.id = ic.item_id`,
  );
  const byItem = new Map<string, number[]>();
  for (const { item_id: id, main, other } of several) {
    byItem.set(id, [...(byItem.get(id) ?? [main]), other]);
  }
  return { single: new Map(counts.map(({ id, n }) => [id, n])), several: [...byItem.values()] };
}

/**
 * The categories as a tree of any depth, each with the colour to show and the number of the copy's
 * items in it and in every category below it (category-levels design D7).
 */
export async function listCategories(db: CacheExecutor): Promise<CategoryNode[]> {
  const { rows, filed } = await listCategoryRows(db);
  return categoryTree(rows, filed);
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

/** A failed item, as « Échecs » of Réglages lists it (settings design D5). */
export type FailedEntry = {
  id: string;
  title: string;
  isPrivate: boolean;
  /** Its category with the colour and icon to show, null without one (« À trier »). */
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
export type ReviewEntry = LibraryEntry & {
  categoryProposed: boolean;
  typeProposed: boolean;
  /**
   * When the copy's item was analysed and last changed, as the server says it; null for an item the
   * copy does not hold.
   */
  copied: { analyzedMs: number | null; updatedMs: number } | null;
};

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
  const copied = new Map<string, ReviewEntry['copied']>();
  for (let start = 0; start < summaries.length; start += BULK) {
    const ids = summaries.slice(start, start + BULK).map((summary) => summary.id);
    const rows = await db.all<{
      id: string;
      summary: string;
      analyzed_ms: number | null;
      updated_ms: number;
    }>(
      `SELECT id, summary, analyzed_ms, updated_ms FROM items
       WHERE id IN (${ids.map(() => '?').join(', ')})`,
      ids,
    );
    for (const row of rows) {
      current.set(row.id, summaryOf(row));
      copied.set(row.id, { analyzedMs: row.analyzed_ms, updatedMs: row.updated_ms });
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
    copied: copied.get(entry.summary.id) ?? null,
    categoryProposed: entry.category !== null && proposedCategories.has(entry.category.id),
    typeProposed:
      entry.contentTypeName !== null &&
      entry.summary.content_type !== null &&
      proposedTypes.has(entry.summary.content_type),
  }));
}

/** The path of every category of the copy, by id (category-levels design D7). */
export async function categoryPaths(db: CacheExecutor): Promise<Record<number, string>> {
  return Object.fromEntries(
    flattenTree(await readTree(db)).map(({ category, parents }) => [
      category.id,
      pathOf(category, parents),
    ]),
  );
}

const BULK = 500;

async function entriesOf(db: CacheExecutor, summaries: ItemSummary[]): Promise<LibraryEntry[]> {
  if (summaries.length === 0) {
    return [];
  }
  const places = new Map(
    flattenTree(await readTree(db)).map((place) => [place.category.id, place]),
  );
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

  const treeOrder = new Map([...places.keys()].map((id, index) => [id, index]));
  const otherCategoriesOf = (summary: ItemSummary) =>
    otherCategoryIds(summary)
      .flatMap((id) => places.get(id)?.category ?? [])
      .sort((a, b) => (treeOrder.get(a.id) ?? 0) - (treeOrder.get(b.id) ?? 0))
      .map(({ id, name }) => ({ id, name }));

  return summaries.map((summary) => {
    const place = summary.category_id === null ? undefined : places.get(summary.category_id);
    return {
      summary,
      category:
        place === undefined
          ? null
          : {
              id: place.category.id,
              name: place.category.name,
              color: place.category.display_color,
              icon: place.category.display_icon,
              parents: place.parents.map(({ id, name }) => ({ id, name })),
            },
      otherCategories: otherCategoriesOf(summary),
      contentTypeName:
        summary.content_type === null ? null : (typeNames.get(summary.content_type) ?? null),
      tags: tagsOf.get(summary.id) ?? [],
    };
  });
}
