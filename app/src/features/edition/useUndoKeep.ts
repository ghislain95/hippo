import { useMutation } from '@tanstack/react-query';
import { useRef } from 'react';

import type { components } from '@/api/schema.gen';
import { tell } from '@/features/classification/dialogs';
import type { WriteOutcome } from '@/features/classification/problems';
import { sendBounded, type Send } from '@/features/classification/useClassificationWrites';
import { actionAlertOf, itemGone } from '@/features/fiche/actionOutcomes';
import { deleteItem, FICHE_MUTATION_KEY, useNetworkBusy } from '@/features/fiche/useFicheActions';
import { isAnalysed, type KeptPage } from '@/features/offline/kept';
import { useCaptureActions } from '@/features/offline/useCaptures';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { useKeeping } from '@/features/offline/useKept';
import { useRequestSync } from '@/features/offline/useSyncState';

import { keepTexts } from './texts';

type Item = components['schemas']['Item'];

const readItem: Send<string, Item> = (client, itemId, signal) =>
  client.GET('/api/items/{item_id}', { params: { path: { item_id: itemId } }, signal });

/** What became of « Annuler », or why it would lose something: nothing was then deleted. */
type Outcome = WriteOutcome<unknown> | { kind: 'worked' } | { kind: 'analysed' };

/**
 * « Annuler » beside « Gardée » (RG-125, news-keep design D7), without confirmation: the capture
 * that still waits is removed first, or its replay would make the item again (RG-08); then the item
 * is deleted as the fiche screen does, once the server has told that nothing would be lost.
 * `onUndo` tells when it starts, then when it has failed.
 */
export function useUndoKeep(
  { item, capture }: KeptPage,
  onUndo: (undoing: boolean) => void,
): {
  undo: () => void;
  /** The same, telling whether the news item is kept no more. */
  undone: () => Promise<boolean>;
  undoing: boolean;
} {
  const { removeCapture } = useCaptureActions();
  const { isUndoable } = useKeeping();
  const { forgetItem } = useItemWrites();
  const requestSync = useRequestSync();
  const busy = useNetworkBusy();
  // Not a state: a second press may come before the next drawing.
  const pressed = useRef(false);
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

  /** Whether the news item is kept no more. */
  const remove = async (): Promise<boolean> => {
    if (item !== null && busy()) {
      tell({ title: keepTexts.busy });
      return false;
    }
    // Its sending may have started meanwhile: the event then says so by itself.
    if (capture?.state === 'waiting' && !(await removeCapture(capture.clientId))) {
      return false;
    }
    if (item === null) {
      return true;
    }
    const outcome = await mutateAsync(item.itemId);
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
  };

  const undo = async (): Promise<boolean> => {
    if (pressed.current) {
      return false;
    }
    pressed.current = true;
    onUndo(true);
    try {
      const removed = await remove();
      if (!removed) {
        onUndo(false);
      }
      return removed;
    } catch {
      onUndo(false);
      tell({ title: keepTexts.notUndone, message: keepTexts.notUndoneHint });
      return false;
    } finally {
      pressed.current = false;
    }
  };

  return { undo: () => void undo(), undone: undo, undoing: isPending };
}
