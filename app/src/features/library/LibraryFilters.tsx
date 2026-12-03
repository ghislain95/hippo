import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import type { SearchBarCommands } from 'react-native-screens';

import { NO_FILTER, type LibraryFilterState } from './filters';

type LibraryFiltersValue = {
  filters: LibraryFilterState;
  /** Changes some filters and keeps the others. */
  change: (changes: Partial<LibraryFilterState>) => void;
  /**
   * Replaces the whole state, the search included, and empties the native search bar. Always a new
   * state, even with the same filters: the list goes back to its top.
   */
  replace: (filters: Partial<Omit<LibraryFilterState, 'q'>>) => void;
  searchBar: RefObject<SearchBarCommands | null>;
};

const LibraryFiltersContext = createContext<LibraryFiltersValue | null>(null);

/**
 * The filters of the library, above the tabs: the filter sheets and « Tout voir » are other routes,
 * and the filters outlive a change of tab (library design D2).
 */
export function LibraryFilters({ children }: { children: ReactNode }) {
  const [filters, setFilters] = useState(NO_FILTER);
  const searchBar = useRef<SearchBarCommands>(null);

  const change = useCallback((changes: Partial<LibraryFilterState>) => {
    // The same filters keep their identity: the list neither goes back to its top nor to its first
    // cards (« Annuler » without having typed tells of an empty text).
    setFilters((current) =>
      JSON.stringify({ ...current, ...changes }) === JSON.stringify(current)
        ? current
        : { ...current, ...changes },
    );
  }, []);
  const replace = useCallback((next: Partial<Omit<LibraryFilterState, 'q'>>) => {
    // The text of the native bar is its own: emptied by its ref, which may not tell of it.
    searchBar.current?.cancelSearch();
    setFilters({ ...NO_FILTER, ...next });
  }, []);
  const value = useMemo(
    () => ({ filters, change, replace, searchBar }),
    [filters, change, replace],
  );

  return <LibraryFiltersContext.Provider value={value}>{children}</LibraryFiltersContext.Provider>;
}

export function useLibraryFilters(): LibraryFiltersValue {
  const value = useContext(LibraryFiltersContext);
  if (value === null) {
    throw new Error('The filters of the library are read inside LibraryFilters only');
  }
  return value;
}
