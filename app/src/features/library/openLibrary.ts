import { useNavigationContainerRef, useRouter } from 'expo-router';
import { useCallback } from 'react';

import { useListPage } from './LibraryFilters';
import type { ListScope } from './scope';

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
 * The only way to a list of the library (library-shelves design D1): it starts without any filter
 * nor search, over the first screen, whatever the tab was showing.
 */
export function useOpenLibrary(): (scope: ListScope) => void {
  const { open } = useListPage();
  const navigation = useNavigationContainerRef();
  const router = useRouter();

  return useCallback(
    (scope) => {
      open(scope);
      const target = libraryStackKey(navigation.getRootState());
      if (target !== undefined) {
        // `navigate` alone would stack the list over an opened item, and keep a list already
        // shown as it was left.
        navigation.dispatch({ type: 'POP_TO_TOP', target });
      }
      router.navigate('/list');
    },
    [navigation, open, router],
  );
}
