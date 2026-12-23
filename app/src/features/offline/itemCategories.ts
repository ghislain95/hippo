// The categories of an item: a main one and others (RG-50, ADR-0052). Pure.

/** The main category of an item, null for À trier, and the others it is in, in order. */
export type Filing = { main: number | null; others: readonly number[] };

/**
 * The other categories of an item or of its summary, main one excluded: none on one an older server
 * answered, without the member, or an older app summed up.
 */
export function otherCategoryIds(item: {
  category_id: number | null;
  secondary_category_ids?: readonly number[];
}): number[] {
  return item.category_id === null
    ? []
    : [...new Set(item.secondary_category_ids)].filter((id) => id !== item.category_id);
}
