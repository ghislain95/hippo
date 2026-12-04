import { Stack } from 'expo-router';

import { TabStack } from '@/features/navigation/TabStack';

/** An item opened by a link has the list of its tab below it. */
export const unstable_settings = {
  today: { anchor: 'index' },
  library: { anchor: 'library' },
};

export default function TabLayout({ segment }: { segment: string }) {
  return (
    <TabStack>
      {segment === '(today)' ? (
        <Stack.Screen name="index" options={{ title: "Aujourd'hui" }} />
      ) : (
        <Stack.Screen name="library" options={{ title: 'Bibliothèque' }} />
      )}
      <Stack.Screen
        name="item/[id]"
        options={{ title: '', headerLargeTitleEnabled: false, headerRight: undefined }}
      />
    </TabStack>
  );
}
