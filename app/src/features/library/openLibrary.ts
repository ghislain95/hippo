import { useNavigationContainerRef, useRouter } from 'expo-router';
import { useCallback } from 'react';

import type { Opening } from '@/ui/zoom';

import { useListPage } from './LibraryFilters';
import type { ListScope } from './scope';

type NavigationTree = {
  routes: { name: string; state?: NavigationTree & { key?: string } }[];
};

/** Opens a list; with `over`, on top of the screen shown, which going back shows again. */
export type OpenLibrary = (scope: ListScope, options?: { over?: boolean }) => void;

/** The stack of the library tab, when it has one. */
function libraryStack(
  state: NavigationTree | undefined,
): (NavigationTree & { key?: string }) | undefined {
  for (const route of state?.routes ?? []) {
    const stack = route.name === '(library)' ? route.state : libraryStack(route.state);
    if (stack !== undefined) {
      return stack;
    }
  }
  return undefined;
}

/**
 * The only way to a list of the library, with `useListOpening` (library-shelves design D1): it starts
 * without any filter nor search, over the first screen, whatever the tab was showing. « Plonger » alone
 * asks for it `over` itself, to be found again where it was left (dive design D4).
 */
export function useOpenLibrary(): OpenLibrary {
  const { open } = useListPage();
  const navigation = useNavigationContainerRef();
  const router = useRouter();

  return useCallback(
    (scope, { over = false } = {}) => {
      const stack = libraryStack(navigation.getRootState());
      if (over && stack?.routes.at(-1)?.name === 'list') {
        // A second press: the list is there already, and no new screen would `take` it.
        return;
      }
      open(scope);
      if (!over && stack?.key !== undefined) {
        // `navigate` alone would stack the list over an opened item, and keep a list already
        // shown as it was left.
        navigation.dispatch({ type: 'POP_TO_TOP', target: stack.key });
      }
      router.navigate('/list');
    },
    [navigation, open, router],
  );
}

/**
 * The same way, for the tile a list grows from: its link opens the screen itself (cards-that-open design
 * D4). On the shelves only, the first screen: there is nothing over them to leave.
 */
export function useListOpening(): (scope: ListScope) => Opening {
  const { open } = useListPage();
  return useCallback(
    (scope) => ({ href: { pathname: '/list' }, ready: () => open(scope) }),
    [open],
  );
}
