import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';

import { filingHref } from '@/features/classification';
import { tell } from '@/features/classification/dialogs';
import { annotationsHref } from '@/features/fiche/AnnotationsSheet';
import { followTexts } from '@/features/follow/texts';
import type { LibraryEntry } from '@/features/offline/queries';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { useToast } from '@/ui/Toast';

import { itemActions, itemDoneTexts, type ItemAction } from './itemActions';

export type ItemActions = {
  actions: ItemAction[];
  /**
   * Does an action and, for read and pin, says it with « Annuler » (reading-gestures design D7,
   * D10), which answers after `undoAfter` when that is given. Resolves whether it was done; false
   * only when the queue could not be written.
   */
  run: (action: ItemAction, undoAfter?: number) => Promise<boolean>;
  /**
   * Grows each time « Annuler » brings back an action that took the card out: the card's swipe is
   * drawn again at rest, even when « À lire » was not read again meanwhile (design D8).
   */
  round: number;
};

/** The queue could not be written: nothing was done, and the gesture says so. */
const notKept = () => tell({ title: followTexts.notKept, message: followTexts.notKeptHint });

/**
 * Whether the write was kept by the queue; when it was not (the copy unavailable), says so. Only
 * the write is caught: what follows it is not a failure of the iPhone.
 */
async function kept(write: Promise<void>): Promise<boolean> {
  try {
    await write;
    return true;
  } catch {
    notKept();
    return false;
  }
}

/** An « Annuler » that the iPhone could not keep says so, as the gesture itself does. */
function told(undone: Promise<unknown>): void {
  undone.catch(notKept);
}

/**
 * The actions of an item of « À lire », bound (design D7): read, unread, pin and unpin through the
 * queue of the item writes (`useItemWrites`, RG-102), with or without network; annotate and correct
 * open their sheet, without a message. The swipes, the long-press menu and VoiceOver all run these.
 */
export function useItemActions(entry: LibraryEntry): ItemActions {
  const writes = useItemWrites();
  const router = useRouter();
  const show = useToast();
  const [round, setRound] = useState(0);
  const { summary } = entry;
  const id = summary.id;
  const actions = useMemo(() => itemActions(summary), [summary]);

  const run = useCallback(
    async (action: ItemAction, undoAfter?: number): Promise<boolean> => {
      switch (action.key) {
        case 'read':
        case 'unread': {
          const read = action.key === 'read';
          if (!(await kept(writes.forceReadStatus(id, read ? 'read' : 'to_read')))) {
            return false;
          }
          show({
            text: read ? itemDoneTexts.read : itemDoneTexts.unread,
            undoAfter,
            undo: () => {
              if (action.leaves) {
                setRound((was) => was + 1);
              }
              // Every item of « À lire » is to read with nothing of its reading (design D10).
              told(writes.forceReadStatus(id, read ? 'to_read' : 'read'));
            },
          });
          return true;
        }
        case 'pin':
        case 'unpin': {
          const pinned = action.key === 'pin';
          if (!(await kept(writes.setPinned(id, pinned)))) {
            return false;
          }
          show({
            text: pinned ? itemDoneTexts.pinned : itemDoneTexts.unpinned,
            undoAfter,
            undo: () => told(writes.setPinned(id, !pinned)),
          });
          return true;
        }
        case 'annotate':
          router.navigate(annotationsHref(id));
          return true;
        case 'correct':
          router.navigate(filingHref(id));
          return true;
      }
    },
    [id, router, show, writes],
  );

  return useMemo(() => ({ actions, run, round }), [actions, run, round]);
}
