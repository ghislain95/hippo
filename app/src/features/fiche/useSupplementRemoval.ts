import type { FicheEntry } from '@/features/offline/queries';

import { removeSupplementConfirmation } from './texts';
import { useRemoval, useRemoved, type RemovalKind } from './useRemoval';
import { supplementOf, type Supplement } from './supplement';

/** By the id of its item: a supplement goes whole, and never comes back (RG-143). */
const WEB_SUPPLEMENT: RemovalKind<string> = {
  name: 'web',
  send: (client, itemId, signal) =>
    client.DELETE('/api/items/{item_id}/web-supplement', {
      params: { path: { item_id: itemId } },
      signal,
    }),
  confirmation: removeSupplementConfirmation,
};

/** What the fiche of an entry shows of the web, nothing once removed; null without an entry. */
export function useSupplementOf(entry: Pick<FicheEntry, 'item'> | null): Supplement | null {
  const removed = useRemoved(WEB_SUPPLEMENT);
  return entry === null ? null : supplementOf(entry.item, removed);
}

/** « Retirer » of the supplement (RG-143, web-supplement design D13). */
export const useSupplementRemoval = () => useRemoval(WEB_SUPPLEMENT);
