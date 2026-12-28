import { createContext, useContext } from 'react';

import type { FollowedList } from '@/ui/motion/scroll';

/** What `ItemList` gives of itself. */
export type ListAround = FollowedList & {
  /**
   * Scrolls it by so many points, back when negative, at once: by less `between` its two ends, under the bar
   * and over what iOS keeps at its bottom. By more when iOS folds a large title then: what is in it has its
   * new place some frames later, once iOS has told it. Answers whether it goes anywhere.
   */
  scrollBy: (points: number, between?: { bar: number; bottom: number }) => boolean;
};

/** The list around, for what moves with its scroll: given by `ItemList`, React draws nothing for it. */
export const FollowedListContext = createContext<ListAround | null>(null);

export function useListAround(): ListAround {
  const list = useContext(FollowedListContext);
  if (list === null) {
    throw new Error('What follows a list must be inside an ItemList');
  }
  return list;
}
