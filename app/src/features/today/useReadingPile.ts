import { useCallback, useMemo, useState } from 'react';

import type { LibraryEntry } from '@/features/offline/queries';

import {
  bringBack,
  cardsOf,
  followCopy,
  frontKeyOf,
  passCard,
  placeOf,
  startPile,
  type Way,
} from './pileOrder';

/**
 * The pile of « À lire », as the copy and the user change it (today-pile design D2). Held by what is always
 * there, for the last card may come back by « Annuler ».
 */
export function useReadingPile(entries: readonly LibraryEntry[]) {
  const [held, setPile] = useState(() => startPile(entries));
  /** The key of the card a finger is on. A card that goes meanwhile may never say that it was let go. */
  const [touched, touch] = useState<string | null>(null);
  const pile =
    held.entries === entries
      ? held
      : followCopy(held, entries, touched !== null && touched === frontKeyOf(held));
  if (pile !== held) {
    // Set while drawing, as React advises: a card the copy lost is not drawn once more.
    setPile(pile);
  }
  const pass = useCallback(
    (id: string, way: Way, takenOut: boolean) => setPile((now) => passCard(now, id, way, takenOut)),
    [],
  );
  const bring = useCallback((id: string) => setPile((now) => bringBack(now, id)), []);
  return useMemo(
    () => ({
      cards: cardsOf(pile),
      front: pile.passed.length,
      place: placeOf(pile),
      focus: pile.focus,
      /** The item in front; null without any. */
      item: pile.front,
      pass,
      bring,
      touch,
    }),
    [bring, pass, pile],
  );
}

export type ReadingPileState = ReturnType<typeof useReadingPile>;
