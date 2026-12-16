import { useCallback, useState } from 'react';

const CATEGORY = 'category-';

/** What can be unfolded on the shelves. */
export type FoldKey = `${typeof CATEGORY}${number}` | 'types' | 'tags';

export const categoryKey = (id: number): FoldKey => `${CATEGORY}${id}`;

/**
 * What is unfolded on the shelves (library-shelves design D8). Held by the first screen of the
 * tab, mounted at launch and never unmounted: it lasts as long as the app, and nothing is stored.
 * A category folded keeps what was unfolded in it.
 */
export function useUnfolded() {
  const [unfolded, setUnfolded] = useState<ReadonlySet<FoldKey>>(new Set());

  const toggle = useCallback((key: FoldKey) => {
    setUnfolded((current) => {
      const next = new Set(current);
      if (!next.delete(key)) {
        next.add(key);
      }
      return next;
    });
  }, []);
  /** « Tout replier »: the categories, those unfolded inside a folded one included. */
  const foldCategories = useCallback(() => {
    setUnfolded((current) => new Set([...current].filter((key) => !key.startsWith(CATEGORY))));
  }, []);

  return { unfolded, toggle, foldCategories };
}
