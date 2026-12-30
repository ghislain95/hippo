import { useCallback, useEffect, useState } from 'react';

import { onMoved } from '@/features/classification/moveEvents';

const CATEGORY = 'category-';

/** What can be unfolded: a category and, on the shelves, « Types » and « Tags ». */
export type FoldKey = `${typeof CATEGORY}${number}` | 'types' | 'tags';

export const categoryKey = (id: number): FoldKey => `${CATEGORY}${id}`;

/** The categories among what is unfolded. */
export const unfoldedCategories = (unfolded: ReadonlySet<FoldKey>): number[] =>
  [...unfolded]
    .filter((key) => key.startsWith(CATEGORY))
    .map((key) => Number(key.slice(CATEGORY.length)));

/**
 * What is unfolded in a tree of the categories, none at first. That of the shelves (library-shelves
 * design D8) is held by the first screen of the tab, mounted at launch and never unmounted: it lasts
 * as long as the app, and nothing is stored. That of « Ranger » is its own, gone with it.
 * A category folded keeps what was unfolded in it. One moved by « Déplacer vers… » does not vanish:
 * those it went into are unfolded (category-order design D11), at once: `still`, since something is
 * brought to its place, which is measured then (fluid-changes design D1).
 */
export function useUnfolded() {
  const [{ unfolded, still }, setFolding] = useState<{
    unfolded: ReadonlySet<FoldKey>;
    still: boolean;
  }>({ unfolded: new Set(), still: false });

  const toggle = useCallback((key: FoldKey) => {
    setFolding((current) => {
      const next = new Set(current.unfolded);
      if (!next.delete(key)) {
        next.add(key);
      }
      return { unfolded: next, still: false };
    });
  }, []);
  const unfold = useCallback((ids: readonly number[]) => {
    setFolding((current) => ({
      unfolded: new Set([...current.unfolded, ...ids.map(categoryKey)]),
      still: true,
    }));
  }, []);
  useEffect(() => onMoved(({ above }) => unfold(above)), [unfold]);
  /** « Tout replier »: the categories, those unfolded inside a folded one included. */
  const foldCategories = useCallback(() => {
    setFolding((current) => ({
      unfolded: new Set([...current.unfolded].filter((key) => !key.startsWith(CATEGORY))),
      still: false,
    }));
  }, []);

  return { unfolded, still, toggle, unfold, foldCategories };
}
