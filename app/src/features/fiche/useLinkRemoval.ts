import { useIsMutating, useMutation, useMutationState, type Mutation } from '@tanstack/react-query';

import { confirm, tell } from '@/features/classification/dialogs';
import type { WriteOutcome } from '@/features/classification/problems';
import {
  CLASSIFICATION_MUTATION_KEY,
  sendBounded,
  type Send,
} from '@/features/classification/useClassificationWrites';
import type { FicheEntry } from '@/features/offline/queries';
import { useRequestSync } from '@/features/offline/useSyncState';

import { linkGone, linksOf, removalAlertOf, type Link, type LinkedPair } from './related';
import { removeLinkConfirmation } from './texts';
import { FICHE_MUTATION_KEY, useNetworkBusy } from './useFicheActions';

/** Under the key of the network actions of the fiche: one at a time with them. */
const REMOVAL_KEY = [...FICHE_MUTATION_KEY, 'link'] as const;

const sendRemoval: Send<LinkedPair, unknown> = (client, { itemId, otherId }, signal) =>
  client.DELETE('/api/items/{item_id}/related/{other_id}', {
    params: { path: { item_id: itemId, other_id: otherId } },
    signal,
  });

type Removal = Mutation<WriteOutcome<unknown>, Error, LinkedPair>;

/**
 * The pairs removed since the app started, from this fiche or another: a sync that has not come yet,
 * or fails, does not bring their link back, and a removal is for good (RG-144).
 */
function useRemovedLinks(): LinkedPair[] {
  return useMutationState({
    filters: { mutationKey: REMOVAL_KEY, status: 'success' },
    select: ({ state }: Removal) =>
      state.variables !== undefined && state.data !== undefined && linkGone(state.data)
        ? [state.variables]
        : [],
  }).flat();
}

/** The links the fiche of an entry shows; none without an entry. */
export function useLinksOf(entry: FicheEntry | null): Link[] {
  const removed = useRemovedLinks();
  return entry === null ? [] : linksOf(entry, removed);
}

export type LinkRemoval = {
  /** The other item of the link whose removal, asked from this fiche, waits for its answer. */
  pending: string | null;
  /** A network action of an item or a management write waits: a removal would not be sent. */
  busy: boolean;
  /** Asks, then removes. `onLeaving` is called just before the link leaves the fiche. */
  remove: (otherId: string, onLeaving: () => void) => void;
};

/**
 * « Retirer » (RG-144, related-items design D11), with the network only: never queued nor sent again
 * (RG-102), one at a time with the other network actions, a sync requested after each attempt.
 */
export function useLinkRemoval(itemId: string): LinkRemoval {
  const isBusy = useNetworkBusy();
  const busy =
    useIsMutating({ mutationKey: FICHE_MUTATION_KEY }) +
      useIsMutating({ mutationKey: CLASSIFICATION_MUTATION_KEY }) >
    0;
  const requestSync = useRequestSync();
  const { mutateAsync, isPending, variables } = useMutation({
    mutationKey: REMOVAL_KEY,
    mutationFn: (pair: LinkedPair) => sendBounded(sendRemoval, pair),
    networkMode: 'always',
    retry: 0,
    // Kept as long as the app: `useRemovedLinks` reads it.
    gcTime: Infinity,
  });

  const remove = async (otherId: string, onLeaving: () => void) => {
    // Again once answered: two presses in a row ask twice.
    if (isBusy() || !(await confirm(removeLinkConfirmation)) || isBusy()) {
      return;
    }
    const outcome = await mutateAsync({ itemId, otherId });
    // TanStack draws the answer in a later task: the link is still there.
    if (linkGone(outcome)) {
      onLeaving();
    }
    // Shows the server's state after a success, a refusal or a lost answer. Not awaited.
    void requestSync();
    const text = removalAlertOf(outcome);
    if (text !== null) {
      tell(text);
    }
  };

  return {
    pending: isPending ? variables.otherId : null,
    busy,
    remove: (otherId, onLeaving) => void remove(otherId, onLeaving),
  };
}
