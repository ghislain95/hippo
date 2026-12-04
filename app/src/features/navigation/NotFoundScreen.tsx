import { useRouter } from 'expo-router';

import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { ThemedText } from '@/ui/ThemedText';

/** A link to no screen of the app, instead of the router's own page, in English. */
export function NotFoundScreen() {
  const router = useRouter();
  // Back to the tabs below: `replace` would stack a second set of tabs over them.
  return (
    <Screen testID="not-found-screen">
      <ThemedText size="subheading" weight="bold" accessibilityRole="header">
        Page introuvable.
      </ThemedText>
      <Button label="Aller à Aujourd'hui" onPress={() => router.dismissTo('/')} />
    </Screen>
  );
}
