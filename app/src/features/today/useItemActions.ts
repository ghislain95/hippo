import { useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';

import { filingHref } from '@/features/classification';
import { tell } from '@/features/classification/dialogs';
import { annotationsHref } from '@/features/fiche/AnnotationsSheet';
import { followTexts } from '@/features/follow/texts';
import type { LibraryEntry } from '@/features/offline/queries';
import type { KeptPlace } from '@/features/offline/reading';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { useToast } from '@/ui/Toast';

import { itemActions, itemDoneTexts, type ItemAction } from './itemActions';

export type ItemActions = {
  actions: ItemAction[];
  /**
   * Does an action and, for all but those that open a sheet, says it with « Annuler »
   * (reading-gestures design D7, D10), which answers after `undoAfter` when that is given. Resolves
   * whether it was done; false only when the queue could not be written.
   */
  run: (action: ItemAction, undoAfter?: number) => Promise<boolean>;
  /**
   * Grows each time « Annuler » brings back an action that took the card out: the card's swipe is
   * drawn again at rest, even when Aujourd'hui was not read again meanwhile (design D8).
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
 * The actions of an item of « À lire » or of « Reprendre la lecture », bound (design D7): read, unread,
 * stop resuming, pin and unpin through the queue of the item writes (`useItemWrites`, RG-102), with or
 * without network; annotate and correct open their sheet, without a message. The swipes, the long-press
 * menu and VoiceOver all run these.
 */
export function useItemActions(entry: LibraryEntry): ItemActions {
  const writes = useItemWrites();
  const router = useRouter();
  const show = useToast();
  const [round, setRound] = useState(0);
  const { summary } = entry;
  const id = summary.id;
  const actions = useMemo(() => itemActions(summary), [summary]);

  /**
   * The place its last gesture took: a second one, on a card still drawn because Aujourd'hui was not read
   * again yet, finds none in the copy, and its message takes the place of the first.
   */
  const taken = useRef<KeptPlace | null>(null);

  const run = useCallback(
    async (action: ItemAction, undoAfter?: number): Promise<boolean> => {
      /** « Annuler » of an action: what it took out is drawn at rest before it is back. */
      const undoing = (undo: () => Promise<void>) => () => {
        if (action.leaves) {
          setRound((was) => was + 1);
        }
        told(undo());
      };
      switch (action.key) {
        case 'read': {
          if (!(await kept(writes.forceReadStatus(id, 'read')))) {
            return false;
          }
          show({
            text: itemDoneTexts.read,
            undoAfter,
            // Only an item to read is made read: it had nothing of a reading (design D10).
            undo: undoing(() => writes.forceReadStatus(id, 'to_read')),
          });
          return true;
        }
        case 'unread':
        case 'stopResuming': {
          const stops = action.key === 'stopResuming';
          let place: KeptPlace | null;
          try {
            // Before the write, which takes it away: neither status alone would give it back.
            place = (await writes.placeOf(id)) ?? (action.leaves ? taken.current : null);
            taken.current = place;
            await writes.forceReadStatus(id, stops ? 'read' : 'to_read');
          } catch {
            notKept();
            return false;
          }
          const undo =
            place !== null
              ? undoing(() => writes.restorePlace(id, place))
              : action.leaves
                ? // A place measured on no analysis (RG-76): nothing would give it back.
                  undefined
                : undoing(() => writes.forceReadStatus(id, 'read'));
          show({ text: stops ? itemDoneTexts.stopped : itemDoneTexts.unread, undoAfter, undo });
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
            undo: undoing(() => writes.setPinned(id, !pinned)),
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
