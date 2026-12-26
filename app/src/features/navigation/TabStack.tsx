import { Stack, useRouter } from 'expo-router';
import { useNavigationState, useRoute } from 'expo-router/react-navigation';
import type { ReactNode } from 'react';

import { TabFocusContext } from '@/features/offline/tabFocus';
import { useBarTitles } from '@/ui/largeTitle';
import { useTheme } from '@/ui/theme/useTheme';

import { ComingScreen } from './ScreenStatusBar';
import { tabItems } from './tabItems';

/**
 * The stack of a tab: large titles in the title font, « Capturer » then « Réglages » at its top, and
 * whether the tab is the one shown (even below a sheet), for the reads of the copy.
 */
export function TabStack({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const barTitles = useBarTitles();
  const router = useRouter();
  const route = useRoute();
  const focused = useNavigationState((state) => state.routes[state.index]?.key === route.key);

  return (
    <TabFocusContext.Provider value={focused}>
      <ComingScreen>
        {(listeners) => (
          <Stack
            screenListeners={listeners}
            screenOptions={{
              ...barTitles,
              headerLargeTitleEnabled: true,
              contentStyle: { backgroundColor: theme.colors.background },
              unstable_headerRightItems: () => tabItems(theme, router),
            }}
          >
            {children}
          </Stack>
        )}
      </ComingScreen>
    </TabFocusContext.Provider>
  );
}
