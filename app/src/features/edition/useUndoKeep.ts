import { useMutation } from '@tanstack/react-query';
import { useCallback } from 'react';

import type { components } from '@/api/schema.gen';
import { tell } from '@/features/classification/dialogs';
import type { WriteOutcome } from '@/features/classification/problems';
import { sendBounded, type Send } from '@/features/classification/useClassificationWrites';
import { actionAlertOf, itemGone } from '@/features/fiche/actionOutcomes';
import { deleteItem, FICHE_MUTATION_KEY, useNetworkBusy } from '@/features/fiche/useFicheActions';
import { isAnalysed } from '@/features/offline/kept';
import { useCaptureActions } from '@/features/offline/useCaptures';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { useKeeping } from '@/features/offline/useKept';
import { useIsOffline, useRequestSync } from '@/features/offline/useSyncState';
import { useToast } from '@/ui/Toast';

import { undoReason } from './storyActions';
import { keepTexts } from './texts';

type Item = components['schemas']['Item'];

const readItem: Send<string, Item> = (client, itemId, signal) =>
  client.GET('/api/items/{item_id}', { params: { path: { item_id: itemId } }, signal });

/** What became of « Annuler », or why it would lose something: nothing was then deleted. */
type Outcome = WriteOutcome<unknown> | { kind: 'worked' } | { kind: 'analysed' };

/**
 * « Annuler » of a keeping, « Ne plus garder » and « Annuler » beside « Gardée » (RG-125, news-keep
 * design D7), without confirmation. `undo` is given the address of the article and reads its page when
 * it is called, so that it does the same whatever is on the screen by then, and once the screen is left
 * (news-cards design D12). While the capture is on its way, it waits for its answer. The capture that
 * still waits is removed first, or its replay would make the item again (RG-08); then the item is
 * deleted as the fiche screen does, once the server has told that nothing would be lost. Where
 * something would be, it says why. `undoing` while the server is asked.
 */
export function useUndoKeep(): {
  /**
   * Resolves whether the news item is kept no more; never rejects. Asked again meanwhile, here or from
   * another screen, it is the same one.
   */
  undo: (url: string) => Promise<boolean>;
  undoing: boolean;
} {
  const { removeCapture } = useCaptureActions();
  const { isUndoable, pageOf, undoOnce } = useKeeping();
  const { forgetItem } = useItemWrites();
  const requestSync = useRequestSync();
  const busy = useNetworkBusy();
  const offline = useIsOffline();
  const show = useToast();
  const { mutateAsync, isPending } = useMutation({
    mutationKey: FICHE_MUTATION_KEY,
    mutationFn: async (itemId: string): Promise<Outcome> => {
      const found = await sendBounded(readItem, itemId);
      if (found.kind === 'done' && !(await isUndoable(found.data))) {
        return { kind: isAnalysed(found.data) ? 'analysed' : 'worked' };
      }
      const outcome = found.kind === 'done' ? await sendBounded(deleteItem, itemId) : found;
      if (itemGone('delete', outcome)) {
        // Before the sync that follows, as after a deletion of the fiche screen.
        await forgetItem(itemId).catch(() => undefined);
      }
      return outcome;
    },
    networkMode: 'always',
    retry: 0,
  });

  const removeItem = useCallback(
    async (itemId: string): Promise<boolean> => {
      const outcome = await mutateAsync(itemId);
      void requestSync();
      if (outcome.kind === 'worked' || outcome.kind === 'analysed') {
        tell({ title: keepTexts[outcome.kind] });
        return false;
      }
      const text =
        outcome.kind === 'noAnswer'
          ? { title: keepTexts.unreached }
          : actionAlertOf('delete', outcome);
      if (text !== null) {
        tell(text);
      }
      return itemGone('delete', outcome);
    },
    [mutateAsync, requestSync],
  );

  /** Whether the news item is kept no more. */
  const remove = useCallback(
    async (url: string): Promise<boolean> => {
      for (;;) {
        const page = await pageOf(url);
        if (page === null) {
          return true;
        }
        const { item, capture } = page;
        const reason = undoReason(page, offline());
        if (reason !== null) {
          show({ text: reason });
          return false;
        }
        if (item !== null && busy()) {
          tell({ title: keepTexts.busy });
          return false;
        }
        if (capture?.state === 'waiting' && !(await removeCapture(capture.clientId))) {
          // Its sending has started since it was read: read again, which waits for its answer.
          continue;
        }
        return item === null || removeItem(item.itemId);
      }
    },
    [busy, offline, pageOf, removeCapture, removeItem, show],
  );

  const undo = useCallback(
    (url: string): Promise<boolean> =>
      undoOnce(url, () =>
        remove(url).catch(() => {
          tell({ title: keepTexts.notUndone, message: keepTexts.notUndoneHint });
          return false;
        }),
      ),
    [remove, undoOnce],
  );

  return { undo, undoing: isPending };
}
