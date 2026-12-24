import type { FicheEntry } from '@/features/offline/queries';

import { linksOf, type Link, type LinkedPair } from './related';
import { removeLinkConfirmation } from './texts';
import { useRemoval, useRemoved, type RemovalKind } from './useRemoval';

const LINK: RemovalKind<LinkedPair> = {
  name: 'link',
  send: (client, { itemId, otherId }, signal) =>
    client.DELETE('/api/items/{item_id}/related/{other_id}', {
      params: { path: { item_id: itemId, other_id: otherId } },
      signal,
    }),
  confirmation: removeLinkConfirmation,
};

/** The links the fiche of an entry shows, those removed left out; none without an entry. */
export function useLinksOf(entry: FicheEntry | null): Link[] {
  const removed = useRemoved(LINK);
  return entry === null ? [] : linksOf(entry, removed);
}

/** « Retirer » of a link (RG-144, related-items design D11). */
export const useLinkRemoval = () => useRemoval(LINK);
