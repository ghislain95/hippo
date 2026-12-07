import { Stack } from 'expo-router';

import { TabStack } from '@/features/navigation/TabStack';

export const unstable_settings = { anchor: 'explore' };

/** Explorer has no item of its own: a row opens the library (explore design D1). */
export default function ExploreLayout() {
  return (
    <TabStack>
      <Stack.Screen name="explore" options={{ title: 'Explorer' }} />
    </TabStack>
  );
}
