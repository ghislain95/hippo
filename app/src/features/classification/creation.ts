// What « Ranger » needs to create a category or a type where it is wanted (filing-sheet design D5):
// the places offered, the colour of a root, and what was created, shown before the copy holds it.
// Pure.
import type { components } from '@/api/schema.gen';
import {
  byName,
  bySiblingOrder,
  flattenTree,
  type CategoryNode,
  type CategoryRowOfTree,
} from '@/features/offline/categoryTree';
import type { Filing } from '@/features/offline/itemCategories';
import { CATEGORY_PALETTE } from '@/ui/categoryPalette';

import { categoryNameKey } from './arrange/categoryKey';
import { findInTree, placeChoices } from './categoryChanges';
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

/** Every place at any level where a new category can take this name; `root` is the first level. */
export function freePlaces(
  name: string,
  tree: CategoryNode[],
): { root: boolean; rows: CategoryRowOfTree[] } {
  return {
    root: !isNameTaken(name, tree),
    rows: placeChoices(null, tree).filter(
      ({ category }) => !isNameTaken(name, category.subcategories),
    ),
  };
}

/** What the user did about the place of a new category; null is the first level, undefined not yet. */
export type PlacesTouched = {
  /** The last one chosen. */
  picked?: number | null;
  /** The last one brought from « Ailleurs… ». */
  brought?: number | null;
  /** The last creation sent: its answer may have been lost. */
  tried?: { name: string; place: number | null } | null;
};

export type PlacesShown = {
  /** One line of them, null being the first level. */
  places: (CategoryRowOfTree | null)[];
  /** The one the category goes to; undefined when one has to be touched first. */
  chosen: number | null | undefined;
  /** For « Ailleurs… ». */
  free: ReturnType<typeof freePlaces>;
  /** « Ailleurs… » has one that the line has not. */
  hasMore: boolean;
  /** What was tried is there: the very name, in the very place. */
  arrived: boolean;
};

/**
 * The places shown to a new category: those offered (`placesOffered`), after the one brought from
 * « Ailleurs… », which stays first whatever is touched next. The first of them is chosen until one is
 * touched. Once this name was tried, none is chosen for the user any more: the category may be where it
 * was tried, and a second « Créer » would make another one elsewhere.
 */
export function placesShown(
  name: string,
  tree: CategoryNode[],
  main: number | null,
  { picked, brought, tried = null }: PlacesTouched = {},
): PlacesShown {
  const free = freePlaces(name, tree);
  const rowOf = new Map(free.rows.map((row) => [row.category.id, row]));
  const ifFree = (place: number | null | undefined): (number | null)[] =>
    place !== undefined && (place === null ? free.root : rowOf.has(place)) ? [place] : [];
  const again = tried !== null && categoryNameKey(tried.name) === categoryNameKey(name);
  const [kept] = ifFree(picked === undefined && again ? tried.place : picked);

  const line = new Set([
    ...ifFree(brought),
    ...placesOffered(name, tree, main).map((place) => place?.id ?? null),
  ]);
  const ids = kept === undefined || line.has(kept) ? [...line] : [kept, ...line];
  return {
    places: ids.flatMap((id) => (id === null ? [null] : (rowOf.get(id) ?? []))),
    chosen: kept === undefined && !again ? ids[0] : kept,
    free,
    hasMore: free.rows.some(({ category }) => !ids.includes(category.id)),
    arrived: again && isTakenIn(tried.place, name, tree),
  };
}

/** Whether a category of this name is in a place; not when the place itself is gone. */
function isTakenIn(place: number | null, name: string, tree: CategoryNode[]): boolean {
  const siblings = place === null ? tree : findInTree(tree, place)?.category.subcategories;
  return siblings !== undefined && isNameTaken(name, siblings);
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
