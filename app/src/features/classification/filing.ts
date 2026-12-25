// The categories of an item as « Ranger » and « Corriger » change them (RG-50, secondary-categories
// design D8): which one is the main one, and in which order the others come. Pure.
import { flattenTree, type CategoryNode } from '@/features/offline/categoryTree';
import type { Filing } from '@/features/offline/itemCategories';
import type { FicheEntry } from '@/features/offline/queries';

/** The most categories the server takes besides the main one (contract, `ItemPatch`). */
const MAX_OTHERS = 50;

type Named = Pick<FicheEntry, 'category' | 'otherCategories'>;

/** Every category of the item, the main one first. */
export function categoriesOf({ main, others }: Filing): number[] {
  return main === null ? [] : [main, ...others];
}

/** The filing of a list of categories, the first one being the main one: none is À trier. */
function filingOf([main, ...others]: readonly number[]): Filing {
  return main === undefined ? { main: null, others: [] } : { main, others };
}

/**
 * The filing of an item when its sheet opens: its others in the order of the tree, the only one
 * known. A category the copy no longer holds is left out, the main one giving its place to the
 * first of the others.
 */
export function openFiling({ category, otherCategories }: Named): Filing {
  return filingOf([
    ...(category === null ? [] : [category.id]),
    ...otherCategories.map(({ id }) => id),
  ]);
}

/**
 * Checks a category, last of the others, the main one without any; or unchecks it, the main one
 * giving its place to the first of the others.
 */
export function toggle(filing: Filing, id: number): Filing {
  const now = categoriesOf(filing);
  return filingOf(now.includes(id) ? now.filter((each) => each !== id) : [...now, id]);
}

/** Exchanges the main category with another one of the item: the former comes first of the others. */
export function makeMain(filing: Filing, id: number): Filing {
  return filing.others.includes(id)
    ? filingOf([id, ...categoriesOf(filing).filter((each) => each !== id)])
    : filing;
}

/** The item goes there: in place of the main one, or exchanged with it when it was already in. */
export function moveTo(filing: Filing, id: number): Filing {
  return categoriesOf(filing).includes(id)
    ? makeMain(filing, id)
    : filingOf([id, ...filing.others]);
}

/** Whether the server would refuse one more category. */
export function isFull({ others }: Filing): boolean {
  return others.length >= MAX_OTHERS;
}

/** The categories above each one of a filing: what is unfolded when its sheet opens. */
export function aboveChecked(tree: readonly CategoryNode[], filing: Filing): number[] {
  const checked = new Set(categoriesOf(filing));
  return flattenTree(tree)
    .filter(({ category }) => checked.has(category.id))
    .flatMap(({ parents }) => parents.map(({ id }) => id));
}

/** Whether two filings are the same for the server, which keeps no order of the others. */
export function sameFiling(a: Filing, b: Filing): boolean {
  return (
    a.main === b.main &&
    a.others.length === b.others.length &&
    a.others.every((id) => b.others.includes(id))
  );
}

/** Whether the copy holds every category of a filing: the server refuses one that it lacks. */
export function isHeld(filing: Filing, tree: readonly CategoryNode[]): boolean {
  const held = heldIds(tree);
  return categoriesOf(filing).every((id) => held.has(id));
}

/**
 * `filing` without the categories that left the copy, deleted or merged elsewhere: the rest stays,
 * the main one giving its place to the first of the others (RG-50). The copy does not say into which
 * one a category was merged, but the item does when it was in it: `before` is what it was in when
 * `filing` started from it, `now` what it is in. Left without any, it is `now` again: only the user
 * puts an item in À trier.
 */
export function carriedOver(
  filing: Filing,
  { before, now, tree }: { before: Filing; now: Filing; tree: readonly CategoryNode[] },
): Filing {
  const held = heldIds(tree);
  // The main one of an item only leaves it by a merge: that of the item now took its place.
  const mergedMain = before.main !== null && !held.has(before.main) ? now.main : null;
  const known = new Set([...categoriesOf(before), ...categoriesOf(filing), mergedMain]);
  const come = categoriesOf(now).filter((id) => !known.has(id));
  const gone = before.others.filter((id) => !held.has(id));
  const replacementOf = (id: number) => {
    if (id === before.main) {
      return mergedMain;
    }
    // Several at once cannot be told apart.
    return gone.length === 1 && gone[0] === id && come.length === 1 ? come[0] : null;
  };
  const left = categoriesOf(filing)
    .map((id) => (held.has(id) ? id : replacementOf(id)))
    .filter((id) => typeof id === 'number');
  return left.length === 0 && filing.main !== null ? now : filingOf([...new Set(left)]);
}

function heldIds(tree: readonly CategoryNode[]): ReadonlySet<number> {
  return new Set(flattenTree(tree).map(({ category }) => category.id));
}
