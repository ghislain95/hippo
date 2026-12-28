import { useRouter } from 'expo-router';
import { useCallback, useRef } from 'react';

import { useIsShown } from '@/features/classification/useCloseSheet';
import { useItemWrites } from '@/features/offline/useItemWrites';
import { UNDO_AFTER_MS, useToast } from '@/ui/Toast';

import { notKept, saidWhenLost } from './notKept';
import { itemDoneTexts } from './texts';
import type { ReadingPosition } from './useReadingPosition';

/**
 * « J'ai lu » (fiche-end design D1, RG-162): the item is read and its place forgotten at once, then the
 * fiche closes and « Lu. » says it, with « Annuler » when something can be given back: the place it had,
 * or « À lire » for an item that was so when it was opened, or kept so since. Nothing records a position
 * after it. A write that the iPhone could not keep says so, the fiche stays, and its reading goes on.
 * `farewell` is what the fiche shows before it closes, once all is written, null for nothing. A second
 * press while one is under way does nothing.
 */
export function useFinished(
  id: string,
  { finish }: Pick<ReadingPosition, 'finish'>,
  farewell: () => Promise<void> | null,
): () => void {
  const writes = useItemWrites();
  const router = useRouter();
  const isShown = useIsShown();
  const show = useToast();
  const underWay = useRef(false);

  return useCallback(() => {
    const run = async () => {
      const { recorded, goOn, wasToRead } = finish();
      let undo: (() => Promise<void>) | null;
      try {
        await recorded;
        // Before the write, which takes it away.
        const place = await writes.placeOf(id);
        await writes.forceReadStatus(id, 'read');
        undo =
          place !== null
            ? () => writes.restorePlace(id, place)
            : wasToRead
              ? () => writes.forceReadStatus(id, 'to_read')
              : null;
      } catch {
        goOn();
        underWay.current = false;
        notKept();
        return;
      }
      await farewell();
      // Left meanwhile, by the back button or the edge of the screen: going back would leave the tab.
      if (isShown()) {
        router.back();
      } else {
        underWay.current = false;
      }
      if (undo !== null) {
        const back = undo;
        show({
          text: itemDoneTexts.read,
          // It comes near the button that was just pressed.
          undoAfter: UNDO_AFTER_MS,
          undo: () => saidWhenLost(back()),
        });
      }
    };
    if (!underWay.current) {
      underWay.current = true;
      void run();
    }
  }, [farewell, finish, id, isShown, router, show, writes]);
}
