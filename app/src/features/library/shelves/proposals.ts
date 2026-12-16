// What a row says of the proposals under it (library-shelves design D9). Pure.
import type { components } from '@/api/schema.gen';
import { flattenTree, type CategoryNode } from '@/features/offline/categoryTree';

/**
 * What the row of a category says: « Proposée » when it is one; folded, « 2 proposées » for those
 * it hides; nothing otherwise.
 */
export function categoryProposal(category: CategoryNode, unfolded: boolean): string | undefined {
  if (category.status === 'proposed') {
    return 'Proposée';
  }
  const hidden = unfolded
    ? 0
    : flattenTree(category.subcategories).filter((row) => row.category.status === 'proposed')
        .length;
  return hidden === 0 ? undefined : `${hidden} ${hidden === 1 ? 'proposée' : 'proposées'}`;
}

/** What « Types » says while folded: « 1 proposé ». */
export function typesProposal(
  types: readonly components['schemas']['ContentType'][],
  unfolded: boolean,
): string | undefined {
  const hidden = unfolded ? 0 : types.filter((type) => type.status === 'proposed').length;
  return hidden === 0 ? undefined : `${hidden} ${hidden === 1 ? 'proposé' : 'proposés'}`;
}
