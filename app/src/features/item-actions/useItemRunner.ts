import { useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';

import { correctHref } from '@/features/classification';
import { annotationsHref } from '@/features/fiche/AnnotationsSheet';
import { notKept, saidWhenLost } from '@/features/fiche/notKept';
import { itemDoneTexts } from '@/features/fiche/texts';
import type { LibraryEntry } from '@/features/offline/queries';
import type { KeptPlace } from '@/features/offline/reading';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { useToast } from '@/ui/Toast';

import type { ItemAction } from './itemActions';

type Options = {
  /** How long before « Annuler » answers, when it is given. */
  undoAfter?: number;
  /** « Annuler » is pressed: what the action took out can be drawn again before it is back. */
  onUndo?: () => void;
};

/**
 * Does an action of an item and, for all but those that open a sheet, says it with « Annuler »
 * (reading-gestures design D7, D10). Resolves whether it was done; false only when the queue could not be
 * written.
 */
export type RunItemAction = (
  id: LibraryEntry['summary']['id'],
  action: ItemAction,
  options?: Options,
) => Promise<boolean>;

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

/**
 * What does the actions of the items of Aujourd'hui and of the library (today-pile design D3): read,
 * unread, stop resuming, pin and unpin through the queue of the item writes (`useItemWrites`, RG-102),
 * with or without network; annotate and correct open their sheet, without a message. The swipes, the
 * buttons, the long-press menu and VoiceOver all run these.
 */
export function useItemRunner(): RunItemAction {
  const writes = useItemWrites();
  const router = useRouter();
  const show = useToast();

  /**
   * The place the last gesture took from each item: a second one, on a card still drawn because
   * Aujourd'hui was not read again yet, finds none in the copy, and its message takes the place of the
   * first.
   */
  const taken = useRef(new Map<string, KeptPlace | null>());

  return useCallback<RunItemAction>(
    async (id, action, { undoAfter, onUndo } = {}) => {
      const undoing = (undo: () => Promise<void>) => () => {
        onUndo?.();
        saidWhenLost(undo());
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
            place =
              (await writes.placeOf(id)) ??
              (action.leaves ? (taken.current.get(id) ?? null) : null);
            taken.current.set(id, place);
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
          router.navigate(correctHref(id));
          return true;
      }
    },
    [router, show, writes],
  );
}
