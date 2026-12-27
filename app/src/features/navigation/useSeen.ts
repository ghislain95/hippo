import { useRoute } from 'expo-router';
import { useNavigationState } from 'expo-router/react-navigation';
import { useContext } from 'react';

import { TabFocusContext } from '@/features/offline/tabFocus';

/**
 * Whether this screen is the one its tab shows, itself shown, even behind a sheet: for a screen that
 * takes the place of the tabs (`useWithoutTabs`), or with something that floats at its bottom
 * (`useToastRoom`). `under` the route of that name too, right above it: a screen without tabs under a
 * fiche, which gives them back as soon as it closes, before it is gone (`ClosingWatch`).
 */
export function useSeen({ under }: { under?: string } = {}): boolean {
  const route = useRoute();
  const onTop = useNavigationState(({ routes, index }) => {
    const top = routes[index];
    const shown = top !== undefined && top.name === under ? routes[index - 1] : top;
    return shown?.key === route.key || top?.key === route.key;
  });
  return useContext(TabFocusContext) && onTop;
}
