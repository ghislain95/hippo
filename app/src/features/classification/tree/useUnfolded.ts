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
 * What is unfolded in a tree of the categories, from those of `opened`, none by default. That of the
 * shelves (library-shelves design D8) is held by the first screen of the tab, mounted at launch and
 * never unmounted: it lasts as long as the app, and nothing is stored. That of « Ranger » and of
 * « Corriger » is their own, gone with them.
 * A category folded keeps what was unfolded in it. One moved by « Déplacer vers… » does not vanish:
 * those it went into are unfolded (category-order design D11).
 */
export function useUnfolded(opened: () => readonly number[] = () => []) {
  const [unfolded, setUnfolded] = useState<ReadonlySet<FoldKey>>(
    () => new Set(opened().map(categoryKey)),
  );

  const toggle = useCallback((key: FoldKey) => {
    setUnfolded((current) => {
      const next = new Set(current);
      if (!next.delete(key)) {
        next.add(key);
      }
      return next;
    });
  }, []);
  const unfold = useCallback((ids: readonly number[]) => {
    setUnfolded((current) => new Set([...current, ...ids.map(categoryKey)]));
  }, []);
  useEffect(() => onMoved(({ above }) => unfold(above)), [unfold]);
  /** « Tout replier »: the categories, those unfolded inside a folded one included. */
  const foldCategories = useCallback(() => {
    setUnfolded((current) => new Set([...current].filter((key) => !key.startsWith(CATEGORY))));
  }, []);

  return { unfolded, toggle, unfold, foldCategories };
}
