import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import type { components } from '@/api/schema.gen';
import type { ItemWrites } from '@/features/offline/itemWrites';
import { cleanTitle } from '@/features/offline/titleText';
import { focusLater } from '@/ui/useFocusWhen';

import type { Anchors } from './Anchor';
import { TOP } from './contents';
import type { Lift } from './editing/useLift';
import type { TitleChange } from './ItemTitle';
import { createLive } from './live';
import { notKept } from './notKept';
import { titleTexts } from './texts';
import { hippoTitleOf, titleWriteOf } from './titleWrites';

type Item = components['schemas']['Item'];

export type TitleWriting = {
  /** For the title in the fiche. */
  title: TitleChange;
  /** Keeps these words: whether they were not the ones of the item already. Rejects when nothing was kept. */
  keep: (words: string) => Promise<boolean>;
  /** Puts Hippo's back: whether it is. One that could not be has said so. */
  putBack: () => Promise<boolean>;
};

/**
 * What the fiche of an item does with its title (RG-163, item-title design D7): writes it to the queue, or
 * puts Hippo's back, says so to VoiceOver, and gives it back its focus once the layer has left.
 */
export function useTitleChange(
  item: Item | null,
  writes: ItemWrites,
  { lifted, hidden, raise }: Lift,
  anchors: Anchors,
): TitleWriting {
  const [kept] = useState(() => createLive(0));
  /** The item as last drawn: the title in the fiche is not drawn again for each of its changes. */
  const now = useRef(item);
  useEffect(() => {
    now.current = item;
  }, [item]);

  const write = useCallback(
    async (title: string | null): Promise<void> => {
      if (now.current === null) {
        // Deleted from the other iPhone, or a copy that does not answer: the words stay where they are.
        throw new Error('no item to write to');
      }
      const { id } = now.current;
      const shown = title ?? cleanTitle(hippoTitleOf(now.current) ?? now.current.title);
      await writes.setTitle(id, title);
      AccessibilityInfo.announceForAccessibility(
        title === null ? titleTexts.back(shown) : titleTexts.kept(shown),
      );
    },
    [writes],
  );

  const title = useMemo<TitleChange>(
    () => ({
      hidden,
      kept,
      raise: () => raise(TOP),
    }),
    [hidden, kept, raise],
  );
  const putBack = useCallback(async () => {
    try {
      await write(null);
      return true;
    } catch {
      notKept();
      return false;
    }
  }, [write]);
  const keep = useCallback(
    async (words: string) => {
      const next = now.current === null ? cleanTitle(words) : titleWriteOf(words, now.current);
      if (next === undefined) {
        return false;
      }
      await write(next);
      if (next !== null) {
        kept.set(kept.get() + 1);
      }
      return true;
    },
    [kept, write],
  );

  const over = lifted !== null;
  const wasOver = useRef(false);
  useEffect(() => {
    if (wasOver.current && !over) {
      wasOver.current = false;
      return focusLater(() => anchors.titleOf(TOP));
    }
    wasOver.current = over;
  }, [anchors, over]);

  return { title, keep, putBack };
}
