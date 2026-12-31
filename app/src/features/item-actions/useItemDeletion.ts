import { useMutation } from '@tanstack/react-query';
import { useCallback } from 'react';

import { confirm, tell } from '@/features/classification/dialogs';
import { sendBounded } from '@/features/classification/useClassificationWrites';
import { actionAlertOf, itemGone } from '@/features/fiche/actionOutcomes';
import { actionTexts, deleteConfirmation, itemDoneTexts } from '@/features/fiche/texts';
import {
  deleteItem,
  FICHE_MUTATION_KEY,
  leaveCopy,
  useNetworkBusy,
} from '@/features/fiche/useFicheActions';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { useRequestSync } from '@/features/offline/useSyncState';
import { useToast } from '@/ui/Toast';

/**
 * « Supprimer » of an item from its row (delete-from-list design D2): asks, then deletes for good, and
 * says it, or why not. `onLeaving` is called just before the item leaves the copy. With the network only:
 * never queued nor sent again (RG-79, RG-102), alone among the network writes, a sync requested after
 * each attempt.
 */
export function useItemDeletion(): (itemId: string, onLeaving: () => void) => Promise<void> {
  const busy = useNetworkBusy();
  const requestSync = useRequestSync();
  const writes = useItemWrites();
  const show = useToast();
  const { mutateAsync } = useMutation({
    mutationKey: FICHE_MUTATION_KEY,
    mutationFn: async ({ itemId, onLeaving }: { itemId: string; onLeaving: () => void }) => {
      const outcome = await sendBounded(deleteItem, itemId);
      if (itemGone('delete', outcome)) {
        onLeaving();
        // Before the sync that follows, as from the fiche.
        await leaveCopy(writes, itemId);
      }
      return outcome;
    },
    networkMode: 'always',
    retry: 0,
  });

  return useCallback(
    async (itemId, onLeaving) => {
      // No row shows what waits, unlike the fiche: said, or the gesture would seem lost.
      const waits = () => {
        const isBusy = busy();
        if (isBusy) {
          tell({ title: actionTexts.busy });
        }
        return isBusy;
      };
      if (waits() || !(await confirm(deleteConfirmation)) || waits()) {
        return;
      }
      const outcome = await mutateAsync({ itemId, onLeaving });
      void requestSync();
      if (itemGone('delete', outcome)) {
        // Takes the place of the message of an earlier action, whose « Annuler » has no item any more.
        show({ text: itemDoneTexts.deleted });
        return;
      }
      const text = actionAlertOf('delete', outcome);
      if (text !== null) {
        tell(text);
      }
    },
    [busy, mutateAsync, requestSync, show],
  );
}
