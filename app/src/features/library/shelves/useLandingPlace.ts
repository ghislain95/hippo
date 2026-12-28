import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import type { ViewInstance } from 'react-native';

import { onCreated } from '@/features/classification/createdEvents';

/** The category whose place is looked for: another object for another one. */
export type Lands = { id: number };

/**
 * A category just created by the card over the shelves (category-card design D11): those above it are
 * unfolded, whatever is shown, and its tile or its row is told once the shelves are seen.
 */
export function useLandingPlace(unfold: (ids: readonly number[]) => void) {
  const [lands, setLands] = useState<Lands | null>(null);
  const place = useRef<ViewInstance>(null);
  const seen = useRef(false);
  const told = useRef<Lands | null>(null);
  const hear = useEffectEvent((id: number, above: readonly number[], shown: boolean) => {
    unfold(above);
    const isSeen = shown && seen.current;
    if (isSeen) {
      setLands({ id });
    }
    return isSeen;
  });
  useEffect(
    () =>
      onCreated(({ category, above, itemId, shown }) =>
        itemId === null ? hear(category.id, above, shown) : false,
      ),
    [],
  );
  const id = lands?.id;
  return {
    lands,
    place,
    /** Whether the shelves are what one sees around the card, and not a search: told by `LandingPlace`. */
    seen,
    /** The last one whose place was given: kept here, since a search takes the shelves away. */
    told,
    /** For the tile or the row of a category: where it is told. */
    refOf: useCallback(
      (category: { id: number }) => (category.id === id ? place : undefined),
      [id],
    ),
  };
}
