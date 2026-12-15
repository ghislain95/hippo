import { Stack, useRouter } from 'expo-router';
import { useNavigationState, useRoute } from 'expo-router/react-navigation';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { TabFocusContext } from '@/features/offline/tabFocus';
import { HeaderButton } from '@/ui/HeaderButton';
import { useTheme } from '@/ui/theme/useTheme';

/**
 * The stack of a tab: large titles, « Capturer » then « Réglages » at its top, and whether the tab is
 * the one shown (even below a sheet), for the reads of the copy.
 */
export function TabStack({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const router = useRouter();
  const route = useRoute();
  const focused = useNavigationState((state) => state.routes[state.index]?.key === route.key);

  return (
    <TabFocusContext.Provider value={focused}>
      <Stack
        screenOptions={{
          headerLargeTitleEnabled: true,
          contentStyle: { backgroundColor: theme.colors.background },
          headerRight: () => (
            <View style={styles.buttons}>
              <HeaderButton
                label="Capturer"
                icon="plus"
                onPress={() => router.navigate('/capture')}
              />
              <HeaderButton
                label="Réglages"
                icon="gearshape"
                onPress={() => router.navigate('/settings')}
              />
            </View>
          ),
        }}
      >
        {children}
      </Stack>
    </TabFocusContext.Provider>
  );
}

const styles = StyleSheet.create({
  buttons: {
    flexDirection: 'row',
  },
});
