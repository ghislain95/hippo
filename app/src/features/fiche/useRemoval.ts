import { useIsMutating, useMutation, useMutationState, type Mutation } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { AccessibilityInfo } from 'react-native';

import type { Confirmation } from '@/features/classification/confirmations';
import { confirm, tell } from '@/features/classification/dialogs';
import type { WriteOutcome } from '@/features/classification/problems';
import {
  CLASSIFICATION_MUTATION_KEY,
  sendBounded,
  type Send,
} from '@/features/classification/useClassificationWrites';
import { useRequestSync } from '@/features/offline/useSyncState';

import { removalAlertOf, wasRemoved } from './removal';
import { FICHE_MUTATION_KEY, useNetworkBusy } from './useFicheActions';

/** What a fiche can lose below it, `Target` being what tells one from another. */
export type RemovalKind<Target> = {
  /** Its own in the mutation cache, under the key of the network actions of the fiche. */
  name: 'link' | 'web' | 'request';
  send: Send<Target, unknown>;
  confirmation: Confirmation;
};

const keyOf = (name: string) => [...FICHE_MUTATION_KEY, name];

/**
 * What was removed since the app started, from this fiche or another: a sync that has not come yet,
 * or fails, does not bring it back, and a removal is for good (RG-143, RG-144). An answer to the note
 * may come again (RG-158): its target tells one from the next.
 */
export function useRemoved<Target>({ name }: RemovalKind<Target>): Target[] {
  return useMutationState({
    filters: { mutationKey: keyOf(name), status: 'success' },
    select: ({ state }: Mutation<WriteOutcome<unknown>, Error, Target>) =>
      state.variables !== undefined && state.data !== undefined && wasRemoved(state.data)
        ? [state.variables]
        : [],
  }).flat() as Target[];
}

export type Removal<Target> = {
  /** What was asked from this fiche and waits for its answer. */
  pending: Target | null;
  /** A network action of an item or a management write waits: a removal would not be sent. */
  busy: boolean;
  /** Asks, then removes. `onLeaving` is called just before it leaves the fiche. */
  remove: (target: Target, onLeaving: () => void) => void;
};

/**
 * « Retirer » below a fiche (RG-143, RG-144, RG-158), with the network only: never queued nor sent again
 * (RG-102), one at a time with the other network actions, a sync requested after each attempt.
 */
export function useRemoval<Target>({
  name,
  send,
  confirmation,
}: RemovalKind<Target>): Removal<Target> {
  const isBusy = useNetworkBusy();
  const busy =
    useIsMutating({ mutationKey: FICHE_MUTATION_KEY }) +
      useIsMutating({ mutationKey: CLASSIFICATION_MUTATION_KEY }) >
    0;
  const requestSync = useRequestSync();
  const { mutateAsync, isPending, variables } = useMutation({
    mutationKey: keyOf(name),
    mutationFn: (target: Target) => sendBounded(send, target),
    networkMode: 'always',
    retry: 0,
    // Kept as long as the app: `useRemoved` reads it.
    gcTime: Infinity,
  });

  const remove = async (target: Target, onLeaving: () => void) => {
    // Again once answered: two presses in a row ask twice.
    if (isBusy() || !(await confirm(confirmation)) || isBusy()) {
      return;
    }
    const outcome = await mutateAsync(target);
    // TanStack draws the answer in a later task: it is still there.
    if (wasRemoved(outcome)) {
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
    pending: isPending ? variables : null,
    busy,
    remove: (target, onLeaving) => void remove(target, onLeaving),
  };
}

/**
 * Tells VoiceOver `words` once the last of what a block shows was removed here: the block is gone,
 * and nothing is left in it to give the focus to. To call when it is about to leave; what a sync
 * takes away is not said.
 */
export function useRemovalSaid(left: number, words: string): () => void {
  const removedHere = useRef(false);
  useEffect(() => {
    if (left === 0 && removedHere.current) {
      AccessibilityInfo.announceForAccessibility(words);
    }
    removedHere.current = false;
  }, [left, words]);
  return useCallback(() => {
    removedHere.current = true;
  }, []);
}
