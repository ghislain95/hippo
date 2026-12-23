// The links of a fiche to the user's other fiches (RG-144, RG-145, related-items design D11): which
// ones it shows, how many are folded, and what the answer to a removal says. Pure.
import type { components } from '@/api/schema.gen';
import { alertOf, type AlertText, type WriteOutcome } from '@/features/classification/problems';
import type { FicheEntry } from '@/features/offline/queries';
import { relatedOf } from '@/features/offline/relatedItems';

import { relatedTexts } from './texts';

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

/** Whether the link is gone from the server after a removal: now, or already before. */
export function linkGone(outcome: WriteOutcome<unknown>): boolean {
  return outcome.kind === 'done' || outcome.kind === 'gone';
}

/** The alert that tells the outcome of a removal; null when nothing is said. */
export function removalAlertOf(outcome: WriteOutcome<unknown>): AlertText | null {
  if (linkGone(outcome)) {
    return null;
  }
  // Any other outcome is said as the management writes say it; the subject is not part of it.
  return outcome.kind === 'noAnswer'
    ? { title: relatedTexts.removeNoAnswer }
    : alertOf(outcome, 'category');
}
