import type { ImperativeRouter, NativeStackHeaderItemButton } from 'expo-router';

import { headerIcon } from '@/ui/headerIcon';
import type { Theme } from '@/ui/theme/theme';

/** « Capturer » then « Réglages », at the top of each tab; in `colour` where the bar is not on the page. */
export function tabItems(
  theme: Theme,
  router: Pick<ImperativeRouter, 'navigate'>,
  colour?: string,
): NativeStackHeaderItemButton[] {
  return [
    headerIcon(theme, {
      label: 'Capturer',
      icon: 'plus',
      onPress: () => router.navigate('/capture'),
      colour,
    }),
    headerIcon(theme, {
      label: 'Réglages',
      icon: 'gearshape',
      onPress: () => router.navigate('/settings'),
      colour,
    }),
  ];
}
