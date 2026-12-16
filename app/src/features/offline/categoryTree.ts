// The categories of the copy as a tree of any depth (category-levels design D7). Pure. Every list
// of categories reads `flattenTree`.
import type { components } from '@/api/schema.gen';

type Category = components['schemas']['Category'];

/** A category with those directly under it, in the order of the user, each with its own. */
export type CategoryNode = Category & { subcategories: CategoryNode[] };

/** A row of a list of categories: those above it, its root first, and how many they are. */
export type CategoryRowOfTree = { category: CategoryNode; parents: Category[]; depth: number };

/** What a category shows, and those below it without their own. */
type CategoryDisplay = Pick<Category, 'display_color' | 'display_icon'>;

/** A category as the copy stores it. */
export type CategoryRow = {
  id: number;
  parent_id: number | null;
  name: string;
  color: string | null;
  display_color: string;
  row: string;
};

/**
 * The answer a row keeps: an older server sent no icon (category-icons design D7), nor any position
 * (category-order design D1).
 */
export type StoredCategory = Omit<Category, 'icon' | 'display_icon' | 'position'> &
  Partial<Pick<Category, 'icon' | 'display_icon' | 'position'>>;

/** What is shown of a category without any icon, nor above it (RG-130). */
const DEFAULT_ICON: Category['display_icon'] = 'folder';

/** The order of names shown to the user, for the types and the tags. */
export function byName(a: { name: string }, b: { name: string }): number {
  return a.name.localeCompare(b.name, 'fr');
}

/**
 * The order of siblings (RG-132): those with a position first, by position, then the others by
 * name; the id settles what is left. The one order of every list of categories.
 */
export function bySiblingOrder(
  a: Pick<Category, 'id' | 'name' | 'position'>,
  b: Pick<Category, 'id' | 'name' | 'position'>,
): number {
  const [first, second] = [a.position ?? Infinity, b.position ?? Infinity];
  return (first === second ? 0 : first - second) || byName(a, b) || a.id - b.id;
}

/**
 * The tree of the rows, every one exactly once: the roots, each with those under it, siblings in
 * the order of the user (`bySiblingOrder`). A category whose parent is absent is among the roots.
 * So is one category of a loop, the smallest id, with the others under it: a sync cut between two
 * pages leaves one until the next.
 *
 * Each category has the colour and the icon to show (its own, else that of the nearest category
 * above with one, else what the server sent for the highest, RG-59, RG-130) and the number of items
 * in it and below it, from `own`, the number directly in each.
 */
export function categoryTree(
  rows: readonly CategoryRow[],
  own: ReadonlyMap<number, number> = new Map(),
): CategoryNode[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const parentOf = (row: CategoryRow) =>
    row.parent_id === null ? undefined : byId.get(row.parent_id);
  const under = new Map<number, CategoryRow[]>();
  const tops: CategoryRow[] = [];
  for (const row of rows) {
    const parent = parentOf(row);
    if (parent === undefined) {
      tops.push(row);
    } else {
      under.set(parent.id, [...(under.get(parent.id) ?? []), row]);
    }
  }

  const placed = new Set<number>();
  const nodeOf = (row: CategoryRow, above: CategoryDisplay | null): CategoryNode => {
    placed.add(row.id);
    const stored = JSON.parse(row.row) as StoredCategory;
    const display = {
      display_color: row.color ?? above?.display_color ?? row.display_color,
      display_icon: stored.icon ?? above?.display_icon ?? stored.display_icon ?? DEFAULT_ICON,
    };
    const subcategories = (under.get(row.id) ?? [])
      .filter((child) => !placed.has(child.id))
      .map((child) => nodeOf(child, display))
      .sort(bySiblingOrder);
    return {
      ...stored,
      parent_id: row.parent_id,
      name: row.name,
      color: row.color,
      icon: stored.icon ?? null,
      position: stored.position ?? null,
      ...display,
      item_count: subcategories.reduce((sum, sub) => sum + sub.item_count, own.get(row.id) ?? 0),
      subcategories,
    };
  };

  const tree = tops.map((row) => nodeOf(row, null));
  for (const row of rows) {
    if (!placed.has(row.id)) {
      tree.push(nodeOf(firstOfLoop(row, parentOf), null));
    }
  }
  return tree.sort(bySiblingOrder);
}

/** The category of smallest id in the loop found going up from a row no root reaches. */
function firstOfLoop(
  row: CategoryRow,
  parentOf: (row: CategoryRow) => CategoryRow | undefined,
): CategoryRow {
  const met = new Set<CategoryRow>();
  let inLoop = row;
  while (!met.has(inLoop)) {
    met.add(inLoop);
    inLoop = parentOf(inLoop) ?? inLoop;
  }
  let first = inLoop;
  let above = parentOf(inLoop) ?? inLoop;
  while (above !== inLoop) {
    first = above.id < first.id ? above : first;
    above = parentOf(above) ?? inLoop;
  }
  return first;
}

/** The rows of a list of categories, in order: each one, then those under it. */
export function flattenTree(tree: readonly CategoryNode[]): CategoryRowOfTree[] {
  const rowsOf = (nodes: readonly CategoryNode[], parents: Category[]): CategoryRowOfTree[] =>
    nodes.flatMap((category) => [
      { category, parents, depth: parents.length },
      ...rowsOf(category.subcategories, [...parents, category]),
    ]);
  return rowsOf(tree, []);
}

/** The path of a category: the names from its root down, « Tech › Dev › Java & Spring ». */
export function pathOf(category: { name: string }, parents: readonly { name: string }[]): string {
  return [...parents, category].map(({ name }) => name).join(' › ');
}
