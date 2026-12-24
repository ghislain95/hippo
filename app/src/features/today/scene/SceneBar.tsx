import { Stack, useRoute, useRouter } from 'expo-router';
import { useNavigationState } from 'expo-router/react-navigation';
import { StatusBar } from 'expo-status-bar';
import { memo, useContext } from 'react';

import { tabItems } from '@/features/navigation/tabItems';
import { TabFocusContext } from '@/features/offline/tabFocus';
import { useBarTitles } from '@/ui/largeTitle';
import { useTheme } from '@/ui/theme/useTheme';

import { ON_WATER, type Look } from './moments';

type Props = {
  look: Look;
  /** The strip under the bar has turned to water. */
  onWater: boolean;
};

/**
 * The native bar and the status bar over the scene (today-scene design D5), in the colours of its sky,
 * then of the water that stays under them. Over the sky the title is there, unseen: VoiceOver reads
 * it, and the next screen has it on its way back. Drawn again only when one of the two changes, not
 * each minute: iOS builds its items again each time.
 */
export const SceneBar = memo(function SceneBar({ look, onWater }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const { headerTitleStyle } = useBarTitles();
  const seen = useSeen();
  const ground = onWater ? 'dark' : look.ground;
  return (
    <>
      <Stack.Screen
        options={{
          headerTitleStyle: { ...headerTitleStyle, color: onWater ? ON_WATER : 'transparent' },
          // The glass of the items follows it: white under ivory icons, it would hide them.
          headerUserInterfaceStyle: ground,
          unstable_headerRightItems: () =>
            tabItems(theme, router, onWater ? ON_WATER : look.written),
        }}
      />
      {/* Mounted after the one of the root, it wins; gone, that one is back. */}
      {seen ? <StatusBar style={ground === 'dark' ? 'light' : 'dark'} /> : null}
    </>
  );
});

/** Whether this screen is the one its tab shows, itself shown, even behind a sheet. */
function useSeen(): boolean {
  const route = useRoute();
  const onTop = useNavigationState((state) => state.routes[state.index]?.key === route.key);
  return useContext(TabFocusContext) && onTop;
}
