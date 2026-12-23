import type { components } from '@/api/schema.gen';
import type { CacheExecutor } from '@/features/offline/db/CacheDb';

type RelatedItem = components['schemas']['RelatedItem'];

/**
 * The links of an item (RG-144): none on one an older server answered, or an older app copied,
 * without the member.
 */
export function relatedOf(item: { related?: RelatedItem[] }): RelatedItem[] {
  return item.related ?? [];
}

/**
 * The titles the copy holds now for the items linked to one, by id (related-items design D11): an
 * item it does not hold has none.
 */
export async function relatedTitlesOf(
  db: CacheExecutor,
  item: { related?: RelatedItem[] },
): Promise<Record<string, string>> {
  const ids = relatedOf(item).map((related) => related.item_id);
  if (ids.length === 0) {
    return {};
  }
  const rows = await db.all<{ id: string; title: string }>(
    `SELECT id, json_extract(summary, '$.title') AS title FROM items
     WHERE id IN (SELECT value FROM json_each(?))`,
    [JSON.stringify(ids)],
  );
  return Object.fromEntries(rows.map(({ id, title }) => [id, title]));
}
