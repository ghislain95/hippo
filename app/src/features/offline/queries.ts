import type { components } from '@/api/schema.gen';
import type { CacheExecutor, SqlValue } from '@/features/offline/db/CacheDb';
import { matchExpression, searchWords } from '@/features/offline/searchQuery';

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
  limit?: number;
  offset?: number;
};

/** One card of the library: the item's summary and the names the copy holds for it. */
export type LibraryEntry = {
  summary: ItemSummary;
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

/**
 * The library list from the copy alone (design D13): newest capture first; pinned first within
 * a category; by relevance with a search, the title weighing 10. A filter on a type, category or
 * tag absent from the copy answers an empty list, as the server does.
 */
export async function listItems(
  db: CacheExecutor,
  filters: ItemFilters = {},
): Promise<LibraryEntry[]> {
  const where: string[] = [];
  const params: SqlValue[] = [];
  let from = 'items';
  const words = filters.q === undefined ? null : searchWords(filters.q);
  // A query without any word has nothing to match; À trier holds no item of a category.
  if (words?.length === 0 || (filters.unsorted && filters.categoryId !== undefined)) {
    return [];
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
  const order =
    words !== null
      ? 'bm25(items_fts, 10.0, 1.0, 1.0, 1.0, 1.0), items.created_ms DESC, items.id DESC'
      : filters.categoryId !== undefined
        ? 'items.is_pinned DESC, items.created_ms DESC, items.id DESC'
        : 'items.created_ms DESC, items.id DESC';
  params.push(filters.limit ?? DEFAULT_LIST_LIMIT, filters.offset ?? 0);

  const rows = await db.all<{ summary: string }>(
    `SELECT items.summary FROM ${from}
     ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY ${order} LIMIT ? OFFSET ?`,
    params,
  );
  const summaries = rows.map((row) => JSON.parse(row.summary) as ItemSummary);
  return entriesOf(db, summaries);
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
