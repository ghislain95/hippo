import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { sendBounded, type Send } from '@/features/classification/useClassificationWrites';
import { useKeepGestures, type EditionGestures } from '@/features/offline/useGestures';

/** The change of the swipe setting runs under this key, one at a time. */
export const GESTURES_MUTATION_KEY = ['gestures'] as const;

/** `done`: the server and the copy hold it; `unsaved`: nothing changed; `busy`: nothing was sent. */
export type GestureWriteOutcome = 'done' | 'unsaved' | 'busy';

const sendGestures: Send<EditionGestures, EditionGestures> = (client, body, signal) =>
  client.PUT('/api/news/gestures', { body, signal });

/**
 * Changes the swipe setting (RG-134, edition-redesign design D13), as the management writes:
 * online only, never queued nor retried, one at a time, bounded to 15 seconds. Both sides are sent;
 * once the server answers, the copy keeps its answer and the screens follow (no sync needed). Never
 * throws. No log.
 */
export function useGestureWrite(): (gestures: EditionGestures) => Promise<GestureWriteOutcome> {
  const queryClient = useQueryClient();
  const keepGestures = useKeepGestures();
  const { mutateAsync } = useMutation({
    mutationKey: GESTURES_MUTATION_KEY,
    mutationFn: async (gestures: EditionGestures): Promise<GestureWriteOutcome> => {
      const outcome = await sendBounded(sendGestures, gestures);
      if (outcome.kind !== 'done') {
        return 'unsaved';
      }
      // A copy that cannot be written gets the setting from the next sync (`refreshGestures`).
      await keepGestures(outcome.data).catch(() => undefined);
      return 'done';
    },
    networkMode: 'always',
    retry: 0,
  });

  return useCallback(
    async (gestures: EditionGestures) => {
      // Read now, not at the last render: two touches in a row see the first one waiting.
      if (queryClient.isMutating({ mutationKey: GESTURES_MUTATION_KEY }) > 0) {
        return 'busy';
      }
      return mutateAsync(gestures);
    },
    [mutateAsync, queryClient],
  );
}

/** Whether a change of the setting waits for its answer. */
export const useGestureSending = (): boolean =>
  useIsMutating({ mutationKey: GESTURES_MUTATION_KEY }) > 0;
