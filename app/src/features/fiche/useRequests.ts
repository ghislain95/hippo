import type { FicheEntry } from '@/features/offline/queries';

import { requestsOf, type RemovedAnswer, type ShownRequests } from './requests';
import { removeAnswerConfirmation } from './texts';
import { useRemoval, useRemoved, type RemovalKind } from './useRemoval';

/**
 * With the date of the answer: a later one is shown, and the server keeps the one that came before
 * the copy had it (RG-158).
 */
const ANSWER: RemovalKind<RemovedAnswer> = {
  name: 'request',
  send: (client, { itemId, kind, answeredAt }, signal) =>
    client.DELETE('/api/items/{item_id}/requests/{kind}', {
      params: { path: { item_id: itemId, kind }, query: { answered_at: answeredAt } },
      signal,
    }),
  confirmation: removeAnswerConfirmation,
};

/** What the fiche of an entry shows of the requests of its note, the answers removed left out. */
export function useRequestsOf(entry: FicheEntry | null): ShownRequests {
  const removed = useRemoved(ANSWER);
  return entry === null ? { web: null, compare: null } : requestsOf(entry, removed);
}

/** « Retirer » of an answer (RG-158, capture-note design D22). */
export const useAnswerRemoval = () => useRemoval(ANSWER);
