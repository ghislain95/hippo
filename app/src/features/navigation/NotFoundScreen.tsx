import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';

import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { stateIcons } from '@/ui/stateIcons';
import { StateMessage } from '@/ui/StateMessage';
import { useTheme } from '@/ui/theme/useTheme';

/** A link to no screen of the app, instead of the router's own page, in English. */
export function NotFoundScreen() {
  const router = useRouter();
  const theme = useTheme();
  // Back to the tabs below: `replace` would stack a second set of tabs over them.
  return (
    <Screen testID="not-found-screen">
      {/* Over the tabs: Aujourd'hui, below, would keep the status bar of its sky. */}
      <StatusBar style="auto" />
      {/* The screen has its own sides: with those of the message at the largest text size too, the
          button would break « Aujourd'hui » on a narrow iPhone. */}
      <View testID="not-found-message" style={{ marginHorizontal: -theme.spacing.sm }}>
        <StateMessage
          icon={stateIcons.gone}
          title="Page introuvable"
          text="Ce lien ne mène à aucune page de Hippo."
        >
          <Button label="Aller à Aujourd'hui" onPress={() => router.dismissTo('/')} />
        </StateMessage>
      </View>
    </Screen>
  );
}
