// What creating a category or a type needs (filing-sheet design D5, category-card design D5, D10): the
// place offered, the colour of a root, and what was created, shown before the copy holds it. Pure.
import type { components } from '@/api/schema.gen';
import {
  byName,
  bySiblingOrder,
  flattenTree,
  type CategoryNode,
} from '@/features/offline/categoryTree';
import type { Filing } from '@/features/offline/itemCategories';
import { CATEGORY_PALETTE } from '@/ui/categoryPalette';

import { categoryNameKey } from './arrange/categoryKey';
import { findInTree } from './categoryChanges';
import { aboveChecked, categoriesOf } from './filing';
import { oneLine } from './names';

type Category = components['schemas']['Category'];
type ContentType = components['schemas']['ContentType'];

/** The categories and the types an item can be given. */
export type Library = { tree: CategoryNode[]; types: ContentType[] };

/** What the sheet created, in the order it was. */
export type Created = { categories: readonly Category[]; types: readonly ContentType[] };

/**
 * The tree with a category the server has just created, drawn as the copy will once it holds it
 * (`categoryTree`): under its parent, in the order of siblings, with the colour and the icon of
 * those above when it has none; among the roots when its parent is absent. The same tree once the
 * copy holds it.
 */
export function withCreated(tree: CategoryNode[], created: Category): CategoryNode[] {
  if (findInTree(tree, created.id) !== null) {
    return tree;
  }
  const parent =
    created.parent_id === null ? undefined : findInTree(tree, created.parent_id)?.category;
  const node: CategoryNode = {
    ...created,
    display_color: created.color ?? parent?.display_color ?? created.display_color,
    display_icon: created.icon ?? parent?.display_icon ?? created.display_icon,
    subcategories: [],
  };
  const placedIn = (siblings: CategoryNode[], above: CategoryNode | undefined): CategoryNode[] =>
    above === parent
      ? [...siblings, node].sort(bySiblingOrder)
      : siblings.map((each) => ({ ...each, subcategories: placedIn(each.subcategories, each) }));
  return placedIn(tree, undefined);
}

/** The types with one the server has just created, by name; the same list once the copy holds it. */
export function withCreatedType(types: ContentType[], created: ContentType): ContentType[] {
  return types.some(({ key }) => key === created.key) ? types : [...types, created].sort(byName);
}

/**
 * The categories created here that the copy has not held yet, the only ones to keep showing: one it
 * held, then lost, was deleted elsewhere, and must not come back.
 */
export function stillAwaited(
  created: readonly Category[],
  tree: readonly CategoryNode[],
): Category[] {
  const held = new Set(flattenTree(tree).map(({ category }) => category.id));
  return created.filter(({ id }) => !held.has(id));
}

/** The types created here that the copy has not held yet, as `stillAwaited`. */
export function stillAwaitedTypes(
  created: readonly ContentType[],
  types: readonly ContentType[],
): ContentType[] {
  const held = new Set(types.map(({ key }) => key));
  return created.filter(({ key }) => !held.has(key));
}

/**
 * Whether one of these siblings, or of the types, has the name already (RG-54), proposals included:
 * the server would refuse it there.
 */
export function isNameTaken(name: string, siblings: readonly { name: string }[]): boolean {
  const key = categoryNameKey(name);
  return siblings.some((sibling) => categoryNameKey(sibling.name) === key);
}

/** Where a new category goes first (RG-51): the top of the branch of `main`, null for the first level. */
export function placeOffered(tree: CategoryNode[], main: number | null): number | null {
  const filed = main === null ? null : findInTree(tree, main);
  return (filed?.parents[0] ?? filed?.category)?.id ?? null;
}

/**
 * The names of what was created and that the item is not given: they exist, without any item. A category
 * that holds one of the item is not empty (RG-51); what left the library since is not there.
 */
export function leftEmpty(
  created: Created,
  given: { filing: Filing; contentType: string | null },
  { tree, types }: Library,
): string[] {
  const used = new Set([...categoriesOf(given.filing), ...aboveChecked(tree, given.filing)]);
  const categories = created.categories.filter(
    ({ id }) => !used.has(id) && findInTree(tree, id) !== null,
  );
  const contentTypes = created.types.filter(
    ({ key }) => key !== given.contentType && types.some((type) => type.key === key),
  );
  return [...categories, ...contentTypes].map(({ name }) => oneLine(name));
}

/**
 * The colour a category of the first level is created with (RG-59): the one of the palette that the
 * fewest roots show, the first of these. Without one, the server gives its default, « Bleu », to
 * each.
 */
export function rootColour(tree: readonly CategoryNode[]): string {
  const uses = (stored: string) =>
    tree.filter((root) => root.display_color.toUpperCase() === stored).length;
  return CATEGORY_PALETTE.map(({ stored }) => stored).reduce((least, each) =>
    uses(each) < uses(least) ? each : least,
  );
}
