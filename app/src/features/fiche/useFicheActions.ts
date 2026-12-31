import {
  useMutation,
  useMutationState,
  useQueryClient,
  type Mutation,
} from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { confirm, tell } from '@/features/classification/dialogs';
import {
  CLASSIFICATION_MUTATION_KEY,
  sendBounded,
  type Send,
} from '@/features/classification/useClassificationWrites';
import { useCloseSheet } from '@/features/classification/useCloseSheet';
import type { ItemWrites } from '@/features/offline/itemWrites';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { useRequestSync } from '@/features/offline/useSyncState';

import { actionAlertOf, itemGone, type ActionOutcome, type NetworkAction } from './actionOutcomes';
import { askNewAnalysis } from './askNewAnalysis';
import { announceItem } from './itemEvents';
import {
  actionTexts,
  analyzeConfirmation,
  deleteConfirmation,
  firstAnalysisConfirmation,
  goingDownText,
} from './texts';

/** Every network action of the fiche runs under this key: one at a time, with the management writes. */
export const FICHE_MUTATION_KEY = ['fiche'] as const;

/** Those of one item, whichever screen asked. */
const keyOf = (itemId: string) => [...FICHE_MUTATION_KEY, 'action', itemId];

/**
 * The server gives an immediate analysis 6 min 15 s, the step of a reel (its voice and its screen)
 * then its call, and the server waits 7 min (spec-v1, « Analyse immédiate »): plus a margin
 * (reel-images D8, D13).
 */
export const ANALYZE_TIMEOUT_MS = 450_000;

/** Deletes an item of the server: also what « Annuler » of a kept news item sends (RG-125). */
export const deleteItem: Send<string, unknown> = (client, itemId, signal) =>
  client.DELETE('/api/items/{item_id}', { params: { path: { item_id: itemId } }, signal });

/**
 * What follows a deletion the server has answered, before the sync: the screens under are told, then the
 * item leaves the copy with its pending writes. Never rejects: the sync brings its tombstone anyway.
 */
export async function leaveCopy(
  writes: Pick<ItemWrites, 'forgetItem'>,
  itemId: string,
): Promise<void> {
  announceItem({ itemId, kind: 'deleted' });
  await writes.forgetItem(itemId).catch(() => undefined);
}

const senders: Record<NetworkAction, Send<string, unknown>> = {
  retry: (client, itemId, signal) =>
    client.POST('/api/items/{item_id}/retry', { params: { path: { item_id: itemId } }, signal }),
  analyze: (client, itemId, signal) =>
    client.POST('/api/items/{item_id}/analyze', { params: { path: { item_id: itemId } }, signal }),
  delete: deleteItem,
};

export type FicheActions = {
  /** The network action of the item waiting for its answer, asked here or from its sheet. */
  pending: NetworkAction | null;
  retry: () => void;
  /** `mine`: how many passages of the user leave the fiche with it, which its question says (RG-165). */
  analyze: (mine: number) => void;
  /** The same for an item without a fiche to replace. */
  analyzeFirst: () => void;
  /**
   * To call before a changed note is written; what it answers offers a new analysis, once the
   * note is kept. Nothing leaves unless he chooses to (RG-63).
   */
  offerAnalysis: (mine: number) => () => void;
  delete: () => void;
};

/**
 * An action as it was asked: how many changes of the item had been refused at the gesture, before
 * its confirmation, where one more stops an analysis.
 */
type Asked = { action: NetworkAction; refusedBefore: number };

/** Whether a network action of an item, or a management write, waits: read when it is called. */
export function useNetworkBusy(): () => boolean {
  const queryClient = useQueryClient();
  return useCallback(
    () =>
      queryClient.isMutating({ mutationKey: FICHE_MUTATION_KEY }) > 0 ||
      queryClient.isMutating({ mutationKey: CLASSIFICATION_MUTATION_KEY }) > 0,
    [queryClient],
  );
}

/**
 * The actions of the fiche that need the network (design D14): « Relancer » and « Réanalyser
 * cette nuit » (retry) at once, « Réanalyser maintenant » (analyze, bounded to 330 s) and
 * « Supprimer » after their confirmation, either analysis after a changed note, whose question says
 * what the confirmation would. An analysis leaves once the changes of its item have reached the
 * server; after 10 seconds without, or when one is refused since the gesture, it is not sent and it
 * is said (capture-note design D21). Never queued nor sent again (RG-33, RG-102); one at a time with
 * the management writes; a sync requested after each attempt. `onDeleted` is called before a deleted
 * item leaves the copy: the reading stops recording. A deletion and an analysis accepted for tonight are
 * told to the screens under the fiche (`itemEvents`). The same object until `pending` changes: the
 * fiche is not drawn again for it.
 */
export function useFicheActions(itemId: string, onDeleted: () => void): FicheActions {
  const busy = useNetworkBusy();
  const requestSync = useRequestSync();
  const writes = useItemWrites();
  const close = useCloseSheet();
  const { mutateAsync } = useMutation({
    mutationKey: keyOf(itemId),
    mutationFn: async ({ action, refusedBefore }: Asked): Promise<ActionOutcome> => {
      if (action !== 'delete') {
        // A queue that cannot be read may hold one: nothing is paid on a doubt (RG-33).
        const changes = await writes
          .settleChanges(itemId, refusedBefore)
          .catch(() => 'waiting' as const);
        if (changes !== 'sent') {
          return { kind: changes === 'refused' ? 'changesRefused' : 'changesWaiting' };
        }
      }
      const outcome = await sendBounded(
        senders[action],
        itemId,
        action === 'analyze' ? ANALYZE_TIMEOUT_MS : undefined,
      );
      // Before the sync that follows: its replay must not send what the outcome made void.
      if (action === 'analyze' && outcome.kind === 'done') {
        // A position measured on the fiche replaced means nothing (RG-62).
        await writes.dropPositions(itemId).catch(() => undefined);
      } else if (itemGone(action, outcome)) {
        onDeleted();
        await leaveCopy(writes, itemId);
      }
      return outcome;
    },
    networkMode: 'always',
    retry: 0,
  });

  const send = useCallback(
    async ({ action, refusedBefore }: Asked) => {
      if (busy()) {
        return;
      }
      const outcome = await mutateAsync({ action, refusedBefore });
      // Shows the server's state after a success, a refusal or a lost answer. Not awaited.
      void requestSync();
      if (itemGone(action, outcome)) {
        close();
        return;
      }
      if (action === 'retry' && outcome.kind === 'done') {
        announceItem({ itemId, kind: 'analysisAsked' });
      }
      const text = actionAlertOf(action, outcome);
      if (text !== null) {
        tell(text);
      }
    },
    [busy, itemId, mutateAsync, requestSync, close],
  );

  const [pending = null] = useMutationState({
    filters: { mutationKey: keyOf(itemId), status: 'pending' },
    select: ({ state }: Mutation<ActionOutcome, Error, Asked>) => state.variables?.action ?? null,
  });
  return useMemo(() => {
    const asked = (action: NetworkAction): Asked => ({
      action,
      refusedBefore: writes.refusedChanges(itemId),
    });
    const confirmed = async (
      action: NetworkAction,
      confirmation: Parameters<typeof confirm>[0],
    ) => {
      const gesture = asked(action);
      if (!busy() && (await confirm(confirmation))) {
        await send(gesture);
      }
    };
    return {
      pending,
      retry: () => void send(asked('retry')),
      analyze: (mine) =>
        void confirmed('analyze', {
          ...analyzeConfirmation,
          message: analyzeConfirmation.message + goingDownText(mine),
        }),
      analyzeFirst: () => void confirmed('analyze', firstAnalysisConfirmation),
      offerAnalysis: (mine) => {
        const refusedBefore = writes.refusedChanges(itemId);
        const offer = async () => {
          const action = await askNewAnalysis(mine);
          if (action === null) {
            return;
          }
          if (busy()) {
            // The question is gone: his choice is not dropped in silence.
            tell({ title: actionTexts.analysisBusy });
            return;
          }
          await send({ action, refusedBefore });
        };
        return () => void offer();
      },
      delete: () => void confirmed('delete', deleteConfirmation),
    };
  }, [pending, busy, send, writes, itemId]);
}
