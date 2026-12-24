import { useRoute } from 'expo-router';
import { useNavigationState } from 'expo-router/react-navigation';
import { useContext } from 'react';

import { TabFocusContext } from '@/features/offline/tabFocus';

/**
 * Whether this screen is the one its tab shows, itself shown, even behind a sheet: a screen that has a
 * status bar of its own mounts it only then.
 */
export function useSeen(): boolean {
  const route = useRoute();
  const onTop = useNavigationState((state) => state.routes[state.index]?.key === route.key);
  return useContext(TabFocusContext) && onTop;
}
