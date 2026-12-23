import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import type { components } from '@/api/schema.gen';
import { askRetryCompletion, tell } from '@/features/classification/dialogs';
import {
  CLASSIFICATION_MUTATION_KEY,
  sendBounded,
  type Send,
} from '@/features/classification/useClassificationWrites';
import { useCloseSheet } from '@/features/classification/useCloseSheet';
import { useRequestSync } from '@/features/offline/useSyncState';

import { completionAlertOf } from './texts';

/** The completion of the review runs under this key, apart from the management writes. */
export const REVIEW_MUTATION_KEY = ['review'] as const;

const sendCompletion: Send<string, components['schemas']['ReviewDone']> = (
  client,
  reviewedUntil,
  signal,
) => client.POST('/api/review/done', { body: { reviewed_until: reviewedUntil }, signal });

/**
 * « Terminer » (review design D11): sends the `reviewed_until` of the review shown, the very
 * string answered, never the phone's clock nor the copy (RG-71). Online only and never queued; a
 * completion without answer is offered again with the same body (an equal date changes nothing);
 * a sync after each attempt; back to Aujourd'hui once done. The copy is never written: the block
 * goes with the sync that brings the new review date.
 */
export function useCompleteReview(): {
  pending: boolean;
  /** Whether the review is completed: its place is then forgotten (RG-148). */
  complete: (reviewedUntil: string | null) => Promise<boolean>;
} {
  const queryClient = useQueryClient();
  const requestSync = useRequestSync();
  const close = useCloseSheet();
  const pending = useIsMutating({ mutationKey: REVIEW_MUTATION_KEY }) > 0;
  const { mutateAsync } = useMutation({
    mutationKey: REVIEW_MUTATION_KEY,
    mutationFn: (reviewedUntil: string) => sendBounded(sendCompletion, reviewedUntil),
    networkMode: 'always',
    retry: 0,
  });

  const complete = useCallback(
    async (reviewedUntil: string | null) => {
      // One write at a time on the screen: read now, not at the last render.
      const waiting = [REVIEW_MUTATION_KEY, CLASSIFICATION_MUTATION_KEY].some(
        (mutationKey) => queryClient.isMutating({ mutationKey }) > 0,
      );
      if (waiting) {
        return false;
      }
      if (reviewedUntil === null) {
        // Nothing was analysed and no review was ever done: no date to record.
        void requestSync();
        close();
        return true;
      }
      let outcome = await mutateAsync(reviewedUntil);
      void requestSync();
      while (outcome.kind === 'noAnswer' && (await askRetryCompletion())) {
        outcome = await mutateAsync(reviewedUntil);
        void requestSync();
      }
      if (outcome.kind === 'done') {
        close();
        return true;
      }
      const text = completionAlertOf(outcome);
      if (text !== null) {
        tell(text);
      }
      return false;
    },
    [close, mutateAsync, queryClient, requestSync],
  );

  return { pending, complete };
}
