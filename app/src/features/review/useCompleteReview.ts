import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import type { components } from '@/api/schema.gen';
import { askRetryCompletion, tell } from '@/features/classification/dialogs';
import {
  CLASSIFICATION_MUTATION_KEY,
  sendBounded,
  type Send,
} from '@/features/classification/useClassificationWrites';
import { useRequestSync } from '@/features/offline/useSyncState';

import { completionName, dropCompletionName } from './hundred/completionName';
import { hundredOf } from './hundred/hundredOf';
import { completionAlertOf } from './texts';

/** The completion of the review runs under this key, apart from the management writes. */
export const REVIEW_MUTATION_KEY = ['review'] as const;

type Completion = { reviewedUntil: string; name: string };

const sendCompletion: Send<Completion, components['schemas']['ReviewDone']> = (
  client,
  { reviewedUntil, name },
  signal,
) =>
  client.POST('/api/review/done', {
    params: { header: { 'Completion-Id': name } },
    body: { reviewed_until: reviewedUntil },
    signal,
  });

/**
 * « Terminer » (review design D11): sends the `reviewed_until` of the review shown, the very
 * string answered, never the phone's clock nor the copy (RG-71). Online only and never queued; a
 * completion without answer is offered again with the same body and the same name (an equal date
 * changes nothing, and a hundred answered then lost is answered again, RG-153); a sync after each
 * attempt. What the screen then does is its own: it closes, or shows the hundred first. The copy is
 * never written: the block goes with the sync that brings the new review date.
 */
export function useCompleteReview(): {
  pending: boolean;
  /**
   * The hundred the review completed was answered, null without any; null when it is not completed. Who
   * shows the hundred drops the name of the completion (`dropCompletionName`): until then it is answered
   * to the next one too.
   */
  complete: (reviewedUntil: string | null) => Promise<{ hundred: number | null } | null>;
} {
  const queryClient = useQueryClient();
  const requestSync = useRequestSync();
  const pending = useIsMutating({ mutationKey: REVIEW_MUTATION_KEY }) > 0;
  const { mutateAsync } = useMutation({
    mutationKey: REVIEW_MUTATION_KEY,
    mutationFn: (completion: Completion) => sendBounded(sendCompletion, completion),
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
        return null;
      }
      if (reviewedUntil === null) {
        // Nothing was analysed and no review was ever done: no date to record.
        void requestSync();
        return { hundred: null };
      }
      const completion = { reviewedUntil, name: completionName() };
      let outcome = await mutateAsync(completion);
      void requestSync();
      while (outcome.kind === 'noAnswer' && (await askRetryCompletion())) {
        outcome = await mutateAsync(completion);
        void requestSync();
      }
      if (outcome.kind === 'done') {
        const hundred = hundredOf(outcome.data);
        if (hundred === null) {
          dropCompletionName();
        }
        return { hundred };
      }
      const text = completionAlertOf(outcome);
      if (text !== null) {
        tell(text);
      }
      return null;
    },
    [mutateAsync, queryClient, requestSync],
  );

  return { pending, complete };
}
