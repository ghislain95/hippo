import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { sendBounded, type Send } from '@/features/classification/useClassificationWrites';
import { useKeepGestures, type GestureKind, type Gestures } from '@/features/offline/useGestures';

/**
 * A change of a swipe setting runs under this key, one at a time whatever the setting
 * (reading-gestures design D5): both sheets grey together, and they never show together.
 */
export const GESTURES_MUTATION_KEY = ['gestures'] as const;

/** `done`: the server and the copy hold it; `unsaved`: nothing changed; `busy`: nothing was sent. */
export type GestureWriteOutcome = 'done' | 'unsaved' | 'busy';

/** The request of each setting; each path is a literal, so the client keeps its types. */
const SENDS: { readonly [K in GestureKind]: Send<Gestures<K>, Gestures<K>> } = {
  edition: (client, body, signal) => client.PUT('/api/news/gestures', { body, signal }),
  item: (client, body, signal) => client.PUT('/api/item-gestures', { body, signal }),
};

/**
 * Changes a swipe setting (RG-134, RG-137; edition-redesign design D13, reading-gestures design
 * D5), as the management writes: online only, never queued nor retried, one at a time, bounded to
 * 15 seconds. Both sides of that setting are sent, nothing of the other; once the server answers,
 * the copy keeps its answer and the screens follow (no sync needed). Never throws. No log.
 */
export function useGestureWrite<K extends GestureKind>(
  kind: K,
): (gestures: Gestures<K>) => Promise<GestureWriteOutcome> {
  const queryClient = useQueryClient();
  const keepGestures = useKeepGestures();
  const { mutateAsync } = useMutation({
    mutationKey: GESTURES_MUTATION_KEY,
    mutationFn: async (gestures: Gestures<K>): Promise<GestureWriteOutcome> => {
      const outcome = await sendBounded(SENDS[kind], gestures);
      if (outcome.kind !== 'done') {
        return 'unsaved';
      }
      // A copy that cannot be written gets the setting from the next sync (`refreshGestures`).
      await keepGestures(kind, outcome.data).catch(() => undefined);
      return 'done';
    },
    networkMode: 'always',
    retry: 0,
  });

  return useCallback(
    async (gestures: Gestures<K>) => {
      // Read now, not at the last render: two touches in a row see the first one waiting.
      if (queryClient.isMutating({ mutationKey: GESTURES_MUTATION_KEY }) > 0) {
        return 'busy';
      }
      return mutateAsync(gestures);
    },
    [mutateAsync, queryClient],
  );
}

/** Whether a change of a swipe setting, whichever, waits for its answer. */
export const useGestureSending = (): boolean =>
  useIsMutating({ mutationKey: GESTURES_MUTATION_KEY }) > 0;
