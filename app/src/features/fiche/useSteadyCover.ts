import { useState } from 'react';

import type { components } from '@/api/schema.gen';
import { coverOf, type Cover } from '@/features/covers/coverOf';

type Item = components['schemas']['Item'];

/** What stands on top of a fiche: `image`, whole, or else `cover`, or else an ink pattern. */
export type FicheTop = {
  /** The captured image, or the share preview of a post of Reddit (RG-154). */
  image: components['schemas']['Asset'] | null;
  cover: Cover | null;
};

/**
 * The cover the fiche shows, and the image that takes its place (RG-147, RG-154): the item's, until
 * there is a fiche to read; then the ones it had at that moment. What a sync brings under the reader's
 * eyes would push the text down (RG-76): it waits for the next opening. `reading` tells that the copy
 * answered for the item as it is now, with a fiche.
 */
export function useSteadyCover(item: Item | null, reading: boolean): FicheTop {
  const [kept, setKept] = useState<FicheTop | null>(null);
  const current: FicheTop =
    item === null
      ? { image: null, cover: null }
      : { image: item.assets[0] ?? null, cover: coverOf(item) };
  if (kept === null && reading) {
    setKept(current);
  }
  return kept ?? current;
}
