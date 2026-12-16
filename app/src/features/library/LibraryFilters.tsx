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

import { hasSearch, NO_FILTER, type LibraryFilterState } from './filters';
import { ALL_ITEMS, type ListScope } from './scope';

/** What the filters are those of: the results on the first screen, or the list opened over it. */
export type FiltersOf = 'search' | 'page';

/** The list opened: what it names, the subcategory it is narrowed to, its search and filters. */
export type ListPage = LibraryFilterState & { scope: ListScope; narrowedTo: number | null };

/** The two slots of the library's state (library-shelves design D2). */
type LibraryLists = { search: LibraryFilterState; page: ListPage };

export type LibraryFiltersValue = {
  filters: LibraryFilterState;
  /** Changes some filters and keeps the others. */
  change: (changes: Partial<LibraryFilterState>) => void;
  /** Removes the filters and the search, and empties the native search bar. */
  clear: () => void;
  searchBar: RefObject<SearchBarCommands | null>;
};

type LibraryPageValue = {
  page: ListPage;
  /** Narrows the page of a category to one directly under it; null: the whole category. */
  narrow: (categoryId: number | null) => void;
  /**
   * Another list, without any filter nor search, and the first screen without its search. Always a
   * new state, even with the same scope.
   */
  open: (scope: ListScope) => void;
  /**
   * Called by a screen as it starts. One not opened by `open` is opened by a link: its native bar is
   * empty, so it starts on « Tous les éléments » and not on what was left of the list before.
   */
  take: () => void;
};

type ContextValue = Record<FiltersOf, LibraryFiltersValue> & { list: LibraryPageValue };

const LibraryFiltersContext = createContext<ContextValue | null>(null);

const FIRST: LibraryLists = {
  search: NO_FILTER,
  page: { ...NO_FILTER, scope: ALL_ITEMS, narrowedTo: null },
};

/** `state` with `changes`; itself when nothing changes: its list then stays where it is. */
function changed<T extends object>(state: T, changes: Partial<T>): T {
  const next = { ...state, ...changes };
  // « Annuler » without having typed tells of an empty text.
  return JSON.stringify(next) === JSON.stringify(state) ? state : next;
}

/**
 * The lists of the library, above the tabs: the filter sheet and « Tout voir » are other routes, and
 * the filters outlive a change of tab (library design D2, library-shelves design D2).
 */
export function LibraryFilters({ children }: { children: ReactNode }) {
  const [lists, setLists] = useState(FIRST);
  const searchBar = useRef<SearchBarCommands>(null);
  const pageSearchBar = useRef<SearchBarCommands>(null);
  /** Whether a screen already shows, or showed, the page as it was opened. */
  const taken = useRef(false);

  const changeSearch = useCallback((changes: Partial<LibraryFilterState>) => {
    setLists((current) => {
      const next = changed(current.search, changes);
      // No filter is active without being seen: they go with the text that shows the results.
      return changed(current, { search: hasSearch(next) ? next : NO_FILTER });
    });
  }, []);
  const changePage = useCallback((changes: Partial<ListPage>) => {
    setLists((current) => changed(current, { page: changed(current.page, changes) }));
  }, []);
  // The text of a native bar is its own: emptied by its ref, which may not tell of it.
  const clearSearch = useCallback(() => {
    searchBar.current?.cancelSearch();
    // The same state when nothing was searched: the shelves stay where they are, below the list
    // opened over them.
    setLists((current) => changed(current, { search: NO_FILTER }));
  }, []);
  const clearPage = useCallback(() => {
    pageSearchBar.current?.cancelSearch();
    setLists((current) => ({ ...current, page: { ...current.page, ...NO_FILTER } }));
  }, []);
  const narrow = useCallback(
    (narrowedTo: number | null) => changePage({ narrowedTo }),
    [changePage],
  );
  const open = useCallback(
    (scope: ListScope) => {
      clearSearch();
      taken.current = false;
      setLists((current) => ({ ...current, page: { ...FIRST.page, scope } }));
    },
    [clearSearch],
  );
  const take = useCallback(() => {
    if (taken.current) {
      setLists((current) => ({ ...current, page: { ...FIRST.page } }));
    }
    taken.current = true;
  }, []);

  const value = useMemo<ContextValue>(
    () => ({
      search: { filters: lists.search, change: changeSearch, clear: clearSearch, searchBar },
      page: {
        filters: lists.page,
        change: changePage,
        clear: clearPage,
        searchBar: pageSearchBar,
      },
      list: { page: lists.page, narrow, open, take },
    }),
    [lists, changeSearch, clearSearch, changePage, clearPage, narrow, open, take],
  );

  return <LibraryFiltersContext.Provider value={value}>{children}</LibraryFiltersContext.Provider>;
}

function useLists(): ContextValue {
  const value = useContext(LibraryFiltersContext);
  if (value === null) {
    throw new Error('The filters of the library are read inside LibraryFilters only');
  }
  return value;
}

/** The search and the filters of the first screen's results, or of the list opened. */
export function useLibraryFilters(of: FiltersOf): LibraryFiltersValue {
  return useLists()[of];
}

/** The list opened over the first screen. */
export function useListPage(): LibraryPageValue {
  return useLists().list;
}
