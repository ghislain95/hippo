import { useDeferredValue, useState } from 'react';

import { countItems, listItems, type LibraryEntry } from '@/features/offline/queries';
import { useCopyQuery } from '@/features/offline/useCopyQuery';

import { hasFilter, hasSearch, itemFiltersOf, type LibraryFilterState } from './filters';

/** The cards read at first, then as many more each time the end of the list is reached. */
export const LIST_STEP = 50;

const NO_ENTRY: LibraryEntry[] = [];

export type Library = {
  entries: LibraryEntry[];
  /** The number of items found; null without a search nor a filter. */
  count: number | null;
  /** The search the entries answer. */
  q: string;
  unavailable: boolean;
  /** The entries answer the filters and the search as they are. */
  settled: boolean;
  /** Lists the next items, if any. */
  more: () => void;
};

/**
 * The library's list and its count: one read of the copy with a growing limit, not pages by
 * offset, so that a copy that moves can neither repeat nor skip a card (library design D4).
 */
export function useLibrary(current: LibraryFilterState): Library {
  // The typing stays ahead of the list.
  const filters = useDeferredValue(current);
  const asked = itemFiltersOf(filters);
  const [growth, setGrowth] = useState({ filters, limit: LIST_STEP });
  // Other filters start again from the first cards.
  const limit = growth.filters === filters ? growth.limit : LIST_STEP;
  const narrowed = hasSearch(filters) || hasFilter(filters);

  const query = useCopyQuery(['items', asked, limit], async (db) => ({
    entries: await listItems(db, { ...asked, limit }),
    count: narrowed ? await countItems(db, asked) : null,
    q: asked.q ?? '',
  }));
  const entries = query.value?.entries ?? NO_ENTRY;

  return {
    entries,
    count: query.value?.count ?? null,
    q: query.value?.q ?? '',
    unavailable: query.unavailable,
    settled: query.settled && filters === current,
    more: () => {
      // Not while the cards are those of another list; a list being read again counts, as it is
      // asked for once only.
      if (query.answered && entries.length >= limit) {
        setGrowth({ filters, limit: limit + LIST_STEP });
      }
    },
  };
}
