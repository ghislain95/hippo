// The links of a fiche to the user's other fiches (RG-144, RG-145, related-items design D11): which
// ones it shows, and how many are folded. Pure.
import type { components } from '@/api/schema.gen';
import type { FicheEntry } from '@/features/offline/queries';
import { relatedOf } from '@/features/offline/relatedItems';

export type Link = {
  /** The other item. */
  id: string;
  /** Its title in the copy, always the current one. */
  title: string;
  relation: components['schemas']['ItemRelation'];
  /** What the newer fiche of the two brings, one sentence written by the AI. */
  adds: string;
};

/** Two linked items, in either order. */
export type LinkedPair = { itemId: string; otherId: string };

/** How many links a fiche shows before « Voir les N autres ». */
export const LINKS_SHOWN = 3;

/**
 * The links a fiche shows, in the order of the server: neither one to an item the copy does not
 * hold, nor one of the pairs `removed`, that the copy may still hold.
 */
export function linksOf(
  { item, relatedTitles }: Pick<FicheEntry, 'item' | 'relatedTitles'>,
  removed: readonly LinkedPair[],
): Link[] {
  const removedIds = new Set(
    removed.flatMap(({ itemId, otherId }) =>
      itemId === item.id ? [otherId] : otherId === item.id ? [itemId] : [],
    ),
  );
  return relatedOf(item).flatMap(({ item_id: id, relation, adds }) => {
    const title = relatedTitles[id];
    return title === undefined || removedIds.has(id) ? [] : [{ id, title, relation, adds }];
  });
}

/** The links drawn, and how many wait behind « Voir les N autres ». */
export function foldOf(links: Link[], unfolded: boolean): { shown: Link[]; others: number } {
  const shown = unfolded ? links : links.slice(0, LINKS_SHOWN);
  return { shown, others: links.length - shown.length };
}
