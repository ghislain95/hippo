// What « Ranger » needs to create a category or a type where it is wanted (filing-sheet design D5):
// the places offered, the colour of a root, and what was created, shown before the copy holds it.
// Pure.
import type { components } from '@/api/schema.gen';
import {
  byName,
  bySiblingOrder,
  flattenTree,
  type CategoryNode,
} from '@/features/offline/categoryTree';
import { CATEGORY_PALETTE } from '@/ui/categoryPalette';

import { categoryNameKey } from './arrange/categoryKey';
import { findInTree } from './categoryChanges';

type Category = components['schemas']['Category'];
type ContentType = components['schemas']['ContentType'];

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

/**
 * The places offered to a new category (RG-51), null for the first level, the one chosen first
 * coming first: the top of the branch of `main`, the main category of the item, then the first
 * level, `main` itself and the other roots. Those where the name is taken are left out, so the list may
 * be empty: its first place is then undefined, not null. Any other place is for « Ailleurs… ».
 */
export function placesOffered(
  name: string,
  tree: CategoryNode[],
  main: number | null,
): (CategoryNode | null)[] {
  const filed = main === null ? null : findInTree(tree, main);
  const topId = (filed?.parents[0] ?? filed?.category)?.id;
  const places = [
    ...tree.filter(({ id }) => id === topId),
    null,
    ...(filed === null ? [] : [filed.category]),
    ...tree,
  ];
  // A set keeps the first of each: an item in a root has it once.
  return [...new Set(places)].filter((place) => !isNameTaken(name, place?.subcategories ?? tree));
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
