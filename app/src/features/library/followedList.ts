import { createContext, useContext } from 'react';

import type { FollowedList } from '@/ui/motion/scroll';

/** The list around, for what moves with its scroll: given by `ItemList`, React draws nothing for it. */
export const FollowedListContext = createContext<FollowedList | null>(null);

export function useListAround(): FollowedList {
  const list = useContext(FollowedListContext);
  if (list === null) {
    throw new Error('What follows a list must be inside an ItemList');
  }
  return list;
}
