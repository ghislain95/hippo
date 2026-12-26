import { Stack } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';

import { useTabsStatusBar } from '@/ui/statusBar';
import { useTabsHidden } from '@/ui/tabBar';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

/** The native tab bar: Aujourd'hui, Bibliothèque; hidden where one reads or sorts (`useWithoutTabs`). */
export default function TabsLayout() {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  return (
    <>
      <TabsStatusBar />
      <NativeTabs
        tintColor={theme.colors.accent}
        // The bar, not a tab: the screens stay mounted.
        hidden={useTabsHidden()}
        disableHiddenAnimation={reducedMotion}
      >
        <NativeTabs.Trigger name="(today)">
          <NativeTabs.Trigger.Icon sf={{ default: 'sun.max', selected: 'sun.max.fill' }} />
          <NativeTabs.Trigger.Label>Aujourd&apos;hui</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(library)">
          <NativeTabs.Trigger.Icon
            sf={{ default: 'books.vertical', selected: 'books.vertical.fill' }}
          />
          <NativeTabs.Trigger.Label>Bibliothèque</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    </>
  );
}

/** Apart: the tabs are not drawn again when the clock changes its colour. */
function TabsStatusBar() {
  return <Stack.Screen options={useTabsStatusBar()} />;
}
