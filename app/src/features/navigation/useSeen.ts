import { useRoute } from 'expo-router';
import { useNavigationState } from 'expo-router/react-navigation';
import { useContext } from 'react';

import { TabFocusContext } from '@/features/offline/tabFocus';

/**
 * Whether this screen is the one its tab shows, itself shown, even behind a sheet: for a screen with a
 * `StatusBar` of its own, which it mounts only then. The last one mounted wins.
 */
export function useSeen(): boolean {
  const route = useRoute();
  const onTop = useNavigationState((state) => state.routes[state.index]?.key === route.key);
  return useContext(TabFocusContext) && onTop;
}
