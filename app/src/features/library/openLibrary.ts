import { useNavigationContainerRef, useRouter } from 'expo-router';
import { useCallback } from 'react';

import type { LibraryFilterState } from './filters';
import { useLibraryFilters } from './LibraryFilters';

type NavigationTree = {
  routes: { name: string; state?: NavigationTree & { key?: string } }[];
};

/** The key of the stack of the library tab, when it has one. */
function libraryStackKey(state: NavigationTree | undefined): string | undefined {
  for (const route of state?.routes ?? []) {
    const key = route.name === '(library)' ? route.state?.key : libraryStackKey(route.state);
    if (key !== undefined) {
      return key;
    }
  }
  return undefined;
}

/**
 * The only way to the library with filters (library design D2): they replace the whole state, the
 * search included, and the library's list itself is shown, whatever its tab was showing.
 */
export function useOpenLibrary(): (filters: Partial<Omit<LibraryFilterState, 'q'>>) => void {
  const { replace } = useLibraryFilters();
  const navigation = useNavigationContainerRef();
  const router = useRouter();

  return useCallback(
    (filters) => {
      replace(filters);
      const target = libraryStackKey(navigation.getRootState());
      if (target !== undefined) {
        // `navigate` alone would stack a second list over an opened item.
        navigation.dispatch({ type: 'POP_TO_TOP', target });
      }
      router.navigate('/library');
    },
    [navigation, replace, router],
  );
}
